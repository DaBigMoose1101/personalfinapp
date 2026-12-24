// @vitest-environment jsdom
// AC9: the debt payoff section.
import type { Debt, DebtPayoff, PayoffPlan } from "@finapp/shared/debt-payoff";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TOOL_PHRASES } from "./ChatSection.tsx";
import { DebtPayoffSection } from "./DebtPayoffSection.tsx";

afterEach(cleanup);

const HOSTILE = "<img src=x>";
const BAD_AMOUNT = "Enter an amount from $0.00 to $10,000,000.00.";
const BAD_RATE = "Enter a rate from 0 to 100, such as 22.99.";

const debt = (accountId: string, name: string, fields: Partial<Debt> = {}): Debt => ({
  accountId, name, owedCents: 100000, aprPercent: 22.99, minimumCents: 15000, lenderApr: true, lenderMinimum: true, ...fields,
});
const AUTO = debt("auto", "Auto Loan", { owedCents: 50000, aprPercent: null, minimumCents: null, lenderApr: false, lenderMinimum: false });
const plan = (fields: Partial<PayoffPlan> = {}): PayoffPlan => ({
  months: 6, payoffMonth: "2027-06", interestCents: 3112, paidCents: 153112, firstPaidMonths: 5,
  debts: [
    { accountId: "card", name: "Card", months: 6, payoffMonth: "2027-06", interestCents: 3112 },
    { accountId: "loan", name: "Loan", months: 1, payoffMonth: "2027-01", interestCents: 0 },
  ],
  ...fields,
});
const smallest = plan({ interestCents: 3727, paidCents: 153727, firstPaidMonths: 1 });
const payoff = (fields: Partial<DebtPayoff> = {}): DebtPayoff => ({
  asOf: "2026-12-22", extraCents: 0, monthlyCents: 46000,
  debts: [debt("card", "Card"), debt("loan", "Loan", { aprPercent: 0 })],
  highestRate: plan(), smallestBalance: smallest,
  assumptions: ["First thing.", "Second thing."],
  ...fields,
});
function show(fields: Partial<DebtPayoff> = {}, saving = false) {
  const onChange = vi.fn();
  const view = render(<DebtPayoffSection payoff={payoff(fields)} saving={saving} onChange={onChange} />);
  const again = (next: Partial<DebtPayoff> = {}, nextSaving = false) =>
    view.rerender(<DebtPayoffSection payoff={payoff(next)} saving={nextSaving} onChange={onChange} />);
  return { ...view, onChange, again };
}
const cells = (name: string) =>
  within(screen.getByRole("table", { name })).getAllByRole("row").map((r) => [...r.children].map((c) => c.textContent));
const COMPARE = "Highest rate first or smallest balance first";
const input = (label: string) => screen.getByLabelText(label) as HTMLInputElement;
const type = (label: string, value: string) => fireEvent.change(input(label), { target: { value } });
const button = (name: string) => screen.getByRole("button", { name });
const EXTRA = "Extra payment each month";
const RATE = "Yearly rate (%) for Auto Loan";
const MIN = "Minimum payment for Auto Loan";

function expectError(label: string, message: string) {
  const field = input(label);
  expect(field.getAttribute("aria-invalid")).toBe("true");
  const error = document.getElementById(field.getAttribute("aria-describedby")!)!;
  expect(error.getAttribute("role")).toBe("alert");
  expect(error.textContent).toBe(message);
}

describe("DebtPayoffSection", () => {
  // Keep first: React reports a missing key only once per component.
  it("renders without React warnings", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    show({ debts: [debt("card", "Card"), AUTO] });
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });

  it("says when there is no debt, and nothing else", () => {
    const { container } = show({ debts: [], highestRate: null, smallestBalance: null, monthlyCents: 0 });
    expect(TOOL_PHRASES.get_debt_payoff).toBe("Compared ways to pay off your debts");
    expect(screen.getByRole("heading", { level: 2, name: "Debt payoff" })).toBeTruthy();
    expect(screen.getByText("You have no card or loan debt.").tagName).toBe("P");
    expect(container.querySelector("table, form, h3, button")).toBeNull();
  });

  it("lists the debts, with unknown terms", () => {
    show({ debts: [debt("card", "Card"), debt("loan", "Loan", { aprPercent: 0, minimumCents: 0 }), AUTO] });
    expect(cells("Your debts")).toEqual([
      ["Name", "Owed", "Rate", "Minimum payment"],
      ["Card", "$1,000.00", "22.99%", "$150.00"],
      ["Loan", "$1,000.00", "0%", "$0.00"],
      ["Auto Loan", "$500.00", "Not known", "Not known"],
    ]);
  });

  it("compares the two orders", () => {
    show();
    expect(screen.getByText("Paying $460.00 a month in total.").tagName).toBe("P");
    expect(cells(COMPARE)).toEqual([
      ["", "Highest rate first", "Smallest balance first"],
      ["Debt-free", "6 months, June 2027", "6 months, June 2027"],
      ["First debt paid off", "5 months", "1 month"],
      ["Total interest", "$31.12", "$37.27"],
      ["Total paid", "$1,531.12", "$1,537.27"],
    ]);
    expect(screen.getByText("Highest rate first saves $6.15 in interest.")).toBeTruthy();
    for (const title of ["Order: highest rate first", "Order: smallest balance first"]) {
      const heading = screen.getByRole("heading", { level: 3, name: title });
      const list = heading.nextElementSibling!;
      expect(list.tagName).toBe("OL");
      expect([...list.children].map((li) => li.textContent)).toEqual(["Card: paid off in 6 months, June 2027", "Loan: paid off in 1 month, January 2027"]);
    }
    const assumes = screen.getByRole("heading", { level: 3, name: "What this comparison assumes" });
    expect([...assumes.nextElementSibling!.children].map((li) => li.textContent)).toEqual(["First thing.", "Second thing."]);
    expect(assumes.closest("details")).toBeNull();
    expect(screen.queryByText(/Not included/)).toBeNull();
  });

  it("leaves out the date without a payoff month, and uses the singular", () => {
    const short = plan({ months: 1, payoffMonth: null, firstPaidMonths: 1, debts: [{ accountId: "card", name: "Card", months: 1, payoffMonth: null, interestCents: 0 }] });
    show({ asOf: null, highestRate: short, smallestBalance: short });
    expect(cells(COMPARE)[1]).toEqual(["Debt-free", "1 month", "1 month"]);
    expect(screen.getAllByText("Card: paid off in 1 month")).toHaveLength(2);
  });

  it.each([
    [3727, 3112, "Smallest balance first saves $6.15 in interest."],
    [3112, 3112, "Both orders cost the same in interest."],
  ])("says which order saves (%i, %i)", (highest, small, sentence) => {
    show({ highestRate: plan({ interestCents: highest }), smallestBalance: plan({ interestCents: small }) });
    expect(screen.getByText(sentence)).toBeTruthy();
  });

  it("shows a plan that doesn't end within 50 years", () => {
    show({ highestRate: null, smallestBalance: null });
    expect(cells(COMPARE).slice(1)).toEqual([
      ["Debt-free", "Not within 50 years", "Not within 50 years"],
      ["First debt paid off", "-", "-"],
      ["Total interest", "-", "-"],
      ["Total paid", "-", "-"],
    ]);
    expect(screen.queryByText(/saves|Both orders|Order:/)).toBeNull();
    expect(screen.getByRole("heading", { name: "What this comparison assumes" })).toBeTruthy();
  });

  it("shows one plan when only the other is missing", () => {
    show({ smallestBalance: null });
    expect(cells(COMPARE)[1]).toEqual(["Debt-free", "6 months, June 2027", "Not within 50 years"]);
    expect(screen.queryByText(/saves|Both orders/)).toBeNull();
    expect(screen.getByRole("heading", { name: "Order: highest rate first" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Order: smallest balance first" })).toBeNull();
  });

  it("names the debts that aren't included", () => {
    show({ debts: [debt("card", "Card"), AUTO, debt("x", "Other", { minimumCents: null, lenderMinimum: false })] });
    expect(screen.getByText("Not included until you enter the missing rate or payment: Auto Loan, Other.")).toBeTruthy();
    expect(screen.getByRole("table", { name: COMPARE })).toBeTruthy();
  });

  it("has no comparison or assumptions when nothing is included", () => {
    show({ debts: [AUTO], highestRate: null, smallestBalance: null, monthlyCents: 0 });
    expect(screen.queryByRole("table", { name: COMPARE })).toBeNull();
    expect(screen.queryByText(/Paying|First thing|What this comparison/)).toBeNull();
    expect(button("Save extra payment")).toBeTruthy();
  });

  it("shows a name from the bank as text", () => {
    const { container } = show({
      debts: [debt("x", HOSTILE, { aprPercent: null, lenderApr: false })],
    });
    expect(container.querySelector("img")).toBeNull();
    expect(cells("Your debts")[1]![0]).toBe(HOSTILE);
    expect(screen.getByText(`Not included until you enter the missing rate or payment: ${HOSTILE}.`)).toBeTruthy();
    expect(button(`Save terms for ${HOSTILE}`)).toBeTruthy();
    cleanup();
    const listed = plan({ debts: [{ accountId: "x", name: HOSTILE, months: 2, payoffMonth: null, interestCents: 0 }] });
    const second = show({ highestRate: listed, smallestBalance: null });
    expect(second.container.querySelector("img")).toBeNull();
    expect(screen.getByText(`${HOSTILE}: paid off in 2 months`)).toBeTruthy();
  });

  it("asks only for the terms the lender didn't supply, filled with the user's", () => {
    show({
      debts: [
        debt("card", "Card"),
        debt("a", "Rate Only", { lenderApr: false, aprPercent: 6.9 }),
        debt("b", "Min Only", { lenderMinimum: false, minimumCents: 123456 }),
        AUTO,
        debt("z", "Zero", { lenderApr: false, lenderMinimum: false, aprPercent: 0, minimumCents: 0 }),
      ],
    });
    expect(screen.queryByRole("button", { name: "Save terms for Card" })).toBeNull();
    expect(input("Yearly rate (%) for Rate Only").value).toBe("6.9");
    expect(screen.queryByLabelText("Minimum payment for Rate Only")).toBeNull();
    expect(input("Minimum payment for Min Only").value).toBe("1,234.56");
    expect(screen.queryByLabelText("Yearly rate (%) for Min Only")).toBeNull();
    expect(input(RATE).value).toBe("");
    expect(input(MIN).value).toBe("");
    expect(input("Yearly rate (%) for Zero").value).toBe("0");
    expect(input("Minimum payment for Zero").value).toBe("0.00");
    expect(button("Save terms for Auto Loan").closest("form")!.className).toBe("plan-form");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("saves terms, trimmed, with null for an empty or absent field", () => {
    const { onChange } = show({ debts: [AUTO, debt("a", "Rate Only", { lenderApr: false, aprPercent: null })] });
    type(RATE, " 6.9% ");
    type(MIN, " $325 ");
    fireEvent.click(button("Save terms for Auto Loan"));
    expect(onChange).toHaveBeenLastCalledWith("/api/debts/terms", { accountId: "auto", apr: "6.9%", minimumPayment: "$325" });
    type(RATE, "0");
    type(MIN, "  ");
    fireEvent.submit(input(RATE).closest("form")!);
    expect(onChange).toHaveBeenLastCalledWith("/api/debts/terms", { accountId: "auto", apr: "0", minimumPayment: null });
    type("Yearly rate (%) for Rate Only", "5");
    fireEvent.click(button("Save terms for Rate Only"));
    expect(onChange).toHaveBeenLastCalledWith("/api/debts/terms", { accountId: "a", apr: "5", minimumPayment: null });
    expect(onChange).toHaveBeenCalledTimes(3);
  });

  it("refuses invalid terms, then accepts corrected ones", () => {
    const { onChange } = show({ debts: [AUTO] });
    type(RATE, "101");
    type(MIN, "-1");
    fireEvent.click(button("Save terms for Auto Loan"));
    expectError(RATE, BAD_RATE);
    expectError(MIN, BAD_AMOUNT);
    type(RATE, "10");
    fireEvent.click(button("Save terms for Auto Loan"));
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(input(RATE).getAttribute("aria-invalid")).not.toBe("true");
    expect(onChange).not.toHaveBeenCalled();
    type(MIN, "0");
    fireEvent.click(button("Save terms for Auto Loan"));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(onChange).toHaveBeenCalledExactlyOnceWith("/api/debts/terms", { accountId: "auto", apr: "10", minimumPayment: "0" });
  });

  it("saves the extra payment, sending 0 when empty", () => {
    const { onChange } = show();
    expect(input(EXTRA).value).toBe("");
    fireEvent.click(button("Save extra payment"));
    expect(onChange).toHaveBeenLastCalledWith("/api/debts/extra", { extraPayment: "0" });
    type(EXTRA, " $200.50 ");
    fireEvent.submit(input(EXTRA).closest("form")!);
    expect(onChange).toHaveBeenLastCalledWith("/api/debts/extra", { extraPayment: "$200.50" });
    expect(input(EXTRA).closest("form")!.className).toBe("plan-form");
  });

  it("fills in the saved extra payment and refuses an invalid one", () => {
    const { onChange } = show({ extraCents: 20000 });
    expect(input(EXTRA).value).toBe("200.00");
    type(EXTRA, "lots");
    fireEvent.click(button("Save extra payment"));
    expectError(EXTRA, BAD_AMOUNT);
    expect(onChange).not.toHaveBeenCalled();
  });

  const SAVED = debt("auto", "Auto Loan", { lenderApr: false, lenderMinimum: false, aprPercent: 6.9, minimumCents: 100000 });
  const terms = (apr: string | null, minimumPayment: string | null) => ["/api/debts/terms", { accountId: "auto", apr, minimumPayment }];

  it("sends the saved values of fields nobody has touched", () => {
    const { onChange } = show({ debts: [SAVED], extraCents: 20000 });
    fireEvent.click(button("Save terms for Auto Loan"));
    expect(onChange.mock.lastCall).toEqual(terms("6.9", "1,000.00"));
    fireEvent.click(button("Save extra payment"));
    expect(onChange.mock.lastCall).toEqual(["/api/debts/extra", { extraPayment: "200.00" }]);
  });

  it.each([
    [RATE, "7", "7", "1,000.00"],
    [MIN, "300", "6.9", "300"],
  ])("keeps the other saved term when only %s is edited", (label, typed, apr, minimum) => {
    const { onChange } = show({ debts: [SAVED] });
    type(label, typed);
    fireEvent.click(button("Save terms for Auto Loan"));
    expect(onChange.mock.lastCall).toEqual(terms(apr, minimum));
  });

  it("removes a saved value only when its field is cleared", () => {
    const { onChange } = show({ debts: [SAVED], extraCents: 20000 });
    type(RATE, "");
    fireEvent.click(button("Save terms for Auto Loan"));
    expect(onChange.mock.lastCall).toEqual(terms(null, "1,000.00"));
    type(MIN, "");
    fireEvent.click(button("Save terms for Auto Loan"));
    expect(onChange.mock.lastCall).toEqual(terms(null, null));
    type(EXTRA, "");
    fireEvent.click(button("Save extra payment"));
    expect(onChange.mock.lastCall).toEqual(["/api/debts/extra", { extraPayment: "0" }]);
  });

  it("does nothing while saving", () => {
    const { onChange } = show({ debts: [AUTO] }, true);
    for (const name of ["Save terms for Auto Loan", "Save extra payment"]) {
      const b = button(name) as HTMLButtonElement;
      expect(b.getAttribute("aria-disabled")).toBe("true");
      expect(b.disabled).toBe(false);
      fireEvent.click(b);
      fireEvent.submit(b.closest("form")!);
    }
    expect(onChange).not.toHaveBeenCalled();
  });

  it("keeps typed text after new props, and lets untouched fields follow them", () => {
    const { again } = show({ debts: [AUTO] });
    type(RATE, "7.5");
    type(EXTRA, "123");
    again({
      extraCents: 500,
      debts: [debt("card", "Card"), { ...AUTO, aprPercent: 3, minimumCents: 4000 }],
    });
    expect(input(RATE).value).toBe("7.5");
    expect(input(EXTRA).value).toBe("123");
    expect(input(MIN).value).toBe("40.00");
  });
});
