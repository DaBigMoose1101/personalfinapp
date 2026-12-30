// AC9: the conversation, with a fake agent.
import type { StopReason } from "@agentclientprotocol/sdk";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AGENT_CHANGED, AGENT_LOCKED, BUSY, chatMessages, ChatError, CLOSED, createChat, INCOMPLETE, MAX_MESSAGE_CHARS, MAX_MESSAGES, NOT_STARTED, SIGN_IN,
  SignInError, STOP_TIMEOUT_MS, UNEXPECTED_EXIT, type AgentProcess, type ChatEvents,
} from "./chat.ts";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
}

function fakeAgent() {
  const prompts: { text: string; done: ReturnType<typeof deferred<StopReason>> }[] = [];
  const agent = {
    prompts,
    prompt: vi.fn((text: string) => {
      const done = deferred<StopReason>();
      prompts.push({ text, done });
      return done.promise;
    }),
    cancel: vi.fn(async () => {}),
    close: vi.fn(async () => {}),
  };
  return agent;
}

/** Each start is held until the test settles it. */
function setup() {
  const starts: { events: ChatEvents; started: ReturnType<typeof deferred<AgentProcess>>; agent: ReturnType<typeof fakeAgent> }[] = [];
  const ids: string[] = [];
  const chat = createChat((id, events) => {
    ids.push(id);
    const started = deferred<AgentProcess>();
    starts.push({ events, started, agent: fakeAgent() });
    return started.promise;
  });
  const ready = async (n = 0) => {
    starts[n]!.started.resolve(starts[n]!.agent);
    await flush();
    return starts[n]!;
  };
  return { chat, starts, ready, ids };
}
const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
const IDLE = { agent: "claude", status: "idle", messages: [], error: null };
const user = (text: string) => ({ role: "user", text });
const agentSays = (text: string) => ({ role: "agent", text });

afterEach(() => vi.useRealTimers());

describe("send", () => {
  it("starts nothing until the first message, returns at once, and reuses the agent", async () => {
    const { chat, starts, ready } = setup();
    expect(chat.state()).toEqual(IDLE);
    expect(starts).toHaveLength(0);
    expect(chat.send("one", chat.state().agent)).toEqual({ agent: "claude", status: "working", messages: [user("one")], error: null });
    const first = await ready();
    expect(first.agent.prompts.map((p) => p.text)).toEqual(["one"]);
    first.events.onText("Hel");
    first.events.onText("lo");
    first.events.onTool("get_accounts");
    first.events.onText("Done");
    first.agent.prompts[0]!.done.resolve("end_turn");
    await flush();
    expect(chat.state()).toEqual({
      agent: "claude", status: "idle", error: null,
      messages: [user("one"), agentSays("Hello"), { role: "tool", name: "get_accounts" }, agentSays("Done")],
    });
    chat.send("two", chat.state().agent);
    await flush();
    expect(starts).toHaveLength(1);
    expect(first.agent.prompts.map((p) => p.text)).toEqual(["one", "two"]);
  });

  it("gives a copy", async () => {
    const { chat } = setup();
    const state = chat.send("one", chat.state().agent);
    state.messages.push(user("x") as never);
    (state.messages[0] as { text: string }).text = "changed";
    expect(chat.state().messages).toEqual([user("one")]);
  });

  it("refuses a second message while working", async () => {
    const { chat } = setup();
    chat.send("one", chat.state().agent);
    let error: unknown;
    try { chat.send("two", chat.state().agent); } catch (e) { error = e; }
    expect(error).toBeInstanceOf(ChatError);
    expect(error).toMatchObject({ status: 409, message: BUSY });
    expect(BUSY).toBe("Claude is still answering. Wait, or press Stop.");
    expect(chat.state().messages).toEqual([user("one")]);
  });
});

describe("how a turn ends", () => {
  async function turn() {
    const set = setup();
    set.chat.send("q", set.chat.state().agent);
    const first = await set.ready();
    return { ...set, first, done: first.agent.prompts[0]!.done };
  }

  it.each(["max_tokens", "max_turn_requests", "refusal", "cancelled"] as const)("%s is incomplete", async (reason) => {
    const { chat, done } = await turn();
    done.resolve(reason);
    await flush();
    expect(chat.state()).toMatchObject({ status: "idle", error: INCOMPLETE });
    expect(INCOMPLETE).toBe("Claude stopped before finishing.");
  });

  it.each([
    ["sign in needed", new SignInError("x"), SIGN_IN],
    ["failed during the turn", new Error("secret detail"), UNEXPECTED_EXIT],
  ])("%s: closes the agent and starts a new one next time", async (_name, failure, message) => {
    const { chat, done, first, starts } = await turn();
    done.reject(failure);
    await flush();
    expect(chat.state()).toEqual({ agent: "claude", status: "idle", messages: [user("q")], error: message });
    expect(first.agent.close).toHaveBeenCalled();
    chat.send("again", chat.state().agent);
    expect(chat.state().error).toBeNull();
    expect(starts).toHaveLength(2);
  });

  it.each([
    ["sign in at startup", new SignInError("x"), SIGN_IN],
    ["did not start", new Error("secret detail"), NOT_STARTED],
  ])("%s", async (_name, failure, message) => {
    const { chat, starts } = setup();
    chat.send("q", chat.state().agent);
    starts[0]!.started.reject(failure);
    await flush();
    expect(chat.state()).toEqual({ agent: "claude", status: "idle", messages: [user("q")], error: message });
    chat.send("again", chat.state().agent);
    expect(starts).toHaveLength(2);
  });

  it("survives a start that throws at once", async () => {
    const chat = createChat(() => { throw new Error("boom"); });
    chat.send("q", chat.state().agent);
    await flush();
    expect(chat.state()).toMatchObject({ status: "idle", error: NOT_STARTED });
  });

  it("an exit during a turn is unexpected; the next message restarts and keeps the messages", async () => {
    const { chat, first, starts } = await turn();
    first.events.onExit();
    expect(chat.state()).toMatchObject({ status: "idle", error: UNEXPECTED_EXIT });
    chat.send("again", chat.state().agent);
    expect(starts).toHaveLength(2);
    expect(chat.state().messages).toEqual([user("q"), user("again")]);
    first.events.onText("late");
    first.events.onTool("get_accounts");
    first.events.onExit();
    expect(chat.state()).toEqual({ agent: "claude", status: "working", messages: [user("q"), user("again")], error: null });
  });

  it("an exit while idle is silent", async () => {
    const { chat, done, first, starts } = await turn();
    done.resolve("end_turn");
    await flush();
    first.events.onExit();
    expect(chat.state().error).toBeNull();
    chat.send("again", chat.state().agent);
    expect(starts).toHaveLength(2);
  });
});

describe("stop", () => {
  it("does nothing when idle", () => {
    const { chat, starts } = setup();
    expect(chat.stop()).toEqual(IDLE);
    expect(starts).toHaveLength(0);
  });

  it.each(["cancelled", "end_turn", "refusal"] as const)("cancels, and a turn ending with %s has no error", async (reason) => {
    const { chat, ready } = setup();
    chat.send("q", chat.state().agent);
    const first = await ready();
    chat.stop();
    chat.stop();
    await flush();
    expect(first.agent.cancel).toHaveBeenCalledTimes(1);
    first.agent.prompts[0]!.done.resolve(reason);
    await flush();
    expect(chat.state()).toMatchObject({ status: "idle", error: null });
    expect(first.agent.close).not.toHaveBeenCalled();
  });

  it("closes the agent if the turn has not ended in 5 seconds", async () => {
    vi.useFakeTimers();
    const { chat, ready, starts } = setup();
    chat.send("q", chat.state().agent);
    const first = await ready();
    expect(chat.stop().status).toBe("working");
    await vi.advanceTimersByTimeAsync(STOP_TIMEOUT_MS - 1);
    expect(first.agent.close).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(STOP_TIMEOUT_MS).toBe(5000);
    expect(first.agent.close).toHaveBeenCalled();
    expect(chat.state()).toMatchObject({ status: "idle", error: null });
    chat.send("again", chat.state().agent);
    expect(starts).toHaveLength(2);
    first.agent.prompts[0]!.done.reject(new Error("closed"));
    first.events.onText("late");
    await flush();
    expect(chat.state()).toEqual({ agent: "claude", status: "working", messages: [user("q"), user("again")], error: null });
  });

  it("works during startup: the message is never prompted", async () => {
    const { chat, ready, starts } = setup();
    chat.send("q", chat.state().agent);
    expect(chat.stop()).toMatchObject({ status: "idle", error: null });
    const first = await ready();
    expect(first.agent.prompt).not.toHaveBeenCalled();
    chat.send("next", chat.state().agent);
    await flush();
    expect(starts).toHaveLength(1);
    expect(first.agent.prompts.map((p) => p.text)).toEqual(["next"]);
  });

  it("forgets a start that fails after a stop", async () => {
    const { chat, starts } = setup();
    chat.send("q", chat.state().agent);
    chat.stop();
    starts[0]!.started.reject(new Error("x"));
    await flush();
    expect(chat.state().error).toBeNull();
    chat.send("next", chat.state().agent);
    expect(starts).toHaveLength(2);
  });
});

describe("reset", () => {
  it("closes the agent, empties the state and ignores the old agent", async () => {
    const { chat, ready, starts } = setup();
    chat.send("q", chat.state().agent);
    const first = await ready();
    const result = chat.reset();
    expect(chat.state()).toEqual(IDLE);
    await expect(result).resolves.toEqual(IDLE);
    expect(first.agent.close).toHaveBeenCalledTimes(1);
    first.events.onText("late");
    first.events.onTool("get_accounts");
    first.agent.prompts[0]!.done.reject(new Error("closed"));
    first.events.onExit();
    await flush();
    expect(chat.state()).toEqual(IDLE);
    chat.send("new", chat.state().agent);
    expect(starts).toHaveLength(2);
  });

  it("clears an error, and works when nothing was started", async () => {
    const { chat, starts } = setup();
    await expect(chat.reset()).resolves.toEqual(IDLE);
    chat.send("q", chat.state().agent);
    starts[0]!.started.reject(new Error("x"));
    await flush();
    await expect(chat.reset()).resolves.toEqual(IDLE);
  });

  it("during startup closes the agent once it has started", async () => {
    const { chat, ready } = setup();
    chat.send("q", chat.state().agent);
    const result = chat.reset();
    const first = await ready();
    await expect(result).resolves.toEqual(IDLE);
    expect(first.agent.close).toHaveBeenCalled();
    expect(first.agent.prompt).not.toHaveBeenCalled();
  });
});

describe("close", () => {
  it("closes the agent, then refuses messages", async () => {
    const { chat, ready } = setup();
    chat.send("q", chat.state().agent);
    const first = await ready();
    await chat.close();
    await chat.close();
    expect(first.agent.close).toHaveBeenCalled();
    expect(chat.state().status).toBe("idle");
    expect(() => chat.send("x", chat.state().agent)).toThrow(ChatError);
    try { chat.send("x", chat.state().agent); } catch (e) { expect((e as ChatError).status).toBe(409); }
  });

  it("waits for an agent still starting and closes it", async () => {
    const { chat, starts } = setup();
    chat.send("q", chat.state().agent);
    let closed = false;
    const done = chat.close().then(() => (closed = true));
    await flush();
    expect(closed).toBe(false);
    starts[0]!.started.resolve(starts[0]!.agent);
    await done;
    expect(starts[0]!.agent.close).toHaveBeenCalled();
    expect(starts[0]!.agent.prompt).not.toHaveBeenCalled();
  });

  it("also waits for one that reset left closing, and never rejects", async () => {
    const { chat, ready } = setup();
    chat.send("q", chat.state().agent);
    const first = await ready();
    const slow = deferred<void>();
    first.agent.close.mockImplementation(() => slow.promise);
    const reset = chat.reset();
    let closed = false;
    const done = chat.close().then(() => (closed = true));
    await flush();
    expect(closed).toBe(false);
    slow.reject(new Error("x"));
    await done;
    await reset;
  });
});

describe("limits", () => {
  it("keeps the newest 200 messages", async () => {
    const { chat, ready } = setup();
    chat.send("q", chat.state().agent);
    const first = await ready();
    for (let i = 0; i < 205; i++) first.events.onTool("get_accounts");
    expect(chat.state().messages).toHaveLength(MAX_MESSAGES);
    expect(MAX_MESSAGES).toBe(200);
    expect(chat.state().messages[0]).toEqual({ role: "tool", name: "get_accounts" });
    first.events.onText("last");
    expect(chat.state().messages).toHaveLength(200);
    expect(chat.state().messages.at(-1)).toEqual(agentSays("last"));
  });

  it("cuts a message at 100,000 characters", async () => {
    const { chat, ready } = setup();
    chat.send("q", chat.state().agent);
    const first = await ready();
    first.events.onText("a".repeat(MAX_MESSAGE_CHARS + 10));
    first.events.onText("more");
    expect(MAX_MESSAGE_CHARS).toBe(100_000);
    expect((chat.state().messages[1] as { text: string }).text).toBe("a".repeat(100_000));
  });
});

describe("chatMessages (020 AC10)", () => {
  it("keeps Claude's messages word for word", () => {
    expect(chatMessages("claude")).toEqual({
      busy: "Claude is still answering. Wait, or press Stop.",
      incomplete: "Claude stopped before finishing.",
      signIn: "Claude isn't signed in. Run claude in a terminal, sign in, then try again.",
      notStarted: "Claude couldn't start. Try again.",
      unexpectedExit: "Claude stopped unexpectedly. Send a message to start again.",
    });
  });

  it("names Gemini", () => {
    expect(chatMessages("gemini")).toEqual({
      busy: "Gemini is still answering. Wait, or press Stop.",
      incomplete: "Gemini stopped before finishing.",
      signIn: "Gemini isn't signed in. Set GEMINI_API_KEY before npm start, then restart the app.",
      notStarted: "Gemini couldn't start. Try again.",
      unexpectedExit: "Gemini stopped unexpectedly. Send a message to start again.",
    });
  });
});

describe("select (020 AC10)", () => {
  const thrown = (run: () => unknown) => {
    try { run(); } catch (error) { return error; }
    return undefined;
  };

  it("starts with Claude, changes the agent without starting it, and starts the chosen one", () => {
    const { chat, starts, ids } = setup();
    expect(chat.state().agent).toBe("claude");
    expect(chat.select("gemini")).toEqual({ ...IDLE, agent: "gemini" });
    expect(starts).toHaveLength(0);
    chat.send("q", chat.state().agent);
    expect(ids).toEqual(["gemini"]);
    expect(AGENT_LOCKED).toBe("Start a new chat to change the agent.");
  });

  it("returns the state for the current agent, even while working", () => {
    const { chat, starts } = setup();
    chat.send("q", chat.state().agent);
    expect(chat.select("claude")).toEqual({ agent: "claude", status: "working", messages: [user("q")], error: null });
    expect(starts).toHaveLength(1);
  });

  it("refuses another agent while working, or while there are messages, changing nothing", async () => {
    const { chat, ready } = setup();
    chat.send("q", chat.state().agent);
    const locked = { status: 409, message: AGENT_LOCKED };
    expect(thrown(() => chat.select("gemini"))).toMatchObject(locked);
    const first = await ready();
    first.agent.prompts[0]!.done.resolve("max_tokens");
    await flush();
    const before = chat.state();
    expect(thrown(() => chat.select("gemini"))).toMatchObject(locked);
    expect(chat.state()).toEqual(before);
    expect(first.agent.close).not.toHaveBeenCalled();
  });

  it("refuses after close", async () => {
    const { chat } = setup();
    await chat.close();
    expect(thrown(() => chat.select("gemini"))).toMatchObject({ status: 409, message: CLOSED });
  });

  it("can change after New chat, which keeps the agent and closes the old one", async () => {
    const { chat, starts, ready, ids } = setup();
    chat.send("q", chat.state().agent);
    const first = await ready();
    await chat.reset();
    expect(first.agent.close).toHaveBeenCalled();
    chat.select("gemini");
    chat.send("q2", chat.state().agent);
    await ready(1);
    await chat.reset();
    expect(chat.state()).toEqual({ ...IDLE, agent: "gemini" });
    chat.send("q3", chat.state().agent);
    expect(ids).toEqual(["claude", "gemini", "gemini"]);
    expect(starts).toHaveLength(3);
  });

  it("ignores late events of a discarded agent", async () => {
    const { chat, ready } = setup();
    chat.send("q", chat.state().agent);
    const first = await ready();
    await chat.reset();
    chat.select("gemini");
    chat.send("new", chat.state().agent);
    first.events.onText("old");
    first.events.onTool("get_accounts");
    first.events.onExit();
    first.agent.prompts[0]!.done.resolve("end_turn");
    await flush();
    expect(chat.state()).toEqual({ agent: "gemini", status: "working", messages: [user("new")], error: null });
  });
});

describe("Gemini's messages in the chat (020 AC10)", () => {
  const gemini = chatMessages("gemini");
  function chosen() {
    const set = setup();
    set.chat.select("gemini");
    set.chat.send("q", set.chat.state().agent);
    return set;
  }

  it("busy", () => {
    const { chat } = chosen();
    expect(() => chat.send("two", chat.state().agent)).toThrow(gemini.busy);
  });

  it.each([
    ["sign in at startup", new SignInError("x"), gemini.signIn],
    ["did not start", new Error("secret detail"), gemini.notStarted],
  ])("%s", async (_name, failure, message) => {
    const { chat, starts } = chosen();
    starts[0]!.started.reject(failure);
    await flush();
    expect(chat.state().error).toBe(message);
  });

  it.each([
    ["sign in during a turn", new SignInError("x"), gemini.signIn],
    ["failed during a turn", new Error("secret detail"), gemini.unexpectedExit],
  ])("%s", async (_name, failure, message) => {
    const { chat, ready } = chosen();
    const first = await ready();
    first.agent.prompts[0]!.done.reject(failure);
    await flush();
    expect(chat.state().error).toBe(message);
  });

  it("incomplete, and exited by itself", async () => {
    const { chat, ready } = chosen();
    const first = await ready();
    first.agent.prompts[0]!.done.resolve("refusal");
    await flush();
    expect(chat.state().error).toBe(gemini.incomplete);
    chat.send("again", chat.state().agent);
    await flush();
    first.events.onExit();
    expect(chat.state().error).toBe(gemini.unexpectedExit);
  });
});

describe("send from a screen that names another agent (020)", () => {
  it("refuses it, starting nothing and keeping the chat as it is", () => {
    const start = vi.fn(async () => new Promise<never>(() => {}));
    const chat = createChat(start);
    chat.select("gemini");
    const before = chat.state();
    expect(() => chat.send("secret", "claude")).toThrow(expect.objectContaining({ status: 409, message: AGENT_CHANGED }));
    expect(chat.state()).toEqual(before);
    expect(start).not.toHaveBeenCalled();
  });
});
