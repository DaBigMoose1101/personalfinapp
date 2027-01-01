// @vitest-environment jsdom
// Spec 023 AC6: a launch link on a page address, also pasted into an open tab.
import { act, fireEvent, within } from "@testing-library/react";
import { afterAll, expect, it, vi } from "vitest";
import { withIdleChat } from "./chat-stub.ts";

afterAll(() => vi.unstubAllGlobals());

it("keeps the page of the link, and of each new link", async () => {
  const first = "1".repeat(64);
  const fetchMock = vi.fn<(input: string, init: RequestInit) => Promise<Response>>(
    async () => new Response("Internal error", { status: 500 }),
  );
  vi.stubGlobal("fetch", withIdleChat(fetchMock));
  vi.stubGlobal("scrollTo", vi.fn());
  document.body.innerHTML = '<div id="root"></div>';
  window.history.replaceState(null, "", `/analysis#token=${first}`);
  const currentLink = () => document.querySelector("nav [aria-current]")?.textContent;
  const address = () => window.location.pathname + window.location.hash;

  await import("./main.tsx");
  await vi.waitFor(() => expect(currentLink()).toBe("Analysis"));
  expect(address()).toBe("/analysis");
  expect(window.sessionStorage.getItem("finapp-token")).toBe(first);
  expect(document.title).toBe("Analysis - Personal Finance");

  let token = 2;
  for (const [path, label] of [["/", "Home"], ["/analysis", "Analysis"], ["/account", "Account"]] as const) {
    const nav = () => within(document.querySelector("nav")!);
    await act(async () => { fireEvent.click(nav().getByRole("link", { name: label })); });
    const next = String(token++).repeat(64);
    window.location.hash = `#token=${next}`;
    await vi.waitFor(() => expect(fetchMock.mock.lastCall?.[1].headers).toEqual({ Authorization: `Bearer ${next}` }));
    await vi.waitFor(() => expect(currentLink()).toBe(label));
    expect(address()).toBe(path);
  }
  for (const [path, label] of [["/analysis", "Analysis"], ["/", "Home"]] as const) {
    await act(async () => { fireEvent.click(within(document.querySelector("nav")!).getByRole("link", { name: label })); });
    expect(address()).toBe(path);
    expect(window.location.href).not.toContain("token");
  }
});
