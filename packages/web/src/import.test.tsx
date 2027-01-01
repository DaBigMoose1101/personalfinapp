// @vitest-environment jsdom
// Spec 017, AC10: the Import section.
import type { Overview, OverviewTransaction } from "@finapp/shared/overview";
import type { Account } from "@finapp/shared/schemas";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App.tsx";
import { withIdleChat } from "./chat-stub.ts";
import {
  accountChoice, balanceCents, columnNames, isPdfFile, mappingComplete, previewRows, saveRequest, skippedText, summaryText,
  type AccountDraft,
} from "./import-form.ts";
import { loadPdfLines, NOT_RUNNING } from "./load.ts";

const TOKEN = "ab".repeat(32);
const OLD = "22222222-2222-4222-8222-222222222222";
const imported: Account = { id: "import-account-x", name: "Card", institution: "Credit Union", type: "credit", balanceCents: -100, creditLimitCents: null };
const sample: Account = { id: "chk", name: "Everyday", institution: "B", type: "checking", balanceCents: 1, creditLimitCents: null };
const tx = (id: string, accountId: string, date: string, amountCents: number): OverviewTransaction => ({
  id, accountId, date, amountCents, description: "OLD", merchant: "Old", pending: false, pendingTransactionId: null, receipt: null, category: null,
});

const EMPTY: Overview = {
  dataSet: "sample", receiptSuggestions: [], receiptChoices: [], exportsDir: "/data/sample/exports", revision: 1, charts: [], accounts: [], transactions: [], categories: [],
  cashFlow: [], spending: [], rules: [], ruleProposals: [], budgets: [], goals: [], budgetProposals: [], goalProposals: [],
  forecast: { asOf: null, recurring: [], unavailable: "no-cash-account", forecast: null }, spendingLimit: { asOf: null, limit: null }, weeklyBudget: { month: "2026-12", firstDate: "2026-12-21", lastDate: "2026-12-27", newestDate: null, spentCents: 0, budget: null },
  metrics: [], metricProposals: [], costCuts: { asOf: null, months: [], cuts: [], totalCents: 0, unlabeledCents: 0, assumptions: [] },
  debtPayoff: { asOf: null, extraCents: 0, monthlyCents: 0, debts: [], highestRate: null, smallestBalance: null, assumptions: [] },
};
const WITH_IMPORT: Overview = {
  ...EMPTY, accounts: [sample, imported], transactions: [tx(`import-${OLD}-0`, imported.id, "2026-01-05", -500)],
};

const fetchMock = vi.fn<(input: string, init: RequestInit) => Promise<Response>>();
const json = (value: unknown) => new Response(JSON.stringify(value));
const posts = () => fetchMock.mock.calls.filter(([, init]) => init.method === "POST");
const sent = () => JSON.parse(posts().at(-1)![1].body as string);

beforeEach(() => {
  window.history.replaceState(null, "", "/");
  vi.stubGlobal("scrollTo", vi.fn());
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 2, 15, 12));
  fetchMock.mockReset();
  vi.stubGlobal("fetch", withIdleChat(fetchMock));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const settle = () => act(async () => { for (let i = 0; i < 5; i++) await new Promise((done) => setTimeout(done, 0)); });
type Reply = (url: string, init: RequestInit) => Promise<Response>;
async function open(overview: Overview = EMPTY, reply: Reply = async () => json(overview)) {
  const banks = { status: "idle", setup: null, linkUrl: null, banks: [], error: null };
  fetchMock.mockImplementation(async (url, init) =>
    init.method === "POST" ? reply(url, init) : json(url === "/api/banks" ? banks : overview),
  );
  window.history.replaceState(null, "", "/account");
  const view = render(<App token={TOKEN} />);
  await screen.findByRole("heading", { level: 2, name: "Import" });
  return view;
}
const section = () => screen.getByRole("region", { name: "Import" });
const q = () => within(section());
const select = (name: string) => q().getByRole("combobox", { name }) as HTMLSelectElement;
const box = (label: string) => q().getByLabelText(label) as HTMLInputElement;
const type = (label: string, value: string) => fireEvent.change(box(label), { target: { value } });
const choose = (name: string, value: string) => fireEvent.change(select(name), { target: { value } });
async function pick(content: string, name = "statement.csv") {
  fireEvent.change(box("Statement file"), { target: { files: [new File([content], name)] } });
  await settle();
}
const importButton = () => q().queryByRole("button", { name: /^Import \d/ });
async function submit() {
  fireEvent.click(importButton()!);
  await settle();
}
const table = () => q().getByRole("table", { name: "Statement preview" });
const cells = () => [...table().querySelectorAll("tbody tr")].map((r) => [...r.children].map((c) => c.textContent));
const checked = () => [...table().querySelectorAll<HTMLInputElement>("input[type=checkbox]")].map((c) => c.checked);
const alert = () => q().getByRole("alert").textContent;
function newAccount() {
  type("Name", " Card ");
  type("Bank", "Credit Union");
  type("Balance now", "1,234.56");
}

const CSV = "Date,Description,Amount\n01/05/2026,<img src=x>,-5.00\n01/06/2026,Pay,100.00\nbad,line,1.00\n";

describe("import-form", () => {
  it("chooses the account", () => {
    expect(accountChoice("", [])).toBe("new");
    expect(accountChoice("", [imported])).toBe(imported.id);
    expect(accountChoice("new", [imported])).toBe("new");
    expect(accountChoice("gone", [imported])).toBe(imported.id);
  });

  it("knows a PDF by its first bytes, not its name", async () => {
    expect(await isPdfFile(new File(["%PDF-1.4"], "a.csv"))).toBe(true);
    expect(await isPdfFile(new File(["Date,Amount"], "a.pdf"))).toBe(false);
    expect(await isPdfFile(new File([" %PDF-"], "a.pdf"))).toBe(false);
  });

  it("names columns", () => {
    const records = [{ line: 1, cells: [" Date ", ""] }, { line: 2, cells: ["a", "b", "c".repeat(40)] }];
    expect(columnNames(records, 0)).toEqual(["Date", "Column 2", "Column 3"]);
    expect(columnNames(records, -1)).toEqual(["Column 1: Date", "Column 2", "Column 3"]);
    expect(columnNames([records[1]!], -1)[2]).toBe(`Column 3: ${"c".repeat(30)}`);
  });

  it("knows a complete mapping", () => {
    const m = { headerRow: 0, date: 0, description: -1 };
    expect(mappingComplete({ ...m, amount: { kind: "single", column: 1, positiveIs: "in" } })).toBe(true);
    expect(mappingComplete({ ...m, amount: { kind: "single", column: -1, positiveIs: "in" } })).toBe(false);
    expect(mappingComplete({ ...m, amount: { kind: "split", out: 1, in: -1 } })).toBe(false);
    expect(mappingComplete({ ...m, date: -1, amount: { kind: "split", out: 1, in: 2 } })).toBe(false);
  });

  it("builds preview rows, summaries and skipped text", () => {
    const rows = [{ date: "2026-01-05", description: "a", amountCents: -500 }, { date: "2026-01-06", description: "b", amountCents: 700 }];
    const preview = previewRows(rows, [tx("t", "a", "2026-01-05", -500)], new Map([[1, { flipped: true }]]));
    expect(preview.map((r) => [r.amountCents, r.duplicate, r.ticked])).toEqual([[-500, true, false], [-700, false, true]]);
    expect(rows[1]!.amountCents).toBe(700);
    expect(previewRows(rows, [tx("t", "a", "2026-01-05", -500)], new Map([[0, { ticked: true }]]))[0]!.ticked).toBe(true);
    expect(summaryText(preview)).toBe("1 transaction, $0.00 in, $7.00 out");
    expect(summaryText(previewRows(rows, [], new Map()))).toBe("2 transactions, $7.00 in, $5.00 out");
    expect(skippedText([])).toBe("");
    expect(skippedText([3, 7])).toBe("Skipped lines: 3, 7");
    expect(skippedText(Array.from({ length: 14 }, (_, i) => i + 1))).toBe("Skipped lines: 1, 2, 3, 4, 5, 6, 7, 8, 9, 10 and 4 more");
  });

  it("reads balances, negating money owed", () => {
    expect(balanceCents("1,000.00", "checking")).toBe(100000);
    expect(balanceCents("-5", "savings")).toBe(-500);
    expect(balanceCents("$20", "credit")).toBe(-2000);
    expect(balanceCents("-20", "loan")).toBe(2000);
    expect(Object.is(balanceCents("0", "credit"), 0)).toBe(true);
    expect(balanceCents("abc", "checking")).toBeNull();
    expect(balanceCents("", "checking")).toBeNull();
  });

  it("builds the request or says why not", () => {
    const rows = previewRows([{ date: "2026-01-05", description: "a", amountCents: -500 }], [], new Map());
    const draft: AccountDraft = { choice: "new", name: " Card ", bank: "CU", type: "credit", balance: "10" };
    const error = (d: Partial<AccountDraft>, account: Account | null = null) => saveRequest("id", { ...draft, ...d }, account, rows);
    expect(saveRequest("id", draft, null, rows)).toEqual({
      body: { importId: "id", account: { kind: "new", name: "Card", institution: "CU", type: "credit", balanceCents: -1000 }, rows: [{ date: "2026-01-05", description: "a", amountCents: -500 }] },
    });
    expect(saveRequest("id", draft, null, [])).toEqual({ error: "Tick at least one transaction." });
    expect(error({ name: "  " })).toEqual({ error: "Enter a name and bank for the new account." });
    expect(error({ bank: "" })).toEqual({ error: "Enter a name and bank for the new account." });
    const long = { error: "Use a name and bank of up to 60 characters, without long numbers." };
    expect(error({ name: "x".repeat(61) })).toEqual(long);
    expect(error({ bank: "Bank 123456789" })).toEqual(long);
    expect(error({ balance: " " })).toEqual({ error: "Enter the amount owed now." });
    expect(error({ balance: "", type: "checking" })).toEqual({ error: "Enter the balance now." });
    for (const balance of ["12,34", "abc", "1.234", "12x"]) {
      expect(error({ balance }, imported)).toEqual({ error: "Enter the balance as an amount, like 1234.56." });
    }
    expect(error({ balance: "ten" })).toEqual({ error: "Enter the balance as an amount, like 1234.56." });
    expect(error({ balance: "" }, imported)).toMatchObject({ body: { account: { kind: "existing", id: imported.id, balanceCents: null } } });
    expect(error({ balance: "3", type: "checking" }, imported)).toMatchObject({ body: { account: { balanceCents: -300 } } });
  });
});

describe("loadPdfLines", () => {
  it("posts the file and never rejects", async () => {
    const file = new File(["%PDF-"], "a.pdf");
    fetchMock.mockImplementation(async () => json({ lines: ["a"] }));
    expect(await loadPdfLines(TOKEN, file)).toEqual({ status: "loaded", lines: ["a"] });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/api/import/pdf");
    expect(init.method).toBe("POST");
    expect(init.body).toBe(file);
    expect(init.headers).toEqual({ Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/pdf" });
    fetchMock.mockImplementation(async () => new Response("Unauthorized", { status: 401 }));
    expect(await loadPdfLines(TOKEN, file)).toEqual({ status: "locked" });
    fetchMock.mockImplementation(async () => new Response("Nope.", { status: 400 }));
    expect(await loadPdfLines(TOKEN, file)).toEqual({ status: "error", message: "Nope." });
    fetchMock.mockImplementation(async () => { throw new Error("offline"); });
    expect(await loadPdfLines(TOKEN, file)).toEqual({ status: "error", message: NOT_RUNNING });
  });
});

describe("the empty dashboard", () => {
  it("shows the form, and imports a CSV into a new account", async () => {
    let saved: Overview | null = null;
    const { container } = await open(EMPTY, async (_url, init) => {
      const body = JSON.parse(init.body as string);
      saved = { ...EMPTY, revision: 2, accounts: [imported], transactions: [tx(`import-${body.importId}-0`, imported.id, "2026-01-05", -500)] };
      return json(saved);
    });
    expect(screen.getByRole("heading", { name: "No accounts yet", hidden: true })).toBeTruthy();
    expect([...select("Account").options].map((o) => [o.value, o.textContent])).toEqual([["new", "New account"]]);
    expect([...select("Type").options].map((o) => o.textContent)).toEqual(["Checking", "Savings", "Credit card", "Loan"]);
    expect(box("Statement file").accept).toBe(".csv,.pdf");
    expect(q().getByText("Transfers and card payments count as money in or out until labeled.")).toBeTruthy();
    await pick(CSV);
    expect(select("Date column").value).toBe("0");
    expect(select("Description column").value).toBe("1");
    expect(select("Amount column").value).toBe("2");
    expect(select("Positive amounts are").value).toBe("in");
    expect(q().getByText("2 transactions, $100.00 in, $5.00 out")).toBeTruthy();
    expect(q().getByText("Skipped lines: 4")).toBeTruthy();
    expect(cells()[0]!.slice(1, 4)).toEqual(["Jan 5, 2026", "<img src=x>", "$5.00"]);
    expect(container.querySelector("img, [style]")).toBeNull();
    newAccount();
    expect(posts()).toHaveLength(0);
    await submit();
    expect(posts()).toHaveLength(1);
    expect(posts()[0]![0]).toBe("/api/import/save");
    expect(sent()).toEqual({
      importId: expect.stringMatching(/^[0-9a-f-]{36}$/),
      account: { kind: "new", name: "Card", institution: "Credit Union", type: "checking", balanceCents: 123456 },
      rows: [{ date: "2026-01-05", description: "<img src=x>", amountCents: -500 }, { date: "2026-01-06", description: "Pay", amountCents: 10000 }],
    });
    expect(q().getByText("Imported 2 transactions.").getAttribute("role")).toBe("status");
    expect(q().queryByRole("table")).toBeNull();
    expect(box("Statement file").value).toBe("");
    expect(select("Account").value).toBe(imported.id);
    expect(q().getByRole("heading", { level: 3, name: "Past imports" })).toBeTruthy();
  });

  it("keeps the form and its importId when saving fails", async () => {
    await open(EMPTY, async () => new Response("Broken.", { status: 500 }));
    await pick(CSV);
    newAccount();
    await submit();
    await submit();
    expect(posts()).toHaveLength(2);
    expect(JSON.parse(posts()[0]![1].body as string).importId).toBe(sent().importId);
    expect(table()).toBeTruthy();
    expect(q().queryByText(/^Imported/)).toBeNull();
  });
});

describe("reading choices", () => {
  it("changes columns and the sign, and flips and unticks rows", async () => {
    await open();
    await pick("Date,Description,Amount,Other\n01/05/2026,A,-5.00,7.00\n01/06/2026,B,-6.00,8.00\n");
    newAccount();
    choose("Amount column", "3");
    expect(q().getByText("2 transactions, $15.00 in, $0.00 out")).toBeTruthy();
    choose("Positive amounts are", "out");
    expect(q().getByText("2 transactions, $0.00 in, $15.00 out")).toBeTruthy();
    choose("Direction of row 1", "in");
    fireEvent.click(box("Import row 2"));
    expect(q().getByText("1 transaction, $7.00 in, $0.00 out")).toBeTruthy();
    await submit();
    expect(sent().rows).toEqual([{ date: "2026-01-05", description: "A", amountCents: 700 }]);
  });

  it("resets row edits when the reading changes", async () => {
    await open();
    await pick(CSV);
    fireEvent.click(box("Import row 1"));
    choose("Positive amounts are", "out");
    expect(checked()).toEqual([true, true]);
  });

  it("follows the account type for a card until the sign is chosen", async () => {
    await open();
    await pick("Date,Description,Amount\n01/05/2026,A,5.00\n01/06/2026,B,6.00\n");
    expect(select("Positive amounts are").value).toBe("in");
    choose("Type", "credit");
    expect(select("Positive amounts are").value).toBe("out");
    expect(box("Amount owed now")).toBeTruthy();
    choose("Positive amounts are", "in");
    choose("Type", "loan");
    expect(select("Positive amounts are").value).toBe("in");
  });

  it("asks for columns that can't be guessed, including split ones", async () => {
    await open();
    await pick("when,what,paid,got\nJan,Shop,5.00,\n2026-01-06,Pay,,9.00\n");
    newAccount();
    await pick("aaa,bbb,ccc\nddd,eee,fff\n");
    expect(alert()).toBe("Choose the date and amount columns.");
    expect(importButton()).toBeNull();
    await pick("when,what,paid,got\n2026-01-05,Shop,x5,\n2026-01-06,Pay,,y9\n");
    choose("Date column", "0");
    choose("Amounts are in", "split");
    choose("Money out column", "2");
    choose("Money in column", "3");
    expect(alert()).toBe("No transactions were found in that file.");
    expect(posts()).toHaveLength(0);
  });

  it("refuses too many rows and too big a file", async () => {
    await open();
    await pick(`Date,Description,Amount\n${"01/05/2026,a,1.00\n".repeat(5001)}`);
    expect(alert()).toBe("That file has more than 5,000 transactions. Split it into smaller files.");
    expect(importButton()).toBeNull();
    await pick("x".repeat(10 * 1024 * 1024 + 1));
    expect(alert()).toBe("That file is over 10 MB.");
    expect(posts()).toHaveLength(0);
  }, 30_000);

  it("shows 100 rows at a time", async () => {
    await open();
    await pick(`Date,Description,Amount\n${"01/05/2026,a,1.00\n".repeat(150)}`);
    expect(cells()).toHaveLength(100);
    expect(q().getByText("150 transactions, $150.00 in, $0.00 out")).toBeTruthy();
    fireEvent.click(q().getByRole("button", { name: "Show more" }));
    expect(cells()).toHaveLength(150);
    expect(q().queryByRole("button", { name: "Show more" })).toBeNull();
  });
});

describe("existing accounts and past imports", () => {
  it("marks duplicates unticked and keeps the balance when blank", async () => {
    await open(WITH_IMPORT);
    expect([...select("Account").options].map((o) => o.textContent)).toEqual(["Card (Credit Union)", "New account"]);
    expect(q().queryByRole("textbox", { name: "Name" })).toBeNull();
    await pick("Date,Description,Amount\n01/05/2026,Again,-5.00\n01/06/2026,New,-6.00\n");
    expect(checked()).toEqual([false, true]);
    expect(cells()[0]![2]).toBe("AgainAlready imported?");
    choose("Account", "new");
    expect(checked()).toEqual([true, true]);
    choose("Account", imported.id);
    choose("Positive amounts are", "in");
    await submit();
    expect(sent().account).toEqual({ kind: "existing", id: imported.id, balanceCents: null });
    expect(sent().rows).toEqual([{ date: "2026-01-06", description: "New", amountCents: -600 }]);
  });

  it("lists and removes an import", async () => {
    await open(WITH_IMPORT, async () => json(EMPTY));
    expect(q().getByText("Removing an import also removes the labels of its transactions.")).toBeTruthy();
    expect(q().getByRole("listitem").textContent).toContain("Card (Credit Union), Jan 5, 2026 to Jan 5, 2026, 1 transaction");
    expect(q().getByRole("list").className).toBe("rules");
    const range = "import into Card, Jan 5, 2026 to Jan 5, 2026";
    const button = (name: string) => q().getByRole("button", { name });
    fireEvent.click(button(`Remove ${range}`));
    await settle();
    expect(posts()).toHaveLength(0);
    expect(q().getByText("Remove 1 transaction and its labels?")).toBeTruthy();
    expect(document.activeElement).toBe(button(`Cancel removing ${range}`));
    fireEvent.click(button(`Cancel removing ${range}`));
    expect(q().queryByText("Remove 1 transaction and its labels?")).toBeNull();
    expect(document.activeElement).toBe(button(`Remove ${range}`));
    expect(button(`Remove ${range}`).textContent).toBe("Remove");
    fireEvent.click(button(`Remove ${range}`));
    fireEvent.click(button(`Confirm removing ${range}`));
    await settle();
    expect(posts()).toHaveLength(1);
    expect(posts()[0]![0]).toBe("/api/import/remove");
    expect(sent()).toEqual({ importId: OLD });
    expect(q().queryByRole("listitem")).toBeNull();
  });
});

describe("review round 1", () => {
  it("does not tick an unticked duplicate when its direction changes", async () => {
    await open(WITH_IMPORT);
    await pick("Date,Description,Amount\n01/05/2026,Again,-5.00\n");
    choose("Positive amounts are", "in");
    expect(checked()).toEqual([false]);
    choose("Direction of row 1", "in");
    choose("Direction of row 1", "out");
    expect(checked()).toEqual([false]);
  });

  it("keeps the same file input when a file is chosen", async () => {
    await open();
    const input = box("Statement file");
    await pick(CSV);
    expect(box("Statement file")).toBe(input);
  });

  it("drops a PDF still being read when the input is emptied", async () => {
    let finish: (reply: Response) => void = () => {};
    await open(EMPTY, () => new Promise<Response>((done) => (finish = done)));
    await pick("%PDF-1.4", "s.pdf");
    expect(q().getByText("Reading the file...")).toBeTruthy();
    fireEvent.change(box("Statement file"), { target: { files: [] } });
    expect(q().queryByText("Reading the file...")).toBeNull();
    finish(json({ lines: ["01/05 Pay 100.00"] }));
    await settle();
    expect(q().queryByRole("table")).toBeNull();
    expect(q().queryByText("Reading the file...")).toBeNull();
  });

  it("refuses a PDF over 10 MB without sending it", async () => {
    await open();
    await pick(`%PDF-${"x".repeat(10 * 1024 * 1024)}`, "s.pdf");
    expect(alert()).toBe("That file is over 10 MB. Download a shorter date range, or use CSV.");
    expect(posts()).toHaveLength(0);
  }, 30_000);

  it("spaces labels and follows the table and form conventions", async () => {
    const labels = () => [...section().querySelectorAll("label")].filter((l) => l.querySelector("select, input:not([type=checkbox])"));
    const spaced = () => labels().forEach((l) => expect(l.firstChild!.textContent + (l.childNodes[1]!.nodeType === 3 ? l.childNodes[1]!.textContent! : "")).toMatch(/\s$/));
    await open(EMPTY, async () => json({ lines: ["01/05 Pay 100.00"] }));
    await pick(`Date,Description,Amount\n${"01/05/2026,a,1.00\n".repeat(101)}`);
    expect(labels().length).toBeGreaterThanOrEqual(10);
    spaced();
    choose("Amounts are in", "split");
    spaced();
    choose("Amounts are in", "single");
    choose("Date column", "0");
    choose("Amount column", "2");
    expect(within(table()).getByRole("columnheader", { name: "Amount" }).className).toBe("amount");
    const row = table().querySelector("tbody tr")!;
    expect([row.children[1]!.className, row.children[2]!.className]).toEqual(["date", "name-cell"]);
    const more = q().getByRole("button", { name: "Show more" });
    expect(more.closest(".table-scroll")).toBeNull();
    const submitRow = importButton()!.parentElement!;
    expect(submitRow.className).toBe("import-form import-submit");
    expect(submitRow.contains(more)).toBe(false);
    await pick("%PDF-1.4", "s.pdf");
    expect(box("Statement end date").closest(".import-form")).not.toBeNull();
    spaced();
  });
});

describe("PDF", () => {
  const LINES = ["Period 01/01/2026 - 01/31/2026", "Deposits", "01/05 Pay 100.00", "Withdrawals", "01/07 Shop 5.00", "01/09 broken"];

  it("reads lines from the server, with an end date to change", async () => {
    await open(EMPTY, async (url) => (url === "/api/import/pdf" ? json({ lines: LINES }) : json(EMPTY)));
    await pick("%PDF-1.4", "s.pdf");
    expect(box("Statement end date").value).toBe("2026-01-31");
    expect(q().queryByRole("combobox", { name: "Date column" })).toBeNull();
    expect(q().getByText("2 transactions, $100.00 in, $5.00 out")).toBeTruthy();
    expect(q().getByText("Skipped lines: 6")).toBeTruthy();
    type("Statement end date", "2025-01-31");
    expect(cells()[0]![1]).toBe("Jan 5, 2025");
    newAccount();
    await submit();
    expect(sent().rows).toEqual([
      { date: "2025-01-05", description: "Pay", amountCents: 10000 },
      { date: "2025-01-07", description: "Shop", amountCents: -500 },
    ]);
  });

  it("uses today without a date in the file", async () => {
    await open(EMPTY, async () => json({ lines: ["01/05 Pay 100.00"] }));
    await pick("%PDF-1.4", "s.pdf");
    expect(box("Statement end date").value).toBe("2026-03-15");
  });

  it("shows the server's message, and locks on 401", async () => {
    let status = 400;
    await open(EMPTY, async () => new Response("That PDF has more than 100 pages.", { status }));
    await pick("%PDF-1.4", "s.pdf");
    expect(alert()).toBe("That PDF has more than 100 pages.");
    status = 401;
    await pick("%PDF-1.4", "s.pdf");
    expect(screen.getByRole("heading", { name: "Open the link from your terminal" })).toBeTruthy();
  });
});

describe("the note on top", () => {
  const imports = "Showing sample data. The accounts and transactions are made up, except those you imported. Running npm run sample-data deletes your imports.";
  it("mentions imports in sample and sandbox", async () => {
    await open(WITH_IMPORT);
    expect(screen.getByText(imports)).toBeTruthy();
    cleanup();
    await open({ ...WITH_IMPORT, dataSet: "sandbox" });
    expect(screen.getByText("Showing Plaid sandbox data. These banks and transactions are made up, except those you imported.")).toBeTruthy();
    cleanup();
    await open({ ...EMPTY, accounts: [sample] });
    expect(screen.getByText("Showing sample data. These accounts and transactions are made up.")).toBeTruthy();
  });
});
