// The dashboard chat: one conversation held in memory, answered by an agent process.
import type { AgentToolName } from "@finapp/shared/agent-tools";
import type { ChatMessage, ChatState } from "@finapp/shared/chat";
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

/** Claude needs the user to sign in. Thrown by an agent's start or prompt. */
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

export type StartAgent = (events: ChatEvents) => Promise<AgentProcess>;

export type Chat = {
  state(): ChatState;
  send(text: string): ChatState;
  stop(): ChatState;
  reset(): Promise<ChatState>;
  close(): Promise<void>;
};

export const BUSY = "Claude is still answering. Wait, or press Stop.";
export const CLOSED = "The app is closing.";
export const INCOMPLETE = "Claude stopped before finishing.";
export const SIGN_IN = "Claude isn't signed in. Run claude in a terminal, sign in, then try again.";
export const NOT_STARTED = "Claude couldn't start. Try again.";
export const UNEXPECTED_EXIT = "Claude stopped unexpectedly. Send a message to start again.";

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

  // FACTORY:BEGIN chat-state
  /**
   * A copy of the conversation: status "working" while this.turn is not null, else "idle";
   * messages is a new array of new (shallow-copied) objects; error is this.error. Changing the
   * result never changes this object.
   */
  state(): ChatState {
    return {
      status: this.turn !== null ? "working" : "idle",
      messages: this.messages.map((m) => ({ ...m })),
      error: this.error,
    };
  }
  // FACTORY:END chat-state

  // FACTORY:BEGIN chat-add-message
  /** Appends `message`, then drops the oldest messages so that at most MAX_MESSAGES remain. */
  private addMessage(message: ChatMessage): void {
    this.messages.push(message);
    while (this.messages.length > MAX_MESSAGES) {
      this.messages.shift();
    }
  }
  // FACTORY:END chat-add-message

  // FACTORY:BEGIN chat-add-text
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
  // FACTORY:END chat-add-text

  // FACTORY:BEGIN chat-new-slot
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
              this.finish(this.turn, this.turn.stopped ? null : UNEXPECTED_EXIT);
            }
          },
        };
        resolve(this.start(events));
      }),
    };
    slot.agent.catch(() => {});
    return slot;
  }
  // FACTORY:END chat-new-slot

  // FACTORY:BEGIN chat-discard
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
  // FACTORY:END chat-discard

  // FACTORY:BEGIN chat-finish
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
  // FACTORY:END chat-finish

  // FACTORY:BEGIN chat-run-turn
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
      this.finish(turn, turn.stopped ? null : error instanceof SignInError ? SIGN_IN : NOT_STARTED);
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

      this.finish(turn, turn.stopped || reason === "end_turn" ? null : INCOMPLETE);
    } catch (error) {
      // 3. If prompt rejects (and the turn is still current):
      if (this.turn !== turn) return;

      void this.discard(turn.slot);
      this.finish(turn, turn.stopped ? null : error instanceof SignInError ? SIGN_IN : UNEXPECTED_EXIT);
    }
  }
  // FACTORY:END chat-run-turn

  // FACTORY:BEGIN chat-send
  /**
   * Takes a message and returns at once with this.state(). In order:
   * - this.closed: throw new ChatError(CLOSED, 409);
   * - this.turn is not null: throw new ChatError(BUSY, 409), changing nothing;
   * - this.error = null; this.addMessage({ role: "user", text });
   * - this.slot ??= this.newSlot() (the agent starts on the first message and is reused);
   * - this.turn = { slot: this.slot, prompted: false, stopped: false, timer: undefined };
   * - void this.runTurn(this.turn, text); return this.state() (status "working").
   */
  send(text: string): ChatState {
    if (this.closed) {
      throw new ChatError(CLOSED, 409);
    }
    if (this.turn !== null) {
      throw new ChatError(BUSY, 409);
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

  // FACTORY:BEGIN chat-stop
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
  // FACTORY:END chat-stop

  // FACTORY:BEGIN chat-reset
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
  // FACTORY:END chat-reset

  // FACTORY:BEGIN chat-close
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
  // FACTORY:END chat-close
}

// FACTORY:BEGIN create-chat
/** A new, empty chat that starts its agent with `start`: return new ChatSession(start). */
export function createChat(start: StartAgent): Chat {
  return new ChatSession(start);
}
// FACTORY:END create-chat
