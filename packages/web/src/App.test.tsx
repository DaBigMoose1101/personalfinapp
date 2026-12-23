// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "./App.tsx";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("App", () => {
  it("has one h1 with the app name, in the header", () => {
    render(<App />);
    const headings = screen.getAllByRole("heading", { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0]?.textContent).toBe("Personal Finance");
    expect(headings[0]?.closest("header")).not.toBeNull();
  });

  it("shows the empty state in main", () => {
    render(<App />);
    const heading = screen.getByRole("heading", { level: 2, name: "No accounts yet" });
    const text = screen.getByText("Your accounts, transactions and charts will appear here.");
    const main = screen.getByRole("main");
    expect(main.contains(heading)).toBe(true);
    expect(main.contains(text)).toBe(true);
    expect(heading.closest("section.empty-state")).toBe(text.closest("section.empty-state"));
    expect(heading.closest("section.empty-state")).not.toBeNull();
  });

  it("has no controls or inline styles and makes no requests", () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const { container } = render(<App />);
    expect(container.querySelectorAll("a, button, input, select, textarea, script, [style]")).toHaveLength(0);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
