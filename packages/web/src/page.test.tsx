// @vitest-environment jsdom
// Spec 023: usePage.
import { act, cleanup, renderHook } from "@testing-library/react";
import { createElement, StrictMode, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { usePage } from "./page.ts";

const scrollTo = vi.fn();
const at = (url: string) => window.history.replaceState(null, "", url);
const address = () => window.location.pathname + window.location.search + window.location.hash;
const pop = (url: string) =>
  act(() => {
    at(url);
    window.dispatchEvent(new PopStateEvent("popstate"));
  });

beforeEach(() => {
  at("/");
  document.title = "";
  scrollTo.mockReset();
  vi.stubGlobal("scrollTo", scrollTo);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("usePage", () => {
  it.each([
    ["/", "home", "Home"],
    ["/analysis", "analysis", "Analysis"],
    ["/account?x=1", "account", "Account"],
    ["/nope", "home", "Home"],
  ])("starts at %s with its title", (url, page, label) => {
    at(url);
    const hook = renderHook(() => usePage());
    expect(hook.result.current.page).toBe(page);
    expect(document.title).toBe(`${label} - Personal Finance`);
    expect(address()).toBe(url);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("pushes the path alone, sets the page and title, then scrolls to the top", () => {
    at("/?q=1#frag");
    const hook = renderHook(() => usePage());
    const push = vi.spyOn(window.history, "pushState");
    const length = window.history.length;
    act(() => hook.result.current.go("analysis"));
    expect(push.mock.calls).toEqual([[null, "", "/analysis"]]);
    expect(window.history.length).toBe(length + 1);
    expect(address()).toBe("/analysis");
    expect(hook.result.current.page).toBe("analysis");
    expect(document.title).toBe("Analysis - Personal Finance");
    expect(scrollTo.mock.calls).toEqual([[0, 0]]);
    act(() => hook.result.current.go("home"));
    expect(address()).toBe("/");
    expect(document.title).toBe("Home - Personal Finance");
  });

  it("only scrolls when going to the shown page", () => {
    at("/account");
    const hook = renderHook(() => usePage());
    const push = vi.spyOn(window.history, "pushState");
    const length = window.history.length;
    act(() => hook.result.current.go("account"));
    expect(push).not.toHaveBeenCalled();
    expect(window.history.length).toBe(length);
    expect(scrollTo.mock.calls).toEqual([[0, 0]]);
  });

  it("follows popstate without pushing or scrolling", () => {
    const hook = renderHook(() => usePage());
    const push = vi.spyOn(window.history, "pushState");
    pop("/account");
    expect(hook.result.current.page).toBe("account");
    expect(document.title).toBe("Account - Personal Finance");
    pop("/analysis");
    expect(hook.result.current.page).toBe("analysis");
    pop("/");
    expect(hook.result.current.page).toBe("home");
    expect(push).not.toHaveBeenCalled();
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("removes its popstate listener on unmount, also under StrictMode", () => {
    const add = vi.spyOn(window, "addEventListener");
    const remove = vi.spyOn(window, "removeEventListener");
    const hook = renderHook(() => usePage(), {
      wrapper: ({ children }: { children: ReactNode }) => createElement(StrictMode, null, children),
    });
    hook.unmount();
    const listeners = (spy: typeof add | typeof remove) => spy.mock.calls.filter(([type]) => type === "popstate").map((c) => c[1]);
    expect(listeners(add).length).toBeGreaterThan(0);
    for (const listener of listeners(add)) expect(listeners(remove)).toContain(listener);
  });
});
