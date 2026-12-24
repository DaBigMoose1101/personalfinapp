// @vitest-environment jsdom
// Spec 016, AC10: the Export section.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ExportSection } from "./ExportSection.tsx";
import { loadExport, NOT_RUNNING } from "./load.ts";

const TOKEN = "ab".repeat(32);
const DIR = "/home/<b>x</b>/sample/exports";

const fetchMock = vi.fn<(input: string, init: RequestInit) => Promise<Response>>();
const created = vi.fn<(blob: Blob) => string>();
const revoked = vi.fn<(url: string) => void>();
let clicked: { href: string; download: string; attached: boolean }[];

beforeEach(() => {
  fetchMock.mockReset().mockImplementation(async () => new Response("file text"));
  vi.stubGlobal("fetch", fetchMock);
  created.mockReset().mockReturnValue("blob:one");
  revoked.mockReset();
  URL.createObjectURL = created as unknown as typeof URL.createObjectURL;
  URL.revokeObjectURL = revoked;
  clicked = [];
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    clicked.push({ href: this.getAttribute("href")!, download: this.download, attached: this.isConnected });
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
const select = (name: string) => screen.getByRole("combobox", { name }) as HTMLSelectElement;
const button = () => screen.getByRole("button", { name: "Download" });
function show() {
  const onLocked = vi.fn();
  const view = render(<ExportSection token={TOKEN} exportsDir={DIR} onLocked={onLocked} />);
  return { ...view, onLocked };
}

describe("loadExport", () => {
  it("requests with the token only in the header", async () => {
    const result = await loadExport(TOKEN, "cash-flow", "xlsx");
    expect(result.status).toBe("loaded");
    expect(result.status === "loaded" && (await result.blob.text())).toBe("file text");
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/api/export?dataSet=cash-flow&format=xlsx");
    expect(url).not.toContain(TOKEN);
    expect(init.headers).toEqual({ Authorization: `Bearer ${TOKEN}` });
  });

  it("reports locked, errors and a stopped app without rejecting", async () => {
    fetchMock.mockImplementation(async () => new Response("Unauthorized", { status: 401 }));
    expect(await loadExport(TOKEN, "goals", "csv")).toEqual({ status: "locked" });
    fetchMock.mockImplementation(async () => new Response("Broken.", { status: 500 }));
    expect(await loadExport(TOKEN, "goals", "csv")).toEqual({ status: "error", message: "Broken." });
    fetchMock.mockImplementation(async () => { throw new Error("offline"); });
    expect(await loadExport(TOKEN, "goals", "csv")).toEqual({ status: "error", message: NOT_RUNNING });
  });
});

describe("ExportSection", () => {
  it("has the defaults, every option and the folder text", () => {
    const { container } = show();
    expect(screen.getByRole("heading", { level: 2, name: "Export" })).toBeTruthy();
    expect(select("Data").value).toBe("transactions");
    expect(select("Format").value).toBe("csv");
    expect([...select("Data").options].map((o) => [o.value, o.textContent])).toEqual([
      ["transactions", "Transactions"], ["accounts", "Accounts"], ["debts", "Debts"], ["cash-flow", "Cash flow by month"],
      ["spending", "Spending by category"], ["budgets", "Budgets"], ["goals", "Goals"], ["rules", "Labeling rules"],
    ]);
    expect([...select("Format").options].map((o) => [o.value, o.textContent])).toEqual([["csv", "CSV"], ["xlsx", "Excel"]]);
    expect(container.textContent).toContain(
      `Files your agent exports are saved in ${DIR}. Exporting the same data again replaces the file, so copy it elsewhere before editing it.`,
    );
    expect(container.querySelector("b, [style]")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(button().getAttribute("aria-disabled")).toBeNull();
  });

  it("leaves space between the controls and the folder note", () => {
    const styles = readFileSync(join(import.meta.dirname, "styles.css"), "utf8");
    expect(styles).toMatch(/\.export-form \{[^}]*margin-bottom: 0\.75rem;[^}]*\}/);
  });

  it("downloads each option under its file name, then removes the link and revokes the URL", async () => {
    show();
    const sets = [...select("Data").options].map((o) => o.value);
    for (const format of ["csv", "xlsx"]) {
      for (const set of sets) {
        fireEvent.change(select("Data"), { target: { value: set } });
        fireEvent.change(select("Format"), { target: { value: format } });
        fireEvent.click(button());
        await settle();
        expect(fetchMock.mock.lastCall![0]).toBe(`/api/export?dataSet=${set}&format=${format}`);
        expect(clicked.at(-1)).toEqual({ href: "blob:one", download: `${set}.${format}`, attached: true });
        expect(screen.getByRole("status").textContent).toBe(`Downloaded ${set}.${format}.`);
      }
    }
    expect(clicked).toHaveLength(16);
    expect(revoked.mock.calls).toEqual(Array.from({ length: 16 }, () => ["blob:one"]));
    expect(document.querySelector("a")).toBeNull();
  });

  it("makes one request while running, and says it is preparing", async () => {
    let answer!: (response: Response) => void;
    fetchMock.mockImplementation(() => new Promise((done) => { answer = done; }));
    show();
    act(() => {
      button().click();
      button().click();
    });
    fireEvent.click(button());
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(button().getAttribute("aria-disabled")).toBe("true");
    expect(screen.getByRole("status").textContent).toBe("Preparing the file...");
    fireEvent.change(select("Data"), { target: { value: "goals" } });
    answer(new Response("x"));
    await settle();
    expect(clicked[0]!.download).toBe("transactions.csv");
    expect(button().getAttribute("aria-disabled")).toBeNull();
  });

  it("shows an error and clears it on the next download", async () => {
    fetchMock.mockImplementationOnce(async () => new Response("That is too many rows for Excel. Export it as CSV instead.", { status: 400 }));
    show();
    fireEvent.click(button());
    await settle();
    expect(screen.getByRole("alert").textContent).toBe("That is too many rows for Excel. Export it as CSV instead.");
    expect(screen.queryByRole("status")).toBeNull();
    expect(clicked).toEqual([]);
    fireEvent.click(button());
    expect(screen.queryByRole("alert")).toBeNull();
    await settle();
    expect(screen.getByRole("status").textContent).toBe("Downloaded transactions.csv.");
  });

  it("locks on 401", async () => {
    fetchMock.mockImplementation(async () => new Response("Unauthorized", { status: 401 }));
    const { onLocked } = show();
    fireEvent.click(button());
    await settle();
    expect(onLocked).toHaveBeenCalledTimes(1);
    expect(clicked).toEqual([]);
    expect(screen.queryByRole("status")).toBeNull();
  });
});
