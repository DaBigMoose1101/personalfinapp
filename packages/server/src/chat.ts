// The dashboard chat: one conversation held in memory, answered by an agent process.
import type { AgentToolName } from "@finapp/shared/agent-tools";
import { CHAT_AGENTS, type ChatAgentId, type ChatMessage, type ChatState } from "@finapp/shared/chat";
import type { StopReason } from "@agentclientprotocol/sdk";

/** A refusal whose message is safe to show the user. */
export class ChatError extends Error {
  override name = "ChatError";
  status: 400 | 409;
  constructor(message: string, status: 400 | 409 = 409) {
    super(message);
    this.status = status;
  }
}

/** The agent needs the user to sign in. Thrown by an agent's start or prompt. */
export class SignInError extends ChatError {}

export type AgentProcess = {
  prompt(text: string): Promise<StopReason>;
  cancel(): Promise<void>;
  close(): Promise<void>;
};

export type ChatEvents = {
  onText(text: string): void;
  onTool(name: AgentToolName): void;
  onExit(): void;
};

export type StartAgent = (agent: ChatAgentId, events: ChatEvents) => Promise<AgentProcess>;

export type Chat = {
  state(): ChatState;
  select(agent: ChatAgentId): ChatState;
  send(text: string, agent: ChatAgentId): ChatState;
  stop(): ChatState;
  reset(): Promise<ChatState>;
  close(): Promise<void>;
};

export const CLOSED = "The app is closing.";
/** The refusal of select() while there is a conversation. */
export const AGENT_LOCKED = "Start a new chat to change the agent.";
/** The refusal of send() from a screen that names another agent than the chosen one. */
export const AGENT_CHANGED = "Not sent: the agent was changed elsewhere. Check which agent is shown, then send again.";

/** The messages that name the agent. */
export type AgentMessages = {
  busy: string;
  incomplete: string;
  signIn: string;
  notStarted: string;
  unexpectedExit: string;
};

// FACTORY:BEGIN chat-messages
/**
 * The messages for `agent`, using its label from CHAT_AGENTS:
 * - busy: "<label> is still answering. Wait, or press Stop."
 * - incomplete: "<label> stopped before finishing."
 * - notStarted: "<label> couldn't start. Try again."
 * - unexpectedExit: "<label> stopped unexpectedly. Send a message to start again."
 * - signIn: for "claude" exactly "Claude isn't signed in. Run claude in a terminal, sign in, then
 *   try again."; for "gemini" exactly "Gemini isn't signed in. Set GEMINI_API_KEY before npm start,
 *   then restart the app."
 */
export function chatMessages(agent: ChatAgentId): AgentMessages {
  const entry = CHAT_AGENTS.find((a) => a.id === agent)!;
  const label = entry.label;
  return {
    busy: `${label} is still answering. Wait, or press Stop.`,
    incomplete: `${label} stopped before finishing.`,
    notStarted: `${label} couldn't start. Try again.`,
    unexpectedExit: `${label} stopped unexpectedly. Send a message to start again.`,
    signIn:
      agent === "claude"
        ? "Claude isn't signed in. Run claude in a terminal, sign in, then try again."
        : "Gemini isn't signed in. Set GEMINI_API_KEY before npm start, then restart the app.",
  };
}
// FACTORY:END chat-messages

/** Claude's messages. */
export const {
  busy: BUSY, incomplete: INCOMPLETE, signIn: SIGN_IN, notStarted: NOT_STARTED, unexpectedExit: UNEXPECTED_EXIT,
} = chatMessages("claude");

export const MAX_MESSAGES = 200;
export const MAX_MESSAGE_CHARS = 100_000;
/** How long a stopped turn may take to end before the agent is closed. */
export const STOP_TIMEOUT_MS = 5000;

/** One agent: starting or started. Events and results of any slot but the current one are ignored. */
type Slot = { agent: Promise<AgentProcess> };

/** The turn being answered. `prompted` becomes true once prompt() has been called. */
type Turn = {
  slot: Slot;
  prompted: boolean;
  stopped: boolean;
  timer: ReturnType<typeof setTimeout> | undefined;
};

class ChatSession implements Chat {
  private start: StartAgent;
  private agent: ChatAgentId = "claude";
  private messages: ChatMessage[] = [];
  private error: string | null = null;
  private closed = false;
  private slot: Slot | null = null;
  /** Non-null exactly while the status is "working". */
  private turn: Turn | null = null;
  /** Closings not yet finished, so that close() can wait for all of them. */
  private closing = new Set<Promise<void>>();

  constructor(start: StartAgent) {
    this.start = start;
  }

  /**
   * A copy of the conversation: status "working" while this.turn is not null, else "idle";
   * messages is a new array of new (shallow-copied) objects; error is this.error. Changing the
   * result never changes this object.
   */
  state(): ChatState {
    return {
      agent: this.agent,
      status: this.turn !== null ? "working" : "idle",
      messages: this.messages.map((m) => ({ ...m })),
      error: this.error,
    };
  }

  /** Appends `message`, then drops the oldest messages so that at most MAX_MESSAGES remain. */
  private addMessage(message: ChatMessage): void {
    this.messages.push(message);
    while (this.messages.length > MAX_MESSAGES) {
      this.messages.shift();
    }
  }

  /**
   * Adds text from the agent. If the last message has role "agent", its text becomes
   * (old + text).slice(0, MAX_MESSAGE_CHARS); otherwise this.addMessage a new
   * { role: "agent", text: text.slice(0, MAX_MESSAGE_CHARS) }.
   */
  private addText(text: string): void {
    const truncated = text.slice(0, MAX_MESSAGE_CHARS);
    const last = this.messages[this.messages.length - 1];
    if (last && last.role === "agent") {
      last.text = (last.text + truncated).slice(0, MAX_MESSAGE_CHARS);
    } else {
      this.addMessage({ role: "agent", text: truncated });
    }
  }

  /**
   * Starts an agent and returns its slot (does not assign this.slot). The slot's `agent` is
   * new Promise((resolve) => resolve(this.start(events))), so a synchronous throw becomes a
   * rejection. Also call agent.catch(() => {}) so a rejection is never unhandled. The events act
   * only while this.slot is this very slot (otherwise they are ignored):
   * - onText(text): this.addText(text);
   * - onTool(name): this.addMessage({ role: "tool", name });
   * - onExit(): set this.slot = null; then, if this.turn is not null and its slot is this slot,
   *   this.finish(this.turn, this.turn.stopped ? null : UNEXPECTED_EXIT).
   */
  private newSlot(): Slot {
    const slot: Slot = {
      agent: new Promise<AgentProcess>((resolve) => {
        const events: ChatEvents = {
          onText: (text: string) => {
            if (this.slot !== slot) return;
            this.addText(text);
          },
          onTool: (name: AgentToolName) => {
            if (this.slot !== slot) return;
            this.addMessage({ role: "tool", name });
          },
          onExit: () => {
            if (this.slot !== slot) return;
            this.slot = null;
            if (this.turn !== null && this.turn.slot === slot) {
              this.finish(this.turn, this.turn.stopped ? null : chatMessages(this.agent).unexpectedExit);
            }
          },
        };
        resolve(this.start(this.agent, events));
      }),
    };
    slot.agent.catch(() => {});
    return slot;
  }

  /**
   * Closes a slot's agent. If this.slot is `slot`, sets this.slot = null at once. Returns a
   * promise that awaits slot.agent and then its close(); it never rejects (a failed start or
   * close is ignored). The promise is kept in this.closing until it settles.
   */
  private discard(slot: Slot): Promise<void> {
    if (this.slot === slot) {
      this.slot = null;
    }
    const p = slot.agent
      .then((agent) => agent.close())
      .catch(() => {});
    this.closing.add(p);
    p.then(() => this.closing.delete(p));
    return p;
  }

  /**
   * Ends `turn` with `error`: only if this.turn is `turn`, clears turn.timer with clearTimeout,
   * sets this.turn = null and this.error = error. Otherwise does nothing.
   */
  private finish(turn: Turn, error: string | null): void {
    if (this.turn !== turn) return;
    if (turn.timer !== undefined) {
      clearTimeout(turn.timer);
    }
    this.turn = null;
    this.error = error;
  }

  /**
   * Answers one message. Never rejects. After every await, if this.turn is no longer `turn`,
   * return without doing anything else (except that a failed start still clears its slot).
   * 1. await turn.slot.agent. If it rejects: if this.slot is turn.slot set this.slot = null
   *    (even when the turn is over, so the next message starts anew); then this.finish(turn,
   *    turn.stopped ? null : error is a SignInError ? SIGN_IN : NOT_STARTED). Return.
   * 2. set turn.prompted = true; const reason = await agent.prompt(text).
   *    this.finish(turn, turn.stopped || reason === "end_turn" ? null : INCOMPLETE).
   * 3. If prompt rejects (and the turn is still current): void this.discard(turn.slot), then
   *    this.finish(turn, turn.stopped ? null : error is a SignInError ? SIGN_IN : UNEXPECTED_EXIT).
   * The error's own message is never stored or logged.
   */
  private async runTurn(turn: Turn, text: string): Promise<void> {
    // 1. await turn.slot.agent. If it rejects: if this.slot is turn.slot set this.slot = null
    //    (even when the turn is over, so the next message starts anew); then this.finish(turn,
    //    turn.stopped ? null : error is a SignInError ? SIGN_IN : NOT_STARTED). Return.
    let agent: AgentProcess;
    try {
      agent = await turn.slot.agent;
    } catch (error) {
      if (this.slot === turn.slot) {
        this.slot = null;
      }
      this.finish(turn, turn.stopped ? null : error instanceof SignInError ? chatMessages(this.agent).signIn : chatMessages(this.agent).notStarted);
      return;
    }

    // After await, if this.turn is no longer turn, return.
    if (this.turn !== turn) return;

    // 2. set turn.prompted = true; const reason = await agent.prompt(text).
    turn.prompted = true;

    try {
      const reason = await agent.prompt(text);

      // After await, if this.turn is no longer turn, return.
      if (this.turn !== turn) return;

      this.finish(turn, turn.stopped || reason === "end_turn" ? null : chatMessages(this.agent).incomplete);
    } catch (error) {
      // 3. If prompt rejects (and the turn is still current):
      if (this.turn !== turn) return;

      void this.discard(turn.slot);
      this.finish(turn, turn.stopped ? null : error instanceof SignInError ? chatMessages(this.agent).signIn : chatMessages(this.agent).unexpectedExit);
    }
  }

  // FACTORY:BEGIN chat-send
  /**
   * Takes a message for `agent`, the one the sender was shown, and returns at once with
   * this.state(). In order:
   * - this.closed: throw new ChatError(CLOSED, 409);
   * - agent !== this.agent: throw new ChatError(AGENT_CHANGED, 409), changing nothing;
   * - this.turn is not null: throw new ChatError(BUSY, 409), changing nothing;
   * - this.error = null; this.addMessage({ role: "user", text });
   * - this.slot ??= this.newSlot() (the agent starts on the first message and is reused);
   * - this.turn = { slot: this.slot, prompted: false, stopped: false, timer: undefined };
   * - void this.runTurn(this.turn, text); return this.state() (status "working").
   */
  send(text: string, agent: ChatAgentId): ChatState {
    if (this.closed) {
      throw new ChatError(CLOSED, 409);
    }
    if (agent !== this.agent) {
      throw new ChatError(AGENT_CHANGED, 409);
    }
    if (this.turn !== null) {
      throw new ChatError(chatMessages(this.agent).busy, 409);
    }
    this.error = null;
    this.addMessage({ role: "user", text });
    if (this.slot === null) {
      this.slot = this.newSlot();
    }
    this.turn = { slot: this.slot, prompted: false, stopped: false, timer: undefined };
    void this.runTurn(this.turn, text);
    return this.state();
  }
  // FACTORY:END chat-send

  // FACTORY:BEGIN select
  /**
   * Chooses the agent and returns this.state(). In order:
   * - this.closed: throw new ChatError(CLOSED, 409);
   * - agent === this.agent: return this.state(), changing nothing (even while working);
   * - this.turn is not null, or this.messages is not empty: throw new ChatError(AGENT_LOCKED, 409),
   *   changing nothing;
   * - else: this.agent = agent, this.error = null, and if this.slot is not null
   *   void this.discard(this.slot). Nothing is started until send().
   * reset() keeps the chosen agent.
   */
  select(agent: ChatAgentId): ChatState {
    if (this.closed) {
      throw new ChatError(CLOSED, 409);
    }
    if (agent === this.agent) {
      return this.state();
    }
    if (this.turn !== null || this.messages.length !== 0) {
      throw new ChatError(AGENT_LOCKED, 409);
    }
    this.agent = agent;
    this.error = null;
    if (this.slot !== null) {
      void this.discard(this.slot);
    }
    return this.state();
  }
  // FACTORY:END select

  /**
   * Stops the current turn and returns this.state(). Does nothing if there is no turn or it is
   * already stopped. Else sets turn.stopped = true and:
   * - if !turn.prompted (the agent is still starting): this.finish(turn, null). The message is
   *   never prompted; the starting agent is kept for the next message.
   * - else: await nothing; call cancel() on the agent (turn.slot.agent.then((a) => a.cancel()),
   *   with any failure ignored), and set turn.timer = setTimeout for STOP_TIMEOUT_MS that does
   *   void this.discard(turn.slot) and this.finish(turn, null).
   */
  stop(): ChatState {
    if (this.turn === null || this.turn.stopped) {
      return this.state();
    }
    this.turn.stopped = true;
    if (!this.turn.prompted) {
      this.finish(this.turn, null);
    } else {
      this.turn.slot.agent.then((a) => a.cancel()).catch(() => {});
      this.turn.timer = setTimeout(() => {
        void this.discard(this.turn!.slot);
        this.finish(this.turn!, null);
      }, STOP_TIMEOUT_MS);
    }
    return this.state();
  }

  /**
   * New chat. Synchronously (before any await): if there is a turn, clearTimeout(its timer) and
   * set this.turn = null; set this.messages = [] and this.error = null; if there is a slot,
   * const closing = this.discard(slot) (which clears this.slot, so its later events are ignored).
   * Then await that closing and resolve to this.state().
   */
  async reset(): Promise<ChatState> {
    // Synchronously: if there is a turn, clearTimeout(its timer) and set this.turn = null;
    if (this.turn !== null) {
      if (this.turn.timer !== undefined) {
        clearTimeout(this.turn.timer);
      }
      this.turn = null;
    }
    this.messages = [];
    this.error = null;
    // if there is a slot, const closing = this.discard(slot)
    let closing: Promise<void> | undefined;
    if (this.slot !== null) {
      closing = this.discard(this.slot);
    }
    // Then await that closing and resolve to this.state().
    if (closing !== undefined) {
      await closing;
    }
    return this.state();
  }

  /**
   * Shuts down, for good: sets this.closed = true; ends any turn with this.finish(turn, null);
   * discards the slot if there is one (also an agent still starting); then
   * await Promise.all([...this.closing]). Safe to call more than once. Never rejects.
   */
  async close(): Promise<void> {
    this.closed = true;
    // ends any turn with this.finish(turn, null);
    if (this.turn !== null) {
      this.finish(this.turn, null);
    }
    // discards the slot if there is one (also an agent still starting);
    if (this.slot !== null) {
      this.discard(this.slot);
    }
    // then await Promise.all([...this.closing]). Safe to call more than once. Never rejects.
    await Promise.all([...this.closing]);
  }
}

/** A new, empty chat that starts its agent with `start`: return new ChatSession(start). */
export function createChat(start: StartAgent): Chat {
  return new ChatSession(start);
}
