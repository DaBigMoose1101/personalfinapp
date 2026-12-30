# implement chat

target: packages/server/src/chat.ts
markers: chat-messages, select

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the necessary files to understand the types and constants I'll need.

1. First, I need to read the target file `packages/server/src/chat.ts` to see the full context including CHAT_AGENTS, ChatAgentId, ChatError, CLOSED, AGENT_LOCKED, ChatState, AgentMessages, and the ChatSession class.
2. Then I'll read the test file to understand what the tests expect.

Let me start by reading the target file and the shared chat types file.

### Tool read_file

```
{"path":"packages/server/src/chat.ts"}
```

→

```
    1  // The dashboard chat: one conversation held in memory, answered by an agent process.
    2  import type { AgentToolName } from "@finapp/shared/agent-tools";
    3  import { CHAT_AGENTS, type ChatAgentId, type ChatMessage, type ChatState } from "@finapp/shared/chat";
    4  import type { StopReason } from "@agentclientprotocol/sdk";
    5  
    6  /** A refusal whose message is safe to show the user. */
    7  export class ChatError extends Error {
    8    override name = "ChatError";
    9    status: 400 | 409;
   10    constructor(message: string, status: 400 | 409 = 409) {
   11      super(message);
   12      this.status = status;
   13    }
   14  }
   15  
   16  /** The agent needs the user to sign in. Thrown by an agent's start or prompt. */
   17  export class SignInError extends ChatError {}
   18  
   19  export type AgentProcess = {
   20    prompt(text: string): Promise<StopReason>;
   21    cancel(): Promise<void>;
   22    close(): Promise<void>;
   23  };
   24  
   25  export type ChatEvents = {
   26    onText(text: string): void;
   27    onTool(name: AgentToolName): void;
   28    onExit(): void;
   29  };
   30  
   31  export type StartAgent = (agent: ChatAgentId, events: ChatEvents) => Promise<AgentProcess>;
   32  
   33  export type Chat = {
   34    state(): ChatState;
   35    select(agent: ChatAgentId): ChatState;
   36    send(text: string): ChatState;
   37    stop(): ChatState;
   38    reset(): Promise<ChatState>;
   39    close(): Promise<void>;
   40  };
   41  
   42  export const CLOSED = "The app is closing.";
   43  /** The refusal of select() while there is a conversation. */
   44  export const AGENT_LOCKED = "Start a new chat to change the agent.";
   45  
   46  /** The messages that name the agent. */
   47  export type AgentMessages = {
   48    busy: string;
   49    incomplete: string;
   50    signIn: string;
   51    notStarted: string;
   52    unexpectedExit: string;
   53  };
   54  
   55  // FACTORY:BEGIN chat-messages
   56  /**
   57   * The messages for `agent`, using its label from CHAT_AGENTS:
   58   * - busy: "<label> is still answering. Wait, or press Stop."
   59   * - incomplete: "<label> stopped before finishing."
   60   * - notStarted: "<label> couldn't start. Try again."
   61   * - unexpectedExit: "<label> stopped unexpectedly. Send a message to start again."
   62   * - signIn: for "claude" exactly "Claude isn't signed in. Run claude in a terminal, sign in, then
   63   *   try again."; for "gemini" exactly "Gemini isn't signed in. Set GEMINI_API_KEY before npm start,
   64   *   then restart the app."
   65   */
   66  export function chatMessages(agent: ChatAgentId): AgentMessages {
   67    throw new Error("not implemented");
   68  }
   69  // FACTORY:END chat-messages
   70  
   71  /** Claude's messages. */
   72  export const {
   73    busy: BUSY, incomplete: INCOMPLETE, signIn: SIGN_IN, notStarted: NOT_STARTED, unexpectedExit: UNEXPECTED_EXIT,
   74  } = chatMessages("claude");
   75  
   76  export const MAX_MESSAGES = 200;
   77  export const MAX_MESSAGE_CHARS = 100_000;
   78  /** How long a stopped turn may take to end before the agent is closed. */
   79  export const STOP_TIMEOUT_MS = 5000;
   80  
   81  /** One agent: starting or started. Events and results of any slot but the current one are ignored. */
   82  type Slot = { agent: Promise<AgentProcess> };
   83  
   84  /** The turn being answered. `prompted` becomes true once prompt() has been called. */
   85  type Turn = {
   86    slot: Slot;
   87    prompted: boolean;
   88    stopped: boolean;
   89    timer: ReturnType<typeof setTimeout> | undefined;
   90  };
   91  
   92  class ChatSession implements Chat {
   93    private start: StartAgent;
   94    private agent: ChatAgentId = "claude";
   95    private messages: ChatMessage[] = [];
   96    private error: string | null = null;
   97    private closed = false;
   98    private slot: Slot | null = null;
   99    /** Non-
```

### Tool read_file

```
{"path":"packages/shared/src/chat.ts"}
```

→

```
    1  // The dashboard chat's data, as the server sends it. No imports of code: the dashboard uses it.
    2  import type { AgentToolName } from "./agent-tools.ts";
    3  
    4  export type ChatMessage = { role: "user" | "agent"; text: string } | { role: "tool"; name: AgentToolName };
    5  /** The agents the chat can use. */
    6  export type ChatAgentId = "claude" | "gemini";
    7  
    8  /** In the order the picker lists them. `provider` is who receives the user's messages and data. */
    9  export const CHAT_AGENTS: readonly { id: ChatAgentId; label: string; provider: string }[] = [
   10    { id: "claude", label: "Claude", provider: "Anthropic" },
   11    { id: "gemini", label: "Gemini", provider: "Google" },
   12  ];
   13  
   14  export type ChatState = { agent: ChatAgentId; status: "idle" | "working"; messages: ChatMessage[]; error: string | null };
   15  
   16  /** The longest message the user can send. */
   17  export const MAX_CHAT_TEXT = 4000;
```

## Turn 2 (tool_calls)

### Thinking

Now let me read the test file to understand what the tests expect.

### Tool read_file

```
{"path":"packages/server/src/chat.test.ts"}
```

→

```
    1  // AC9: the conversation, with a fake agent.
    2  import type { StopReason } from "@agentclientprotocol/sdk";
    3  import { afterEach, describe, expect, it, vi } from "vitest";
    4  import {
    5    AGENT_LOCKED, BUSY, chatMessages, ChatError, CLOSED, createChat, INCOMPLETE, MAX_MESSAGE_CHARS, MAX_MESSAGES, NOT_STARTED, SIGN_IN,
    6    SignInError, STOP_TIMEOUT_MS, UNEXPECTED_EXIT, type AgentProcess, type ChatEvents,
    7  } from "./chat.ts";
    8  
    9  function deferred<T>() {
   10    let resolve!: (value: T) => void;
   11    let reject!: (error: unknown) => void;
   12    const promise = new Promise<T>((a, b) => { resolve = a; reject = b; });
   13    return { promise, resolve, reject };
   14  }
   15  
   16  function fakeAgent() {
   17    const prompts: { text: string; done: ReturnType<typeof deferred<StopReason>> }[] = [];
   18    const agent = {
   19      prompts,
   20      prompt: vi.fn((text: string) => {
   21        const done = deferred<StopReason>();
   22        prompts.push({ text, done });
   23        return done.promise;
   24      }),
   25      cancel: vi.fn(async () => {}),
   26      close: vi.fn(async () => {}),
   27    };
   28    return agent;
   29  }
   30  
   31  /** Each start is held until the test settles it. */
   32  function setup() {
   33    const starts: { events: ChatEvents; started: ReturnType<typeof deferred<AgentProcess>>; agent: ReturnType<typeof fakeAgent> }[] = [];
   34    const ids: string[] = [];
   35    const chat = createChat((id, events) => {
   36      ids.push(id);
   37      const started = deferred<AgentProcess>();
   38      starts.push({ events, started, agent: fakeAgent() });
   39      return started.promise;
   40    });
   41    const ready = async (n = 0) => {
   42      starts[n]!.started.resolve(starts[n]!.agent);
   43      await flush();
   44      return starts[n]!;
   45    };
   46    return { chat, starts, ready, ids };
   47  }
   48  const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
   49  const IDLE = { agent: "claude", status: "idle", messages: [], error: null };
   50  const user = (text: string) => ({ role: "user", text });
   51  const agentSays = (text: string) => ({ role: "agent", text });
   52  
   53  afterEach(() => vi.useRealTimers());
   54  
   55  describe("send", () => {
   56    it("starts nothing until the first message, returns at once, and reuses the agent", async () => {
   57      const { chat, starts, ready } = setup();
   58      expect(chat.state()).toEqual(IDLE);
   59      expect(starts).toHaveLength(0);
   60      expect(chat.send("one")).toEqual({ agent: "claude", status: "working", messages: [user("one")], error: null });
   61      const first = await ready();
   62      expect(first.agent.prompts.map((p) => p.text)).toEqual(["one"]);
   63      first.events.onText("Hel");
   64      first.events.onText("lo");
   65      first.events.onTool("get_accounts");
   66      first.events.onText("Done");
   67      first.agent.prompts[0]!.done.resolve("end_turn");
   68      await flush();
   69      expect(chat.state()).toEqual({
   70        agent: "claude", status: "idle", error: null,
   71        messages: [user("one"), agentSays("Hello"), { role: "tool", name: "get_accounts" }, agentSays("Done")],
   72      });
   73      chat.send("two");
   74      await flush();
   75      expect(starts).toHaveLength(1);
   76      expect(first.agent.prompts.map((p) => p.text)).toEqual(["one", "two"]);
   77    });
   78  
   79    it("gives a copy", async () => {
   80      const { chat } = setup();
   81      const state = chat.send("one");
   82      state.messages.push(user("x") as never);
   83      (state.messages[0] as { text: string }).text = "changed";
   84      expect(chat.state().messages).toEqual([user("one")]);
   85    });
   86  
   87    it("refuses a second message while working", async () => {
   88      const { chat } = setup();
   89      chat.send("one");

```

## Turn 3 (tool_calls)

### Thinking

Let me read the rest of the test file to see the remaining tests for `select`.

### Tool read_file

```
{"path":"packages/server/src/chat.test.ts","start_line":400}
```

→

```
  400      expect(chat.state()).toEqual(before);
  401      expect(first.agent.close).not.toHaveBeenCalled();
  402    });
  403  
  404    it("refuses after close", async () => {
  405      const { chat } = setup();
  406      await chat.close();
  407      expect(thrown(() => chat.select("gemini"))).toMatchObject({ status: 409, message: CLOSED });
  408    });
  409  
  410    it("can change after New chat, which keeps the agent and closes the old one", async () => {
  411      const { chat, starts, ready, ids } = setup();
  412      chat.send("q");
  413      const first = await ready();
  414      await chat.reset();
  415      expect(first.agent.close).toHaveBeenCalled();
  416      chat.select("gemini");
  417      chat.send("q2");
  418      await chat.reset();
  419      expect(chat.state()).toEqual({ ...IDLE, agent: "gemini" });
  420      chat.send("q3");
  421      expect(ids).toEqual(["claude", "gemini", "gemini"]);
  422      expect(starts).toHaveLength(3);
  423    });
  424  
  425    it("ignores late events of a discarded agent", async () => {
  426      const { chat, ready } = setup();
  427      chat.send("q");
  428      const first = await ready();
  429      await chat.reset();
  430      chat.select("gemini");
  431      chat.send("new");
  432      first.events.onText("old");
  433      first.events.onTool("get_accounts");
  434      first.events.onExit();
  435      first.agent.prompts[0]!.done.resolve("end_turn");
  436      await flush();
  437      expect(chat.state()).toEqual({ agent: "gemini", status: "working", messages: [user("new")], error: null });
  438    });
  439  });
  440  
  441  describe("Gemini's messages in the chat (020 AC10)", () => {
  442    const gemini = chatMessages("gemini");
  443    function chosen() {
  444      const set = setup();
  445      set.chat.select("gemini");
  446      set.chat.send("q");
  447      return set;
  448    }
  449  
  450    it("busy", () => {
  451      const { chat } = chosen();
  452      expect(() => chat.send("two")).toThrow(gemini.busy);
  453    });
  454  
  455    it.each([
  456      ["sign in at startup", new SignInError("x"), gemini.signIn],
  457      ["did not start", new Error("secret detail"), gemini.notStarted],
  458    ])("%s", async (_name, failure, message) => {
  459      const { chat, starts } = chosen();
  460      starts[0]!.started.reject(failure);
  461      await flush();
  462      expect(chat.state().error).toBe(message);
  463    });
  464  
  465    it.each([
  466      ["sign in during a turn", new SignInError("x"), gemini.signIn],
  467      ["failed during a turn", new Error("secret detail"), gemini.unexpectedExit],
  468    ])("%s", async (_name, failure, message) => {
  469      const { chat, ready } = chosen();
  470      const first = await ready();
  471      first.agent.prompts[0]!.done.reject(failure);
  472      await flush();
  473      expect(chat.state().error).toBe(message);
  474    });
  475  
  476    it("incomplete, and exited by itself", async () => {
  477      const { chat, ready } = chosen();
  478      const first = await ready();
  479      first.agent.prompts[0]!.done.resolve("refusal");
  480      await flush();
  481      expect(chat.state().error).toBe(gemini.incomplete);
  482      chat.send("again");
  483      await flush();
  484      first.events.onExit();
  485      expect(chat.state().error).toBe(gemini.unexpectedExit);
  486    });
  487  });
[lines 400-487 of 487]
```

## Turn 4 (tool_calls)

### Thinking

Now I have all the information I need. Let me implement both functions:

1. `chatMessages(agent: ChatAgentId): AgentMessages` - This function needs to return messages based on the agent's label from CHAT_AGENTS.

Looking at CHAT_AGENTS:
- "claude" has label "Claude"
- "gemini" has label "Gemini"

The messages are:
- busy: "<label> is still answering. Wait, or press Stop."
- incomplete: "<label> stopped before finishing."
- notStarted: "<label> couldn't start. Try again."
- unexpectedExit: "<label> stopped unexpectedly. Send a message to start again."
- signIn: for "claude" exactly "Claude isn't signed in. Run claude in a terminal, sign in, then try again."; for "gemini" exactly "Gemini isn't signed in. Set GEMINI_API_KEY before npm start, then restart the app."

2. `select(agent: ChatAgentId): ChatState` - This is a method of ChatSession class.

The logic:
- this.closed: throw new ChatError(CLOSED, 409);
- agent === this.agent: return this.state(), changing nothing (even while working);
- this.turn is not null, or this.messages is not empty: throw new ChatError(AGENT_LOCKED, 409), changing nothing;
- else: this.agent = agent, this.error = null, and if this.slot is not null void this.discard(this.slot). Nothing is started until send().

Let me implement these:

### Reply

Now I have all the context. Let me implement both functions.

### Tool write_function

```
{"marker":"chat-messages","code":"// FACTORY:BEGIN chat-messages\n/**\n * The messages for `agent`, using its label from CHAT_AGENTS:\n * - busy: \"<label> is still answering. Wait, or press Stop.\"\n * - incomplete: \"<label> stopped before finishing.\"\n * - notStarted: \"<label> couldn't start. Try again.\"\n * - unexpectedExit: \"<label> stopped unexpectedly. Send a message to start again.\"\n * - signIn: for \"claude\" exactly \"Claude isn't signed in. Run claude in a terminal, sign in, then\n *   try again.\"; for \"gemini\" exactly \"Gemini isn't signed in. Set GEMINI_API_KEY before npm start,\n *   then restart the app.\"\n */\nexport function chatMessages(agent: ChatAgentId): AgentMessages {\n  const entry = CHAT_AGENTS.find((a) => a.id === agent)!;\n  const label = entry.label;\n  return {\n    busy: `${label} is still answering. Wait, or press Stop.`,\n    incomplete: `${label} stopped before finishing.`,\n    notStarted: `${label} couldn't start. Try again.`,\n    unexpectedExit: `${label} stopped unexpectedly. Send a message to start again.`,\n    signIn:\n      agent === \"claude\"\n        ? \"Claude isn't signed in. Run claude in a terminal, sign in, then try again.\"\n        : \"Gemini isn't signed in. Set GEMINI_API_KEY before npm start, then restart the app.\",\n  };\n}\n// FACTORY:END chat-messages"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

### Tool write_function

```
{"marker":"select","code":"  // FACTORY:BEGIN select\n  /**\n   * Chooses the agent and returns this.state(). In order:\n   * - this.closed: throw new ChatError(CLOSED, 409);\n   * - agent === this.agent: return this.state(), changing nothing (even while working);\n   * - this.turn is not null, or this.messages is not empty: throw new ChatError(AGENT_LOCKED, 409),\n   *   changing nothing;\n   * - else: this.agent = agent, this.error = null, and if this.slot is not null\n   *   void this.discard(this.slot). Nothing is started until send().\n   * reset() keeps the chosen agent.\n   */\n  select(agent: ChatAgentId): ChatState {\n    if (this.closed) {\n      throw new ChatError(CLOSED, 409);\n    }\n    if (agent === this.agent) {\n      return this.state();\n    }\n    if (this.turn !== null || this.messages.length !== 0) {\n      throw new ChatError(AGENT_LOCKED, 409);\n    }\n    this.agent = agent;\n    this.error = null;\n    if (this.slot !== null) {\n      void this.discard(this.slot);\n    }\n    return this.state();\n  }\n  // FACTORY:END select"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 5 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code. Let me rewrite both functions without those lines.

### Tool write_function

```
{"marker":"chat-messages","code":"/**\n * The messages for `agent`, using its label from CHAT_AGENTS:\n * - busy: \"<label> is still answering. Wait, or press Stop.\"\n * - incomplete: \"<label> stopped before finishing.\"\n * - notStarted: \"<label> couldn't start. Try again.\"\n * - unexpectedExit: \"<label> stopped unexpectedly. Send a message to start again.\"\n * - signIn: for \"claude\" exactly \"Claude isn't signed in. Run claude in a terminal, sign in, then\n *   try again.\"; for \"gemini\" exactly \"Gemini isn't signed in. Set GEMINI_API_KEY before npm start,\n *   then restart the app.\"\n */\nexport function chatMessages(agent: ChatAgentId): AgentMessages {\n  const entry = CHAT_AGENTS.find((a) => a.id === agent)!;\n  const label = entry.label;\n  return {\n    busy: `${label} is still answering. Wait, or press Stop.`,\n    incomplete: `${label} stopped before finishing.`,\n    notStarted: `${label} couldn't start. Try again.`,\n    unexpectedExit: `${label} stopped unexpectedly. Send a message to start again.`,\n    signIn:\n      agent === \"claude\"\n        ? \"Claude isn't signed in. Run claude in a terminal, sign in, then try again.\"\n        : \"Gemini isn't signed in. Set GEMINI_API_KEY before npm start, then restart the app.\",\n  };\n}"}
```

→

```
OK: wrote 24 lines between the chat-messages markers; still to write: select
```

### Tool write_function

```
{"marker":"select","code":"  /**\n   * Chooses the agent and returns this.state(). In order:\n   * - this.closed: throw new ChatError(CLOSED, 409);\n   * - agent === this.agent: return this.state(), changing nothing (even while working);\n   * - this.turn is not null, or this.messages is not empty: throw new ChatError(AGENT_LOCKED, 409),\n   *   changing nothing;\n   * - else: this.agent = agent, this.error = null, and if this.slot is not null\n   *   void this.discard(this.slot). Nothing is started until send().\n   * reset() keeps the chosen agent.\n   */\n  select(agent: ChatAgentId): ChatState {\n    if (this.closed) {\n      throw new ChatError(CLOSED, 409);\n    }\n    if (agent === this.agent) {\n      return this.state();\n    }\n    if (this.turn !== null || this.messages.length !== 0) {\n      throw new ChatError(AGENT_LOCKED, 409);\n    }\n    this.agent = agent;\n    this.error = null;\n    if (this.slot !== null) {\n      void this.discard(this.slot);\n    }\n    return this.state();\n  }"}
```

→

```
OK: wrote 27 lines between the select markers; all functions written
```

## Stopped: every marker written
