// @vitest-environment jsdom
// Spec 022, AC15: receipts in the dashboard.
import type { OverviewReceiptChoice, OverviewReceiptSuggestion, OverviewTransaction } from "@finapp/shared/overview";
import type { Account } from "@finapp/shared/schemas";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReceiptChoiceItem, ReceiptDetails, ReceiptsSection, ReceiptSuggestionItem } from "./ReceiptsSection.tsx";
import { TransactionsSection } from "./TransactionsSection.tsx";

const HOSTILE = "<img src=x>";
const REFUND = "This email mentions a refund. Approve only if you were charged.";
const DUPLICATE = "Another receipt has this amount and a nearby date. It may be the same purchase.";
const suggestion: OverviewReceiptSuggestion = {
  id: "r1", merchant: "Corner Coffee", amountCents: 123450, date: "2026-03-10", subject: "Your receipt",
  receivedAt: "2026-03-10T12:00:00.000Z", mentionsRefund: false, possibleDuplicate: false,
};
const choice: OverviewReceiptChoice = { ...suggestion, id: "r2", candidateIds: ["t2", "gone", "t1"] };
const tx = (id: string, fields: Partial<OverviewTransaction> = {}): OverviewTransaction => ({
  id, accountId: "a1", date: "2026-03-11", amountCents: -123450, description: "DESC", merchant: "Shop", pending: false,
  pendingTransactionId: null, category: null, receipt: null, ...fields,
});
const accounts: Account[] = [{ id: "a1", name: "Checking", institution: "Bank", type: "checking", balanceCents: 0, creditLimitCents: null }];

const onChange = vi.fn();
beforeEach(() => onChange.mockReset());
afterEach(cleanup);

const button = (name: string) => screen.getByRole("button", { name });
const click = (name: string) => fireEvent.click(button(name));
const input = (name: string) => screen.getByLabelText(name) as HTMLInputElement;
const type = (name: string, value: string) => fireEvent.change(input(name), { target: { value } });
const paragraphs = (container: HTMLElement) => [...container.querySelectorAll("p")].map((p) => p.textContent);
const show = (receipt = suggestion, saving = false) =>
  render(<ul><ReceiptSuggestionItem receipt={receipt} saving={saving} onChange={onChange} /></ul>);
const NAME = "Corner Coffee, $1,234.50";

describe("ReceiptDetails", () => {
  it("shows the values and both warnings", () => {
    const { container } = render(<ReceiptDetails receipt={{ ...suggestion, mentionsRefund: true, possibleDuplicate: true }} />);
    expect(paragraphs(container)).toEqual(["Corner Coffee, $1,234.50, Mar 10, 2026", 'From the email "Your receipt"', REFUND, DUPLICATE]);
    cleanup();
    expect(paragraphs(render(<ReceiptDetails receipt={suggestion} />).container)).toHaveLength(2);
  });

  it("shows HTML as text", () => {
    const { container } = render(<ReceiptDetails receipt={{ ...suggestion, merchant: HOSTILE, subject: HOSTILE }} />);
    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).toContain(`From the email "${HOSTILE}"`);
  });
});

describe("ReceiptSuggestionItem", () => {
  it("says it doesn't count, and approves or rejects what is shown", () => {
    const { container } = show();
    expect(paragraphs(container).at(-1)).toBe("It doesn't count until you approve it.");
    click(`Approve receipt ${NAME}`);
    click(`Reject receipt ${NAME}`);
    expect(onChange.mock.calls).toEqual([
      ["/api/receipts/approve", { id: "r1", merchant: "Corner Coffee", amount: "1,234.50", date: "2026-03-10" }],
      ["/api/receipts/reject", { id: "r1" }],
    ]);
  });

  it("edits, with focus moving in and back", () => {
    show();
    click(`Edit receipt ${NAME}`);
    expect(document.activeElement).toBe(input("Merchant"));
    expect([input("Merchant").value, input("Amount").value, input("Date").value]).toEqual(["Corner Coffee", "1,234.50", "2026-03-10"]);
    type("Merchant", " Cafe ");
    type("Amount", " 30 ");
    type("Date", "2026-03-12");
    click("Approve with changes");
    expect(onChange.mock.calls).toEqual([["/api/receipts/approve", { id: "r1", merchant: "Cafe", amount: "30", date: "2026-03-12" }]]);
    click("Cancel");
    expect(document.activeElement).toBe(button(`Edit receipt ${NAME}`));
    click(`Edit receipt ${NAME}`);
    expect(input("Merchant").value).toBe("Corner Coffee");
  });

  it.each(["", "   ", "x".repeat(81), "__proto__", "a  b", "12345678"])("refuses the merchant %j", (merchant) => {
    show();
    click(`Edit receipt ${NAME}`);
    type("Merchant", merchant);
    click("Approve with changes");
    expect(screen.getByRole("alert").textContent).toBe("Enter a name of 1 to 80 characters.");
    expect(input("Merchant").getAttribute("aria-invalid")).toBe("true");
    expect(input("Merchant").getAttribute("aria-describedby")).toBe(screen.getByRole("alert").id);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("shows the amount and date errors together", () => {
    show();
    click(`Edit receipt ${NAME}`);
    type("Amount", "1.234");
    type("Date", "");
    click("Approve with changes");
    expect(screen.getAllByRole("alert").map((a) => a.textContent)).toEqual(
      ["Enter an amount from $0.01 to $10,000,000.00.", "Enter a complete date, such as 2027-06-01."]);
    expect(input("Amount").getAttribute("aria-describedby")).toBe(screen.getAllByRole("alert")[0]!.id);
    expect(input("Date").getAttribute("aria-invalid")).toBe("true");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("gives each receipt's errors their own ids", () => {
    render(<ul>
      <ReceiptSuggestionItem receipt={suggestion} saving={false} onChange={onChange} />
      <ReceiptSuggestionItem receipt={{ ...suggestion, id: "r9", merchant: "Other" }} saving={false} onChange={onChange} />
    </ul>);
    click(`Edit receipt ${NAME}`);
    click("Edit receipt Other, $1,234.50");
    for (const field of screen.getAllByLabelText("Amount")) fireEvent.change(field, { target: { value: "x" } });
    for (const one of screen.getAllByRole("button", { name: "Approve with changes" })) fireEvent.click(one);
    const ids = screen.getAllByRole("alert").map((a) => a.id);
    expect(new Set(ids).size).toBe(2);
  });

  it("does nothing while saving, keeping the buttons focusable", () => {
    show(suggestion, true);
    for (const name of [`Approve receipt ${NAME}`, `Edit receipt ${NAME}`, `Reject receipt ${NAME}`]) {
      expect(button(name).getAttribute("aria-disabled")).toBe("true");
      expect((button(name) as HTMLButtonElement).disabled).toBe(false);
      click(name);
    }
    expect(screen.queryByLabelText("Merchant")).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("ReceiptChoiceItem", () => {
  const transactions = [tx("t1", { merchant: null, date: "2026-03-09", accountId: "nope" }), tx("t2", { merchant: HOSTILE })];
  const showChoice = (saving = false) =>
    render(<ul><ReceiptChoiceItem receipt={choice} transactions={transactions} accounts={accounts} saving={saving} onChange={onChange} /></ul>);

  it("asks which transaction, in candidate order, and sends each answer", () => {
    const { container } = showChoice();
    expect(paragraphs(container)).toContain("Which transaction is this?");
    expect([...container.querySelectorAll("li li span")].map((s) => s.textContent)).toEqual(
      [`Mar 11, 2026, ${HOSTILE}, Checking`, "Mar 9, 2026, DESC, Unknown account"]);
    expect(container.querySelector("img")).toBeNull();
    click(`This one: ${HOSTILE}, Mar 11, 2026, Checking`);
    click(`None of these: ${NAME}`);
    click(`Reject receipt ${NAME}`);
    expect(onChange.mock.calls).toEqual([
      ["/api/receipts/attach", { id: "r2", transactionId: "t2" }],
      ["/api/receipts/unmatch", { id: "r2" }],
      ["/api/receipts/reject", { id: "r2" }],
    ]);
  });

  it("does nothing while saving", () => {
    showChoice(true);
    for (const one of screen.getAllByRole("button")) {
      expect(one.getAttribute("aria-disabled")).toBe("true");
      fireEvent.click(one);
    }
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("ReceiptsSection", () => {
  const section = (choices: OverviewReceiptChoice[], suggestions: OverviewReceiptSuggestion[]) =>
    render(<ReceiptsSection choices={choices} suggestions={suggestions} transactions={[]} accounts={accounts} saving={false} onChange={onChange} />);

  it("is hidden when there is nothing to review", () => {
    expect(section([], []).container.innerHTML).toBe("");
  });

  it("lists choices, then suggestions", () => {
    const { container } = section([choice], [suggestion]);
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Receipts to review");
    expect(container.querySelectorAll("section > ul > li")).toHaveLength(2);
    expect(paragraphs(container).indexOf("Which transaction is this?")).toBeLessThan(paragraphs(container).indexOf("It doesn't count until you approve it."));
  });
});

describe("transactions with receipts", () => {
  const ref = { id: "r1", merchant: HOSTILE, date: "2026-03-10", subject: "<b>Hi</b>" };
  const showList = (saving = false) => render(
    <TransactionsSection
      transactions={[tx("t1", { receipt: ref }), tx("email-expense-r2", { accountId: "email-receipts", merchant: "Cafe", receipt: { ...ref, id: "r2", merchant: "Cafe" } }), tx("t3")]}
      accounts={accounts} categories={[]} saving={saving} onChange={onChange}
    />);

  it("shows the receipt or the email, as text, and sends its action", () => {
    const { container } = showList();
    expect(container.querySelector("img, b")).toBeNull();
    expect(screen.getByText(`Receipt: ${HOSTILE}, Mar 10, 2026, "<b>Hi</b>"`)).toBeTruthy();
    expect(screen.getByText('From the email "<b>Hi</b>"')).toBeTruthy();
    expect(screen.getByText("Email receipt")).toBeTruthy();
    expect(container.querySelectorAll(".receipt-note")).toHaveLength(2);
    expect(button(`Not this receipt: ${HOSTILE}, Mar 10, 2026`).textContent).toBe("Not this receipt");
    click(`Not this receipt: ${HOSTILE}, Mar 10, 2026`);
    click("Remove expense: Cafe, Mar 10, 2026");
    expect(onChange.mock.calls).toEqual([["/api/receipts/unmatch", { id: "r1" }]]);
    click("Confirm removing expense: Cafe, Mar 10, 2026");
    expect(onChange.mock.calls).toEqual([["/api/receipts/unmatch", { id: "r1" }], ["/api/receipts/reject", { id: "r2" }]]);
  });

  it("asks before removing an expense, and Cancel puts focus back", () => {
    showList();
    click("Remove expense: Cafe, Mar 10, 2026");
    expect(screen.getByText("Remove this expense? That email can't be submitted again.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Remove expense: Cafe, Mar 10, 2026" })).toBeNull();
    expect(button("Confirm removing expense: Cafe, Mar 10, 2026").textContent).toBe("Remove");
    const cancel = button("Cancel removing expense: Cafe, Mar 10, 2026");
    expect(cancel.textContent).toBe("Cancel");
    expect(document.activeElement).toBe(cancel);
    fireEvent.click(cancel);
    expect(screen.queryByText("Remove this expense? That email can't be submitted again.")).toBeNull();
    expect(document.activeElement).toBe(button("Remove expense: Cafe, Mar 10, 2026"));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("keeps working when a shown transaction gains or loses its receipt", () => {
    const list = (receipt: OverviewTransaction["receipt"]) =>
      <TransactionsSection transactions={[tx("t1", { receipt })]} accounts={accounts} categories={[]} saving={false} onChange={onChange} />;
    const view = render(list(null));
    view.rerender(list(ref));
    expect(button(`Not this receipt: ${HOSTILE}, Mar 10, 2026`)).toBeTruthy();
    view.rerender(list(null));
    expect(screen.queryByRole("button", { name: /Not this receipt/ })).toBeNull();
  });

  it("does not remove on a confirmation that arrives while saving", () => {
    const transactions = [tx("email-expense-r2", { accountId: "email-receipts", merchant: "Cafe", receipt: { ...ref, id: "r2", merchant: "Cafe" } })];
    const list = (saving: boolean) => <TransactionsSection transactions={transactions} accounts={accounts} categories={[]} saving={saving} onChange={onChange} />;
    const view = render(list(false));
    click("Remove expense: Cafe, Mar 10, 2026");
    view.rerender(list(true));
    const confirm = button("Confirm removing expense: Cafe, Mar 10, 2026");
    expect(confirm.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(confirm);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("does nothing while saving", () => {
    showList(true);
    click("Remove expense: Cafe, Mar 10, 2026");
    expect(button("Remove expense: Cafe, Mar 10, 2026").getAttribute("aria-disabled")).toBe("true");
    expect(onChange).not.toHaveBeenCalled();
  });
});
