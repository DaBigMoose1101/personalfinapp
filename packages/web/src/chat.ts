// The dashboard chat's requests and state.
import type { ChatAgentId, ChatState } from "@finapp/shared/chat";
import { useEffect, useRef, useState } from "react";
import { NOT_RUNNING } from "./load.ts";

/** The pause after a reply before the next check, while Claude is working. */
export const CHAT_POLL_MS = 500;
/** The pause before trying again after a failed request. */
export const CHAT_RETRY_MS = 2000;

export type ChatResult =
  | { status: "ok"; chat: ChatState }
  | { status: "locked" }
  | { status: "error"; message: string };

export type ChatControls = {
  chat: ChatState | null;
  problem: string | null;
  send(text: string, agent: ChatAgentId): Promise<boolean>;
  stop(): void;
  reset(): void;
  select(agent: ChatAgentId): void;
};

/**
 * One chat request. With `body` undefined: a GET of `path` with the header Authorization:
 * "Bearer <token>". Otherwise a POST with also "Content-Type": "application/json" and
 * JSON.stringify(body). Both pass `signal`. Resolves to: status 200: { status: "ok", chat: the
 * reply's JSON }; 401: { status: "locked" }; any other status: { status: "error", message: the
 * reply's text }; fetch or reading the reply failing (also when aborted): { status: "error",
 * message: NOT_RUNNING }. Never rejects.
 */
export async function requestChat(token: string, path: string, body: unknown, signal: AbortSignal): Promise<ChatResult> {
  try {
    const init: RequestInit = { signal, headers: { Authorization: `Bearer ${token}` } };
    if (body !== undefined) {
      init.method = "POST";
      init.headers = { ...init.headers, "Content-Type": "application/json" };
      init.body = JSON.stringify(body);
    }
    const response = await fetch(path, init);
    if (response.status === 200) {
      const chat: ChatState = await response.json();
      return { status: "ok", chat };
    }
    if (response.status === 401) {
      return { status: "locked" };
    }
    const text = await response.text();
    return { status: "error", message: text };
  } catch {
    return { status: "error", message: NOT_RUNNING };
  }
}

/**
 * A React hook for the conversation. With a null token it makes no request and send resolves
 * false. Otherwise, in an effect on [token], it loads GET "/api/chat" once. After each reply that
 * is applied:
 * - "ok": chat = result.chat, problem = null; if chat.status is "working", GET "/api/chat" again
 *   CHAT_POLL_MS later (setTimeout, never setInterval); if "idle", no more requests;
 * - "error": problem = result.message (chat is kept), GET "/api/chat" again CHAT_RETRY_MS later;
 * - "locked": onLocked(), and no more requests.
 * At most one timer is pending: starting any request clears it, and so does applying a reply
 * (before it schedules its own). Every request, POSTs included, gets its number from a counter
 * BEFORE it is sent (before the await); a reply whose number is lower than that of an applied
 * reply is ignored completely, so an older reply never replaces a newer one. A failed send, stop
 * or reset is an "error" reply like any other: problem is set and the GET retry is scheduled.
 * After every await, if that request's signal is aborted, nothing at all is done (no state, no
 * timer, no onLocked): an aborted fetch looks like a failure and must not start a retry.
 * send(text, agent): POST "/api/chat/send" with { text, agent }; resolves true if that reply was "ok", else
 * false (also after unmounting). While one send is in flight, another resolves false without a
 * request. stop(): POST "/api/chat/stop" with {}. reset(): POST "/api/chat/new" with {}. Their
 * replies are applied by the same rules.
 * Unmounting (or a new token) clears the timer, aborts all requests with one AbortController and
 * ignores whatever arrives later. Keep `onLocked` in a ref so a new callback restarts nothing.
 */
export function useChat(token: string | null, onLocked: () => void): ChatControls {
  const [chat, setChat] = useState<ChatState | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const onLockedRef = useRef(onLocked);
  onLockedRef.current = onLocked;

  const abortControllerRef = useRef<AbortController | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestNumberRef = useRef(0);
  const appliedRequestNumberRef = useRef(-1);
  const sendInFlightRef = useRef(false);

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const applyResult = (result: ChatResult, requestNumber: number) => {
    if (requestNumber <= appliedRequestNumberRef.current) {
      return;
    }
    clearTimer();
    if (result.status === "ok") {
      appliedRequestNumberRef.current = requestNumber;
      setChat(result.chat);
      setProblem(null);
      if (result.chat.status === "working") {
        timerRef.current = setTimeout(() => {
          loadChat();
        }, CHAT_POLL_MS);
      }
    } else if (result.status === "error") {
      appliedRequestNumberRef.current = requestNumber;
      setProblem(result.message);
      timerRef.current = setTimeout(() => {
        loadChat();
      }, CHAT_RETRY_MS);
    } else if (result.status === "locked") {
      onLockedRef.current();
    }
  };

  const loadChat = () => {
    clearTimer();
    const requestNumber = ++requestNumberRef.current;
    const signal = abortControllerRef.current?.signal;
    if (!signal) return;

    requestChat(token!, "/api/chat", undefined, signal).then((result) => {
      if (signal.aborted) return;
      applyResult(result, requestNumber);
    });
  };

  useEffect(() => {
    if (!token) {
      clearTimer();
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      abortControllerRef.current = null;
      return;
    }

    const abortController = new AbortController();
    abortControllerRef.current = abortController;
    appliedRequestNumberRef.current = -1;

    loadChat();

    return () => {
      clearTimer();
      abortController.abort();
    };
  }, [token]);

  // FACTORY:BEGIN use-chat-send
  /**
   * Sends a message for `agent`, the one the screen names: POST "/api/chat/send" with
   * { text, agent }. Resolves true if that reply was "ok", else false (no token or signal, another
   * send in flight, or aborted). The reply is applied as described on useChat.
   */
  async function send(text: string, agent: ChatAgentId): Promise<boolean> {
    if (!token) return false;
    if (sendInFlightRef.current) return false;

    sendInFlightRef.current = true;

    try {
      const signal = abortControllerRef.current?.signal;
      if (!signal) {
        sendInFlightRef.current = false;
        return false;
      }

      const requestNumber = ++requestNumberRef.current;
      clearTimer();
      const result = await requestChat(token, "/api/chat/send", { text, agent }, signal);

      if (signal.aborted) {
        sendInFlightRef.current = false;
        return false;
      }

      applyResult(result, requestNumber);
      sendInFlightRef.current = false;

      return result.status === "ok";
    } catch {
      sendInFlightRef.current = false;
      return false;
    }
  }
  // FACTORY:END use-chat-send

  const stop = async () => {
    if (!token) return;
    const signal = abortControllerRef.current?.signal;
    if (!signal) return;

    const requestNumber = ++requestNumberRef.current;
    clearTimer();
    const result = await requestChat(token, "/api/chat/stop", {}, signal);

    if (signal.aborted) return;

    applyResult(result, requestNumber);
  };

  const reset = async () => {
    if (!token) return;
    const signal = abortControllerRef.current?.signal;
    if (!signal) return;

    const requestNumber = ++requestNumberRef.current;
    clearTimer();
    const result = await requestChat(token, "/api/chat/new", {}, signal);

    if (signal.aborted) return;

    applyResult(result, requestNumber);
  };

  // FACTORY:BEGIN use-chat-select
  /**
   * Chooses the agent: POST "/api/chat/agent" with { agent }, applied by the same rules as reset()
   * (no request without a token or signal; take the request number and clearTimer() before the
   * await; after it, do nothing if the signal is aborted, else applyResult).
   */
  async function select(agent: ChatAgentId): Promise<void> {
    if (!token) return;
    const signal = abortControllerRef.current?.signal;
    if (!signal) return;

    const requestNumber = ++requestNumberRef.current;
    clearTimer();
    const result = await requestChat(token, "/api/chat/agent", { agent }, signal);

    if (signal.aborted) return;

    applyResult(result, requestNumber);
  }
  // FACTORY:END use-chat-select

  return { chat, problem, send, stop, reset, select };
}
