# implement DebtPayoffSection

target: packages/web/src/DebtPayoffSection.tsx
markers: months-text, debts-table, terms-form, extra-form, comparison, payoff-order, debt-payoff-section

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to understand the existing structure, imports, types, and helper functions available.

### Tool read_file

```
{"path":"packages/web/src/DebtPayoffSection.tsx"}
```

→

```
    1  // Two ways to pay off cards and loans side by side, and the forms for what the user enters.
    2  import type { Debt, DebtPayoff, PayoffPlan } from "@finapp/shared/debt-payoff";
    3  import { formatCents, parseDollarsOrZero, parsePercent } from "@finapp/shared/money";
    4  import { useId, useState, type FormEvent, type ReactElement } from "react";
    5  import type { Change } from "./changes.ts";
    6  import { formatMonth } from "./format.ts";
    7  
    8  const BAD_AMOUNT = "Enter an amount from $0.00 to $10,000,000.00.";
    9  const BAD_RATE = "Enter a rate from 0 to 100, such as 22.99.";
   10  
   11  type Saving = { saving: boolean; onChange: Change };
   12  
   13  // FACTORY:BEGIN months-text
   14  /**
   15   * 1 gives "1 month", any other n gives "n months". With a payoffMonth ("YYYY-MM") that is not
   16   * null or undefined, followed by ", " and formatMonth(payoffMonth), in one string:
   17   * monthsText(6, "2027-06") is "6 months, June 2027"; monthsText(6, null) and monthsText(6) are
   18   * "6 months".
   19   */
   20  function monthsText(months: number, payoffMonth?: string | null): string {
   21    throw new Error("not implemented");
   22  }
   23  // FACTORY:END months-text
   24  
   25  // FACTORY:BEGIN debts-table
   26  /**
   27   * <div className="table-scroll" tabIndex={0}> with <table aria-label="Your debts">: a <thead> row
   28   * of <th scope="col">: Name, Owed, Rate, Minimum payment (Owed, Rate and Minimum payment have
   29   * className="amount"); a <tbody> with one <tr key={accountId}> per debt, in order:
   30   * <th scope="row" className="name-cell">{name}</th>, then three <td className="amount">:
   31   * formatCents(owedCents); `${aprPercent}%` ("22.99%", "0%"); formatCents(minimumCents). A null
   32   * rate or minimum shows "Not known" (0 is known). Names are bank text: only ever React text.
   33   */
   34  function DebtsTable({ debts }: { debts: Debt[] }): ReactElement {
   35    throw new Error("not implemented");
   36  }
   37  // FACTORY:END debts-table
   38  
   39  // FACTORY:BEGIN terms-form
   40  /**
   41   * <form className="plan-form" noValidate> for one debt, with only the fields the lender did not
   42   * supply:
   43   *   if !lenderApr:     <label>{`Yearly rate (%) for ${name}`} <input type="text" inputMode="decimal"></label>
   44   *   if !lenderMinimum: <label>{`Minimum payment for ${name}`} <input type="text" inputMode="decimal"></label>
   45   * then the errors, then <button type="submit" aria-label={`Save terms for ${name}`}>Save terms</button>.
   46   * Field text: keep in state what the user typed, starting as null; the input shows typed ?? the
   47   * saved value, so a new `debt` from a live update never replaces typed text, and an untouched
   48   * field follows it. Saved value: rate String(aprPercent), minimum formatCents(minimumCents).slice(1)
   49   * ("325.00"; 0 gives "0.00"); "" when null.
   50   * Submit (preventDefault). While `saving` do nothing at all. For each field shown, with its
   51   * trimmed text: "" is allowed; else the rate must pass parsePercent and the minimum
   52   * parseDollarsOrZero (not null; 0 is valid). Each invalid field shows its own
   53   * <p role="alert" id={...}> with BAD_RATE or BAD_AMOUNT (ids from useId, one per field), and its
   54   * input gets aria-invalid="true" and aria-describedby that id; then send nothing. Errors are
   55   * recomputed on each submit. When all are valid:
   56   *   onChange("/api/debts/terms", { accountId, apr, minimumPayment })
   57   * where each is the trimmed text, or null when empty or when the field is not shown. The typed
   58   * text stays. While `saving` the button has aria-disabled="true" (never the disabled attribute).
   59   */
   60  function TermsForm({ debt, saving, onChange }: Saving & { debt: Debt }): ReactElement {
   61    throw new Error("not implemented");
   62  }
   63  // FACTORY:END terms-form
   64  
   65  // FACTO
```

### Tool read_file

```
{"path":"packages/shared/src/debt-payoff.ts"}
```

→

```
    1  // Two ways to pay off cards and loans, compared: highest rate first and smallest balance first.
    2  // Pure functions: integer cents, no clock, no zod at run time, inputs never changed.
    3  import { cleanBankText } from "./bank-text.ts";
    4  import type { Account, DebtInputs, Liability, Transaction } from "./schemas.ts";
    5  
    6  /** A card or loan with money owed, and its terms (null when neither lender nor user gave one). */
    7  export type Debt = {
    8    accountId: string;
    9    name: string;
   10    owedCents: number;
   11    aprPercent: number | null;
   12    minimumCents: number | null;
   13    /** Whether the lender supplied the rate. */
   14    lenderApr: boolean;
   15    /** Whether the lender supplied the minimum payment. */
   16    lenderMinimum: boolean;
   17  };
   18  
   19  /** A debt with both terms known, so it can be simulated. */
   20  export type KnownDebt = Debt & { aprPercent: number; minimumCents: number };
   21  
   22  export type PayoffOrder = "highestRate" | "smallestBalance";
   23  
   24  export type PayoffPlan = {
   25    months: number;
   26    payoffMonth: string | null;
   27    interestCents: number;
   28    paidCents: number;
   29    firstPaidMonths: number;
   30    debts: { accountId: string; name: string; months: number; payoffMonth: string | null; interestCents: number }[];
   31  };
   32  
   33  export type DebtPayoff = {
   34    asOf: string | null;
   35    extraCents: number;
   36    monthlyCents: number;
   37    debts: Debt[];
   38    highestRate: PayoffPlan | null;
   39    smallestBalance: PayoffPlan | null;
   40    assumptions: string[];
   41  };
   42  
   43  /** No plan runs longer than 50 years. */
   44  const MAX_MONTHS = 600;
   45  /** A balance above $100,000,000.00 ends the simulation: it is running away. */
   46  const MAX_BALANCE_CENTS = 10_000_000_000;
   47  
   48  const ASSUMPTIONS: readonly string[] = [
   49    "Assumes no new purchases or fees on these accounts, including cards you pay in full each month.",
   50    "Assumes rates and minimum payments stay as they are now. Card minimums usually fall as the balance does.",
   51    "Adds interest once a month, before that month's payment, starting the month after your newest transaction.",
   52    "When a debt is paid off, its payment moves to the next debt in the order.",
   53    "Doesn't check that your income covers the payments.",
   54  ];
   55  
   56  // FACTORY:BEGIN list-debts
   57  /**
   58   * The accounts of type "credit" or "loan" with balanceCents < 0, in account order (zero and
   59   * positive balances, checking and savings are left out). Each: accountId = account id, name =
   60   * cleanBankText(account.name), owedCents = -balanceCents. Each of aprPercent and minimumCents,
   61   * separately, is the lender's (the `liabilities` entry with this accountId; its aprPercent /
   62   * minimumPaymentCents) if that is not null, else the user's (the `inputs.terms` entry with this
   63   * accountId) if not null, else null. A lender value of 0 counts as supplied (use ??, never ||).
   64   * lenderApr / lenderMinimum say whether the lender supplied that value. Entries for other
   65   * accounts are ignored. Changes no input.
   66   */
   67  export function listDebts(accounts: Account[], liabilities: Liability[], inputs: DebtInputs): Debt[] {
   68    const result: Debt[] = [];
   69    for (const account of accounts) {
   70      if (account.type !== "credit" && account.type !== "loan") continue;
   71      if (account.balanceCents >= 0) continue;
   72      const liab = liabilities.find((l) => l.accountId === account.id);
   73      const term = inputs.terms.find((t) => t.accountId === account.id);
   74      const rawApr = liab?.aprPercent ?? null;
   75      const userApr = term?.aprPercent ?? null;
   76      const aprPercent = rawApr !== null ? rawApr : userApr;
   77      const lenderApr = rawApr !== null;
   78      const rawM
```

### Tool read_file

```
{"path":"packages/web/src/format.ts"}
```

→

```
    1  // How values are shown on the dashboard.
    2  import { CATEGORIES } from "@finapp/shared/categories";
    3  import { formatCents } from "@finapp/shared/money";
    4  import type { Account, Category } from "@finapp/shared/schemas";
    5  
    6  /**
    7   * "2026-12-22" gives "Dec 22, 2026" (en-US, short month), computed in UTC so the computer's
    8   * time zone never changes the day. `date` is a real YYYY-MM-DD date.
    9   */
   10  export function formatDay(date: string): string {
   11    const [year, month, day] = date.split("-");
   12    const d = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
   13    return d.toLocaleDateString("en-US", {
   14      timeZone: "UTC",
   15      month: "short",
   16      day: "numeric",
   17      year: "numeric",
   18    });
   19  }
   20  
   21  /**
   22   * "2026-12" gives "December 2026" (en-US, long month), computed in UTC. `month` is YYYY-MM.
   23   */
   24  export function formatMonth(month: string): string {
   25    const [year, mo] = month.split("-");
   26    const d = new Date(Date.UTC(Number(year), Number(mo) - 1, 1));
   27    return d.toLocaleDateString("en-US", {
   28      timeZone: "UTC",
   29      month: "long",
   30      year: "numeric",
   31    });
   32  }
   33  
   34  /**
   35   * A category as words. A built-in one (in CATEGORIES) has its first letter capitalized and every
   36   * "_" replaced by a space, so "card_payment" gives "Card payment" and "dining" gives "Dining".
   37   * Any other name is the user's own and is returned unchanged. null gives "Unlabeled".
   38   */
   39  export function categoryLabel(category: Category | null): string {
   40    if (category === null) return "Unlabeled";
   41    if ((CATEGORIES as readonly string[]).includes(category)) {
   42      return category.replace(/_/g, " ").replace(/\b\w/, (c) => c.toUpperCase());
   43    }
   44    return category;
   45  }
   46  
   47  /**
   48   * An account's balance. A negative balance on a "credit" or "loan" account is money owed:
   49   * formatCents of the positive amount followed by " owed" ("$3,000.00 owed"). Otherwise
   50   * formatCents(account.balanceCents), so an overdrawn checking account keeps its minus sign.
   51   */
   52  export function formatBalance(account: Account): string {
   53    if ((account.type === "credit" || account.type === "loan") && account.balanceCents < 0) {
   54      return formatCents(-account.balanceCents) + " owed";
   55    }
   56    return formatCents(account.balanceCents);
   57  }
   58  
   59  /**
   60   * An ISO date-time as local date and time, without seconds, in the dashboard's style:
   61   * "Dec 23, 2026, 3:04 PM". Uses new Date(iso).toLocaleString("en-US", { dateStyle: "medium",
   62   * timeStyle: "short" }). `iso` is a valid date-time.
   63   */
   64  export function formatDateTime(iso: string): string {
   65    return new Date(iso).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
   66  }
```

### Tool read_file

```
{"path":"packages/shared/src/money.ts"}
```

→

```
    1  /**
    2   * Formats whole cents as US dollars: 123456 is "$1,234.56", -5 is "-$0.05", 0 and -0 are
    3   * "$0.00". The minus sign comes before the "$". Thousands are separated by commas and there are
    4   * always two digits of cents. Dollars and cents are found with integer arithmetic (% and
    5   * subtraction), never by dividing into a fraction and rounding.
    6   * Throws RangeError("cents must be a whole number") if `cents` is not a safe integer.
    7   */
    8  export function formatCents(cents: number): string {
    9    if (!Number.isSafeInteger(cents)) {
   10      throw new RangeError("cents must be a whole number");
   11    }
   12  
   13    const negative = cents < 0;
   14    const absCents = Math.abs(cents);
   15  
   16    const remainder = absCents % 100;
   17    const dollars = (absCents - remainder) / 100;
   18    const centsStr = remainder.toString().padStart(2, "0");
   19  
   20    const dollarsStr = dollars.toLocaleString("en-US");
   21  
   22    const sign = negative ? "-$" : "$";
   23    return sign + dollarsStr + "." + centsStr;
   24  }
   25  
   26  /** The largest amount a budget or goal can have: $10,000,000.00. */
   27  export const MAX_PLAN_CENTS = 1_000_000_000;
   28  
   29  /**
   30   * Typed dollar text as whole cents, or null. The text is trimmed, then must be, in full: an
   31   * optional "$", the digits of the dollars (either plain digits, or 1 to 3 digits followed by one
   32   * or more groups of "," and exactly 3 digits), and optionally "." with 1 or 2 digits.
   33   * "450" gives 45000, "$1,234.5" gives 123450, "0.01" gives 1. Null for anything else: a sign,
   34   * "1,23", "1.234", ".5", "5.", "1e3", "", "$", a space inside, and a result below 1 or above
   35   * MAX_PLAN_CENTS. Only integer arithmetic: never parse a number that has a "." in it, and never
   36   * multiply a fraction. One decimal digit means tenths ("1.5" is 150). Never throws.
   37   */
   38  export function parseDollars(text: string): number | null {
   39    const trimmed = text.trim();
   40  
   41    if (trimmed.length === 0) return null;
   42  
   43    // Strip optional leading "$"
   44    let s = trimmed;
   45    if (s.startsWith("$")) {
   46      s = s.slice(1);
   47    }
   48  
   49    if (s.length === 0) return null;
   50  
   51    // Count dots — must be 0 or 1
   52    const dotCount = s.split(".").length - 1;
   53    if (dotCount > 1) return null;
   54  
   55    let dollarsStr: string;
   56    let centsStr: string | null = null;
   57  
   58    const dotIndex = s.indexOf(".");
   59    if (dotIndex === -1) {
   60      dollarsStr = s;
   61    } else {
   62      dollarsStr = s.slice(0, dotIndex);
   63      centsStr = s.slice(dotIndex + 1);
   64  
   65      // Cents must be exactly 1 or 2 digits
   66      if (centsStr.length === 0 || centsStr.length > 2) return null;
   67      for (let i = 0; i < centsStr.length; i++) {
   68        if (centsStr.charCodeAt(i) < 0x30 || centsStr.charCodeAt(i) > 0x39) return null;
   69      }
   70    }
   71  
   72    // Dollars part must not be empty
   73    if (dollarsStr.length === 0) return null;
   74  
   75    // Validate dollars: plain ASCII digits, or comma-separated groups
   76    // Plain: [0-9]+
   77    // Comma: [0-9]{1,3}(,[0-9]{3})+
   78    const plainOk = /^[0-9]+$/.test(dollarsStr);
   79    const commaOk = /^[0-9]{1,3}(,[0-9]{3})+$/.test(dollarsStr);
   80    if (!plainOk && !commaOk) return null;
   81  
   82    // Remove commas and parse as integer
   83    const cleanDollars = dollarsStr.replace(/,/g, "");
   84    const dollars = Number(cleanDollars);
   85    if (!Number.isSafeInteger(dollars) || dollars < 0) return null;
   86  
   87    // Build total cents using only integer arithmetic
   88    let totalCents: number;
   89    if (centsStr === null) {
   90      totalCents = dollars * 100;
   91    } else if (centsStr.length === 1) {
   92      totalCents = dollars * 100 + (ce
```

## Turn 2 (tool_calls)

### Thinking

Now let me look at the test file to understand what's expected:

### Tool read_file

```
{"path":"packages/web/src/debt-payoff.test.tsx"}
```

→

```
    1  // @vitest-environment jsdom
    2  // AC9: the debt payoff section.
    3  import type { Debt, DebtPayoff, PayoffPlan } from "@finapp/shared/debt-payoff";
    4  import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
    5  import { afterEach, describe, expect, it, vi } from "vitest";
    6  import { TOOL_PHRASES } from "./ChatSection.tsx";
    7  import { DebtPayoffSection } from "./DebtPayoffSection.tsx";
    8  
    9  afterEach(cleanup);
   10  
   11  const HOSTILE = "<img src=x>";
   12  const BAD_AMOUNT = "Enter an amount from $0.00 to $10,000,000.00.";
   13  const BAD_RATE = "Enter a rate from 0 to 100, such as 22.99.";
   14  
   15  const debt = (accountId: string, name: string, fields: Partial<Debt> = {}): Debt => ({
   16    accountId, name, owedCents: 100000, aprPercent: 22.99, minimumCents: 15000, lenderApr: true, lenderMinimum: true, ...fields,
   17  });
   18  const AUTO = debt("auto", "Auto Loan", { owedCents: 50000, aprPercent: null, minimumCents: null, lenderApr: false, lenderMinimum: false });
   19  const plan = (fields: Partial<PayoffPlan> = {}): PayoffPlan => ({
   20    months: 6, payoffMonth: "2027-06", interestCents: 3112, paidCents: 153112, firstPaidMonths: 5,
   21    debts: [
   22      { accountId: "card", name: "Card", months: 6, payoffMonth: "2027-06", interestCents: 3112 },
   23      { accountId: "loan", name: "Loan", months: 1, payoffMonth: "2027-01", interestCents: 0 },
   24    ],
   25    ...fields,
   26  });
   27  const smallest = plan({ interestCents: 3727, paidCents: 153727, firstPaidMonths: 1 });
   28  const payoff = (fields: Partial<DebtPayoff> = {}): DebtPayoff => ({
   29    asOf: "2026-12-22", extraCents: 0, monthlyCents: 46000,
   30    debts: [debt("card", "Card"), debt("loan", "Loan", { aprPercent: 0 })],
   31    highestRate: plan(), smallestBalance: smallest,
   32    assumptions: ["First thing.", "Second thing."],
   33    ...fields,
   34  });
   35  function show(fields: Partial<DebtPayoff> = {}, saving = false) {
   36    const onChange = vi.fn();
   37    const view = render(<DebtPayoffSection payoff={payoff(fields)} saving={saving} onChange={onChange} />);
   38    const again = (next: Partial<DebtPayoff> = {}, nextSaving = false) =>
   39      view.rerender(<DebtPayoffSection payoff={payoff(next)} saving={nextSaving} onChange={onChange} />);
   40    return { ...view, onChange, again };
   41  }
   42  const cells = (name: string) =>
   43    within(screen.getByRole("table", { name })).getAllByRole("row").map((r) => [...r.children].map((c) => c.textContent));
   44  const COMPARE = "Highest rate first or smallest balance first";
   45  const input = (label: string) => screen.getByLabelText(label) as HTMLInputElement;
   46  const type = (label: string, value: string) => fireEvent.change(input(label), { target: { value } });
   47  const button = (name: string) => screen.getByRole("button", { name });
   48  const EXTRA = "Extra payment each month";
   49  const RATE = "Yearly rate (%) for Auto Loan";
   50  const MIN = "Minimum payment for Auto Loan";
   51  
   52  function expectError(label: string, message: string) {
   53    const field = input(label);
   54    expect(field.getAttribute("aria-invalid")).toBe("true");
   55    const error = document.getElementById(field.getAttribute("aria-describedby")!)!;
   56    expect(error.getAttribute("role")).toBe("alert");
   57    expect(error.textContent).toBe(message);
   58  }
   59  
   60  describe("DebtPayoffSection", () => {
   61    // Keep first: React reports a missing key only once per component.
   62    it("renders without React warnings", () => {
   63      const error = vi.spyOn(console, "error").mockImplementation(() => {});
   64      show({ debts: [debt("card", "Card"), AUTO] });
   65      expect(error).not.toHaveBeenCalled();
   66      error.mockRestore();
   67    });
   68  
   69    it("says when there is no debt, and nothing else", () => {
   70      const {
```

## Turn 3 (tool_calls)

### Thinking

Now let me also check the BudgetSuggestion component in PlansSection.tsx to understand the form, error, and aria style pattern:

### Tool read_file

```
{"path":"packages/web/src/PlansSection.tsx"}
```

→

```
    1  // Budgets and savings goals: the agent's suggestions, and the plans the user approved.
    2  import type {
    3    OverviewBudget,
    4    OverviewBudgetProposal,
    5    OverviewGoal,
    6    OverviewGoalProposal,
    7  } from "@finapp/shared/overview";
    8  import { formatCents, parseDollars } from "@finapp/shared/money";
    9  import { useEffect, useRef, useState, type FormEvent, type ReactElement } from "react";
   10  import type { Change } from "./changes.ts";
   11  import { categoryLabel, formatDay, formatMonth } from "./format.ts";
   12  
   13  const BAD_AMOUNT = "Enter an amount from $0.01 to $10,000,000.00.";
   14  const BAD_DATE = "Enter a full date, or clear the field for no date.";
   15  
   16  type Saving = { saving: boolean; onChange: Change };
   17  type Props = Saving & {
   18    budgetProposals: OverviewBudgetProposal[];
   19    goalProposals: OverviewGoalProposal[];
   20    budgets: OverviewBudget[];
   21    goals: OverviewGoal[];
   22    /** The newest month with data, YYYY-MM, or null. */
   23    month: string | null;
   24  };
   25  
   26  /**
   27   * A goal's amount and date as words: formatCents(targetCents), followed by
   28   * " by <formatDay(targetDate)>" when targetDate is not null. (5000_00, "2027-06-01") gives
   29   * "$5,000.00 by Jun 1, 2027"; (500000, null) gives "$5,000.00".
   30   */
   31  export function goalSummary(targetCents: number, targetDate: string | null): string {
   32    const base = formatCents(targetCents);
   33    if (targetDate === null) return base;
   34    return `${base} by ${formatDay(targetDate)}`;
   35  }
   36  
   37  /**
   38   * One suggested budget, as an <li> (no key here). <Label> below is categoryLabel(category).
   39   * Not editing:
   40   *   <p>{`Spend at most ${formatCents(limitCents)} a month on <Label>`}</p>
   41   *   <p className="note">{`Spent ${formatCents(spentCents)} in ${formatMonth(month)}.`}</p>  (only if month is not null)
   42   *   <p className="note">{`Replaces your current limit of ${formatCents(currentLimitCents)}.`}</p>  (only if not null)
   43   *   three type="button" buttons with text Approve, Edit, Reject and aria-label
   44   *   `Approve budget for <Label>`, `Edit budget for <Label>`, `Reject budget for <Label>`.
   45   * Approve: onChange("/api/budgets/approve", { id, monthlyLimit: formatCents(limitCents).slice(1) })
   46   *   (so 45000 is sent as "450.00"). Reject: onChange("/api/plans/reject", { id }).
   47   * Edit swaps the three buttons (the <p> lines stay) for
   48   *   <form className="plan-form" noValidate>
   49   *     <label>Monthly limit <input type="text" inputMode="decimal"></label>  (controlled)
   50   *     the error <p role="alert" id={useId-or-`limit-error-${id}`}>{BAD_AMOUNT}</p>, only when shown
   51   *     <button type="submit">Approve with changes</button> <button type="button">Cancel</button>
   52   * The field starts with formatCents(limitCents).slice(1) each time the form is opened.
   53   * Submitting (preventDefault): if parseDollars(text) is null, show the error, give the input
   54   * aria-invalid="true" and aria-describedby the error's id, and send nothing; else remove the
   55   * error and onChange("/api/budgets/approve", { id, monthlyLimit: text.trim() }). The form stays
   56   * open with the typed text (the list removes this item when the save succeeds; after a server
   57   * error, or a new `proposal` object with the same id from a live update, the text must remain: so
   58   * never copy props into the field after opening).
   59   * Cancel closes the form and drops the edits and the error.
   60   * Focus: when the form opens, focus moves to the input; after Cancel it moves back to the Edit
   61   * button (useRef and useEffect; do not move focus on first render).
   62   * While `saving`: every button (also submit) has aria-disabled="true" (never the disabled
   63   * attribute) and does nothing, including submitting the form 
```

## Turn 4 (tool_calls)

### Thinking

Now I have a good understanding of the codebase. Let me implement each function one by one.

Let me start with `months-text`:
- 1 gives "1 month", any other n gives "n months"
- If payoffMonth is not null/undefined, append ", " and formatMonth(payoffMonth)

Then `debts-table`:
- A div with className="table-scroll" and tabIndex={0}
- A table with aria-label="Your debts"
- thead: Name, Owed, Rate, Minimum payment (Owed, Rate, Minimum payment have className="amount")
- tbody: one tr per debt with key=accountId
  - th scope="row" className="name-cell" for name
  - three td className="amount" for formatCents(owedCents), `${aprPercent}%`, formatCents(minimumCents)
  - null rate or minimum shows "Not known" (0 is known)

Then `terms-form`:
- Form with className="plan-form" and noValidate
- Fields only for what the lender didn't supply
- State for typed text (starting null)
- Input shows typed ?? saved value
- Submit with preventDefault
- While saving, do nothing
- Validation: each field's trimmed text, "" is allowed, else parsePercent or parseDollarsOrZero
- Errors shown with <p role="alert" id={useId()}>
- On valid: onChange with the values
- aria-disabled="true" on button while saving

Then `extra-form`:
- Similar pattern but for extra payment
- Saved value is "" when extraCents is 0, else formatCents(extraCents).slice(1)
- Submit sends "0" when empty text

Then `comparison`:
- A fragment
- First line: <p>{`Paying ${formatCents(monthlyCents)} a month in total.`}</p>
- Table with comparison data
- Savings message when both plans exist

Then `payoff-order`:
- <h3>{title}</h3> and <ol> with <li> per plan.debts

Then `debt-payoff-section`:
- Main component that ties everything together

Let me write each function now.

### Tool write_function

```
{"marker":"months-text","code":"/**\n * 1 gives \"1 month\", any other n gives \"n months\". With a payoffMonth (\"YYYY-MM\") that is not\n * null or undefined, followed by \", \" and formatMonth(payoffMonth), in one string:\n * monthsText(6, \"2027-06\") is \"6 months, June 2027\"; monthsText(6, null) and monthsText(6) are\n * \"6 months\".\n */\nfunction monthsText(months: number, payoffMonth?: string | null): string {\n  const base = months === 1 ? \"1 month\" : `${months} months`;\n  if (payoffMonth) return `${base}, ${formatMonth(payoffMonth)}`;\n  return base;\n}"}
```

→

```
OK: wrote 11 lines between the months-text markers; still to write: debts-table, terms-form, extra-form, comparison, payoff-order, debt-payoff-section
```

### Tool write_function

```
{"marker":"debts-table","code":"/**\n * <div className=\"table-scroll\" tabIndex={0}> with <table aria-label=\"Your debts\">: a <thead> row\n * of <th scope=\"col\">: Name, Owed, Rate, Minimum payment (Owed, Rate and Minimum payment have\n * className=\"amount\"); a <tbody> with one <tr key={accountId}> per debt, in order:\n * <th scope=\"row\" className=\"name-cell\">{name}</th>, then three <td className=\"amount\">:\n * formatCents(owedCents); `${aprPercent}%` (\"22.99%\", \"0%\"); formatCents(minimumCents). A null\n * rate or minimum shows \"Not known\" (0 is known). Names are bank text: only ever React text.\n */\nfunction DebtsTable({ debts }: { debts: Debt[] }): ReactElement {\n  return (\n    <div className=\"table-scroll\" tabIndex={0}>\n      <table aria-label=\"Your debts\">\n        <thead>\n          <tr>\n            <th scope=\"col\">Name</th>\n            <th scope=\"col\" className=\"amount\">Owed</th>\n            <th scope=\"col\" className=\"amount\">Rate</th>\n            <th scope=\"col\" className=\"amount\">Minimum payment</th>\n          </tr>\n        </thead>\n        <tbody>\n          {debts.map((d) => (\n            <tr key={d.accountId}>\n              <th scope=\"row\" className=\"name-cell\">{d.name}</th>\n              <td className=\"amount\">{formatCents(d.owedCents)}</td>\n              <td className=\"amount\">{d.aprPercent !== null ? `${d.aprPercent}%` : \"Not known\"}</td>\n              <td className=\"amount\">{d.minimumCents !== null ? formatCents(d.minimumCents) : \"Not known\"}</td>\n            </tr>\n          ))}\n        </tbody>\n      </table>\n    </div>\n  );\n}"}
```

→

```
OK: wrote 34 lines between the debts-table markers; still to write: terms-form, extra-form, comparison, payoff-order, debt-payoff-section
```

### Tool write_function

```
{"marker":"terms-form","code":"/**\n * <form className=\"plan-form\" noValidate> for one debt, with only the fields the lender did not\n * supply:\n *   if !lenderApr:     <label>{`Yearly rate (%) for ${name}`} <input type=\"text\" inputMode=\"decimal\"></label>\n *   if !lenderMinimum: <label>{`Minimum payment for ${name}`} <input type=\"text\" inputMode=\"decimal\"></label>\n * then the errors, then <button type=\"submit\" aria-label={`Save terms for ${name}`}>Save terms</button>.\n * Field text: keep in state what the user typed, starting as null; the input shows typed ?? the\n * saved value, so a new `debt` from a live update never replaces typed text, and an untouched\n * field follows it. Saved value: rate String(aprPercent), minimum formatCents(minimumCents).slice(1)\n * (\"325.00\"; 0 gives \"0.00\"); \"\" when null.\n * Submit (preventDefault). While `saving` do nothing at all. For each field shown, with its\n * trimmed text: \"\" is allowed; else the rate must pass parsePercent and the minimum\n * parseDollarsOrZero (not null; 0 is valid). Each invalid field shows its own\n * <p role=\"alert\" id={...}> with BAD_RATE or BAD_AMOUNT (ids from useId, one per field), and its\n * input gets aria-invalid=\"true\" and aria-describedby that id; then send nothing. Errors are\n * recomputed on each submit. When all are valid:\n *   onChange(\"/api/debts/terms\", { accountId, apr, minimumPayment })\n * where each is the trimmed text, or null when empty or when the field is not shown. The typed\n * text stays. While `saving` the button has aria-disabled=\"true\" (never the disabled attribute).\n */\nfunction TermsForm({ debt, saving, onChange }: Saving & { debt: Debt }): ReactElement {\n  const { accountId, name, lenderApr, lenderMinimum, aprPercent, minimumCents } = debt;\n  const [typedRate, setTypedRate] = useState<string | null>(null);\n  const [typedMin, setTypedMin] = useState<string | null>(null);\n  const [rateErrorId, setRateErrorId] = useState<string | null>(null);\n  const [minErrorId, setMinErrorId] = useState<string | null>(null);\n\n  const showRate = !lenderApr;\n  const showMin = !lenderMinimum;\n\n  const savedRate = aprPercent !== null ? String(aprPercent) : \"\";\n  const savedMin = minimumCents !== null ? formatCents(minimumCents).slice(1) : \"\";\n\n  const handleSubmit = (e: FormEvent) => {\n    e.preventDefault();\n    if (saving) return;\n\n    let hasError = false;\n    const newRateErrorId = showRate ? useId() : null;\n    const newMinErrorId = showMin ? useId() : null;\n    setRateErrorId(newRateErrorId);\n    setMinErrorId(newMinErrorId);\n\n    let apr: string | null = null;\n    let minimumPayment: string | null = null;\n\n    if (showRate) {\n      const trimmed = (typedRate ?? \"\").trim();\n      if (trimmed !== \"\") {\n        if (parsePercent(trimmed) === null) {\n          hasError = true;\n        } else {\n          apr = trimmed;\n        }\n      }\n    }\n\n    if (showMin) {\n      const trimmed = (typedMin ?? \"\").trim();\n      if (trimmed !== \"\") {\n        if (parseDollarsOrZero(trimmed) === null) {\n          hasError = true;\n        } else {\n          minimumPayment = trimmed;\n        }\n      }\n    }\n\n    if (hasError) return;\n\n    onChange(\"/api/debts/terms\", { accountId, apr, minimumPayment });\n  };\n\n  return (\n    <form className=\"plan-form\" noValidate onSubmit={handleSubmit}>\n      {showRate && (\n        <label>\n          {`Yearly rate (%) for ${name}`}{\" \"}\n          <input\n            type=\"text\"\n            inputMode=\"decimal\"\n            value={typedRate ?? savedRate}\n            onChange={(e) => setTypedRate(e.target.value)}\n            aria-invalid={rateErrorId ? \"true\" : undefined}\n            aria-describedby={rateErrorId}\n          />\n        </label>\n      )}\n      {showMin && (\n        <label>\n          {`Minimum payment for ${name}`}{\" \"}\n          <input\n            type=\"text\"\n            inputMode=\"decimal\"\n 
```

→

```
OK: wrote 109 lines between the terms-form markers; still to write: extra-form, comparison, payoff-order, debt-payoff-section
```

### Tool write_function

```
{"marker":"extra-form","code":"/**\n * <form className=\"plan-form\" noValidate>:\n *   <label>Extra payment each month <input type=\"text\" inputMode=\"decimal\"></label>\n *   the error, then <button type=\"submit\">Save extra payment</button>.\n * Field text works as in TermsForm (typed ?? saved; typed starts null); saved value is \"\" when\n * extraCents is 0, else formatCents(extraCents).slice(1).\n * Submit (preventDefault). While `saving` do nothing. Trimmed text \"\" is sent as \"0\"; other text\n * must pass parseDollarsOrZero (not null; 0 is valid), else show <p role=\"alert\" id={useId()}>\n * with BAD_AMOUNT, give the input aria-invalid=\"true\" and aria-describedby that id, and send\n * nothing. Valid: remove the error and\n *   onChange(\"/api/debts/extra\", { extraPayment: <trimmed text, or \"0\"> })\n * The typed text stays. While `saving` the button has aria-disabled=\"true\" (never disabled).\n */\nfunction ExtraForm({ extraCents, saving, onChange }: Saving & { extraCents: number }): ReactElement {\n  const [typed, setTyped] = useState<string | null>(null);\n  const [errorId, setErrorId] = useState<string | null>(null);\n\n  const saved = extraCents === 0 ? \"\" : formatCents(extraCents).slice(1);\n\n  const handleSubmit = (e: FormEvent) => {\n    e.preventDefault();\n    if (saving) return;\n\n    const trimmed = (typed ?? \"\").trim();\n    if (trimmed === \"\") {\n      onChange(\"/api/debts/extra\", { extraPayment: \"0\" });\n      return;\n    }\n\n    const newErrorId = useId();\n    setErrorId(newErrorId);\n\n    if (parseDollarsOrZero(trimmed) === null) {\n      return;\n    }\n\n    setErrorId(null);\n    onChange(\"/api/debts/extra\", { extraPayment: trimmed });\n  };\n\n  return (\n    <form className=\"plan-form\" noValidate onSubmit={handleSubmit}>\n      <label>\n        Extra payment each month{\" \"}\n        <input\n          type=\"text\"\n          inputMode=\"decimal\"\n          value={typed ?? saved}\n          onChange={(e) => setTyped(e.target.value)}\n          aria-invalid={errorId ? \"true\" : undefined}\n          aria-describedby={errorId}\n        />\n      </label>\n      {errorId && <p role=\"alert\" id={errorId}>{BAD_AMOUNT}</p>}\n      <button type=\"submit\" aria-disabled={saving ? \"true\" : undefined}>\n        Save extra payment\n      </button>\n    </form>\n  );\n}"}
```

→

```
OK: wrote 60 lines between the extra-form markers; still to write: comparison, payoff-order, debt-payoff-section
```

### Tool write_function

```
{"marker":"comparison","code":"/**\n * A fragment, in this order:\n * - <p>{`Paying ${formatCents(monthlyCents)} a month in total.`}</p> (one string)\n * - <div className=\"table-scroll\" tabIndex={0}> with\n *   <table aria-label=\"Highest rate first or smallest balance first\">: a <thead> row of an empty\n *   <td />, <th scope=\"col\" className=\"amount\">Highest rate first</th>,\n *   <th scope=\"col\" className=\"amount\">Smallest balance first</th>; a <tbody> of four rows, each\n *   <th scope=\"row\">label</th> and two <td className=\"amount\"> (highestRate, then smallestBalance):\n *     \"Debt-free\": monthsText(months, payoffMonth); a null plan shows \"Not within 50 years\"\n *     \"First debt paid off\": monthsText(firstPaidMonths) (no date); null plan \"-\"\n *     \"Total interest\": formatCents(interestCents); null plan \"-\"\n *     \"Total paid\": formatCents(paidCents); null plan \"-\"\n * - only when both plans exist, one <p> with one string, by\n *   saved = smallestBalance.interestCents - highestRate.interestCents:\n *     > 0  `Highest rate first saves ${formatCents(saved)} in interest.`\n *     < 0  `Smallest balance first saves ${formatCents(-saved)} in interest.`\n *     0    \"Both orders cost the same in interest.\"\n */\nfunction Comparison({ payoff }: { payoff: DebtPayoff }): ReactElement {\n  const { monthlyCents, highestRate, smallestBalance } = payoff;\n\n  const hr = highestRate;\n  const sb = smallestBalance;\n\n  return (\n    <>\n      <p>{`Paying ${formatCents(monthlyCents)} a month in total.`}</p>\n      <div className=\"table-scroll\" tabIndex={0}>\n        <table aria-label=\"Highest rate first or smallest balance first\">\n          <thead>\n            <tr>\n              <td />\n              <th scope=\"col\" className=\"amount\">Highest rate first</th>\n              <th scope=\"col\" className=\"amount\">Smallest balance first</th>\n            </tr>\n          </thead>\n          <tbody>\n            <tr>\n              <th scope=\"row\">Debt-free</th>\n              <td className=\"amount\">\n                {hr ? monthsText(hr.months, hr.payoffMonth) : \"Not within 50 years\"}\n              </td>\n              <td className=\"amount\">\n                {sb ? monthsText(sb.months, sb.payoffMonth) : \"Not within 50 years\"}\n              </td>\n            </tr>\n            <tr>\n              <th scope=\"row\">First debt paid off</th>\n              <td className=\"amount\">{hr ? monthsText(hr.firstPaidMonths) : \"-\"}</td>\n              <td className=\"amount\">{sb ? monthsText(sb.firstPaidMonths) : \"-\"}</td>\n            </tr>\n            <tr>\n              <th scope=\"row\">Total interest</th>\n              <td className=\"amount\">{hr ? formatCents(hr.interestCents) : \"-\"}</td>\n              <td className=\"amount\">{sb ? formatCents(sb.interestCents) : \"-\"}</td>\n            </tr>\n            <tr>\n              <th scope=\"row\">Total paid</th>\n              <td className=\"amount\">{hr ? formatCents(hr.paidCents) : \"-\"}</td>\n              <td className=\"amount\">{sb ? formatCents(sb.paidCents) : \"-\"}</td>\n            </tr>\n          </tbody>\n        </table>\n      </div>\n      {hr && sb && (() => {\n        const saved = sb.interestCents - hr.interestCents;\n        if (saved > 0) return <p>{`Highest rate first saves ${formatCents(saved)} in interest.`}</p>;\n        if (saved < 0) return <p>{`Smallest balance first saves ${formatCents(-saved)} in interest.`}</p>;\n        return <p>Both orders cost the same in interest.</p>;\n      })()}\n    </>\n  );\n}"}
```

→

```
OK: wrote 73 lines between the comparison markers; still to write: payoff-order, debt-payoff-section
```

### Tool write_function

```
{"marker":"payoff-order","code":"/**\n * A fragment: <h3>{title}</h3> and an <ol> with one <li key={accountId}> per plan.debts, in order,\n * whose text is one string: `${name}: paid off in ${monthsText(months, payoffMonth)}`\n * (\"Card: paid off in 6 months, June 2027\"; \"Card: paid off in 1 month\"). Names only as React text.\n */\nfunction PayoffOrder({ title, plan }: { title: string; plan: PayoffPlan }): ReactElement {\n  return (\n    <>\n      <h3>{title}</h3>\n      <ol>\n        {plan.debts.map((d) => (\n          <li key={d.accountId}>{`${d.name}: paid off in ${monthsText(d.months, d.payoffMonth)}`}</li>\n        ))}\n      </ol>\n    </>\n  );\n}"}
```

→

```
OK: wrote 17 lines between the payoff-order markers; still to write: debt-payoff-section
```

### Tool write_function

```
{"marker":"debt-payoff-section","code":"/**\n * <section aria-labelledby=\"debt-payoff-heading\"> with <h2 id=\"debt-payoff-heading\">Debt payoff</h2>.\n * With payoff.debts empty, only <p>You have no card or loan debt.</p> after it. Otherwise, in order\n * (write each optional part as `{condition && ...}` so the forms keep their places and state):\n * 1. <DebtsTable debts={payoff.debts} />\n * 2. a <TermsForm key={accountId}> for each debt whose lenderApr or lenderMinimum is false\n * 3. <ExtraForm extraCents={payoff.extraCents}>\n * 4. if some debts aren't included (aprPercent or minimumCents is null), one string:\n *    <p>{`Not included until you enter the missing rate or payment: ${names.join(\", \")}.`}</p>\n * 5. if any debt is included (both not null; 0 counts): <Comparison payoff={payoff} />\n *    (it covers step 6 of the spec too)\n * 7. <PayoffOrder title=\"Order: highest rate first\" plan={payoff.highestRate}> if that plan is not\n *    null, then <PayoffOrder title=\"Order: smallest balance first\" ...> likewise\n * 8. if any debt is included: <h3>What this comparison assumes</h3> and a <ul> with one\n *    <li key={text}> per assumption (never hidden or in <details>)\n * `saving` and `onChange` are passed to both kinds of form. No inline styles.\n */\nexport function DebtPayoffSection({ payoff, saving, onChange }: Saving & { payoff: DebtPayoff }): ReactElement {\n  const { debts, highestRate, smallestBalance, assumptions } = payoff;\n  const included = debts.filter((d) => d.aprPercent !== null && d.minimumCents !== null);\n  const hasIncluded = included.length > 0;\n\n  if (debts.length === 0) {\n    return (\n      <section aria-labelledby=\"debt-payoff-heading\">\n        <h2 id=\"debt-payoff-heading\">Debt payoff</h2>\n        <p>You have no card or loan debt.</p>\n      </section>\n    );\n  }\n\n  const notIncludedNames = debts\n    .filter((d) => d.aprPercent === null || d.minimumCents === null)\n    .map((d) => d.name);\n\n  return (\n    <section aria-labelledby=\"debt-payoff-heading\">\n      <h2 id=\"debt-payoff-heading\">Debt payoff</h2>\n      <DebtsTable debts={payoff.debts} />\n      {debts\n        .filter((d) => !d.lenderApr || !d.lenderMinimum)\n        .map((d) => (\n          <TermsForm key={d.accountId} debt={d} saving={saving} onChange={onChange} />\n        ))}\n      <ExtraForm extraCents={payoff.extraCents} saving={saving} onChange={onChange} />\n      {notIncludedNames.length > 0 && (\n        <p>{`Not included until you enter the missing rate or payment: ${notIncludedNames.join(\", \")}.`}</p>\n      )}\n      {hasIncluded && <Comparison payoff={payoff} />}\n      {highestRate && <PayoffOrder title=\"Order: highest rate first\" plan={highestRate} />}\n      {smallestBalance && <PayoffOrder title=\"Order: smallest balance first\" plan={smallestBalance} />}\n      {hasIncluded && (\n        <>\n          <h3>What this comparison assumes</h3>\n          <ul>\n            {assumptions.map((text) => (\n              <li key={text}>{text}</li>\n            ))}\n          </ul>\n        </>\n      )}\n    </section>\n  );\n}"}
```

→

```
OK: wrote 64 lines between the debt-payoff-section markers; all functions written
```

## Stopped: every marker written
