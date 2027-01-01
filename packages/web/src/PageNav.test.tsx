// @vitest-environment jsdom
// Spec 023: the navigation links.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PageLink, PageNav } from "./PageNav.tsx";

const go = vi.fn();
/** Whether React prevented the last click; then stops jsdom from trying to navigate. */
let prevented: boolean | null = null;
const record = (event: Event) => {
  prevented = event.defaultPrevented;
  event.preventDefault();
};
beforeEach(() => {
  go.mockReset();
  prevented = null;
  document.addEventListener("click", record);
  document.addEventListener("auxclick", record);
});
afterEach(() => {
  cleanup();
  document.removeEventListener("click", record);
  document.removeEventListener("auxclick", record);
});

const link = (name: string) => screen.getByRole("link", { name }) as HTMLAnchorElement;

describe("PageLink", () => {
  it.each([["home", "/"], ["analysis", "/analysis"], ["account", "/account"]] as const)("is a real link to %s", (to, path) => {
    render(<PageLink to={to} go={go}>There</PageLink>);
    expect(link("There").getAttribute("href")).toBe(path);
    expect(link("There").hasAttribute("aria-current")).toBe(false);
  });

  it("marks itself only when current", () => {
    const view = render(<PageLink to="account" go={go} current>There</PageLink>);
    expect(link("There").getAttribute("aria-current")).toBe("page");
    view.rerender(<PageLink to="account" go={go} current={false}>There</PageLink>);
    expect(link("There").hasAttribute("aria-current")).toBe(false);
  });

  it("passes its ref to the anchor", () => {
    let node: HTMLAnchorElement | null = null;
    render(<PageLink to="account" go={go} ref={(el) => { node = el; }}>There</PageLink>);
    expect(node).toBe(link("There"));
  });

  it("takes a plain left click", () => {
    render(<PageLink to="account" go={go}>There</PageLink>);
    fireEvent.click(link("There"), { button: 0 });
    expect(prevented).toBe(true);
    expect(go.mock.calls).toEqual([["account"]]);
  });

  it.each([
    { metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }, { button: 2 },
  ])("leaves %j to the browser", (options) => {
    render(<PageLink to="account" go={go}>There</PageLink>);
    fireEvent.click(link("There"), options);
    expect(prevented).toBe(false);
    expect(go).not.toHaveBeenCalled();
  });

  it("does nothing for a click already prevented", () => {
    render(
      <div onClickCapture={(e) => e.preventDefault()}>
        <PageLink to="account" go={go}>There</PageLink>
      </div>,
    );
    fireEvent.click(link("There"));
    expect(go).not.toHaveBeenCalled();
  });
});

describe("PageNav", () => {
  it("lists the three pages and marks the shown one", () => {
    render(<PageNav page="analysis" go={go} />);
    const nav = screen.getByRole("navigation", { name: "Pages" });
    const items = [...nav.querySelectorAll("ul > li > a")];
    expect(items.map((a) => [a.textContent, a.getAttribute("href"), a.getAttribute("aria-current")])).toEqual([
      ["Home", "/", null],
      ["Analysis", "/analysis", "page"],
      ["Account", "/account", null],
    ]);
    fireEvent.click(link("Account"));
    expect(go.mock.calls).toEqual([["account"]]);
  });

  it.each([false, true])("takes no focus on the first render (StrictMode %s)", (strict) => {
    const nav = <PageNav page="account" go={go} />;
    render(strict ? <StrictMode>{nav}</StrictMode> : nav);
    expect(link("Account").getAttribute("aria-current")).toBe("page");
    expect(document.activeElement).toBe(document.body);
  });

  it("focuses the new page's link on each change, without scrolling", () => {
    const show = (page: "home" | "analysis" | "account") => <StrictMode><PageNav page={page} go={go} /></StrictMode>;
    const view = render(show("home"));
    const focus = vi.spyOn(link("Account"), "focus");
    view.rerender(show("account"));
    expect(document.activeElement).toBe(link("Account"));
    expect(focus).toHaveBeenLastCalledWith({ preventScroll: true });
    view.rerender(show("home"));
    expect(document.activeElement).toBe(link("Home"));
    view.rerender(show("analysis"));
    expect(document.activeElement).toBe(link("Analysis"));
  });

  it("does not take focus back when rendered again with the same page", () => {
    const view = render(<><PageNav page="home" go={go} /><input aria-label="other" /></>);
    view.rerender(<><PageNav page="account" go={go} /><input aria-label="other" /></>);
    screen.getByRole("textbox").focus();
    view.rerender(<><PageNav page="account" go={() => {}} /><input aria-label="other" /></>);
    expect(document.activeElement).toBe(screen.getByRole("textbox"));
  });
});
