// @vitest-environment jsdom
import { afterAll, expect, it, vi } from "vitest";
import { withIdleChat } from "./chat-stub.ts";

afterAll(() => vi.unstubAllGlobals());

it("takes the token before rendering, and again when the hash changes", async () => {
  const first = "1".repeat(64);
  const second = "2".repeat(64);
  const fetchMock = vi.fn<(input: string, init: RequestInit) => Promise<Response>>(
    async () => new Response("Internal error", { status: 500 }),
  );
  vi.stubGlobal("fetch", withIdleChat(fetchMock));
  document.body.innerHTML = '<div id="root"></div>';
  window.history.replaceState(null, "", `/#token=${first}`);
  const sent = () => fetchMock.mock.lastCall?.[1].headers;

  await import("./main.tsx");
  await vi.waitFor(() => expect(sent()).toEqual({ Authorization: `Bearer ${first}` }));
  await vi.waitFor(() => expect(document.body.textContent).toContain("Couldn't load your finances"));
  expect(window.location.hash).toBe("");
  expect(window.sessionStorage.getItem("finapp-token")).toBe(first);

  const before = fetchMock.mock.calls.length;
  window.location.hash = `#token=${second}`;
  await vi.waitFor(() => expect(sent()).toEqual({ Authorization: `Bearer ${second}` }));
  expect(fetchMock.mock.calls.length).toBeGreaterThan(before);
  expect(window.location.hash).toBe("");
});
