VERDICT: CHANGES

## Required changes

1. `packages/web/src/DebtPayoffSection.tsx:110` and `:125` (TermsForm submit): a field the user hasn't typed in shows the saved value but is submitted as empty, because submit reads `typedRate ?? ""` / `typedMin ?? ""` and not the saved value. After a reload (or in any field not yet touched), changing only the minimum sends `apr: null` and deletes the saved rate, and the reverse. Pressing "Save terms" without typing sends both as null and removes the whole entry. The app then says "Saved", and there is no confirmation or undo. The debt drops out of both plans.
   Fix: submit what the field shows, `(typedRate ?? savedRate).trim()` and `(typedMin ?? savedMin).trim()`. A field the user deliberately cleared (typed `""`) should still send null. The saved text ("1,000.00" included) already passes the parsers.

2. `packages/web/src/DebtPayoffSection.tsx:208` (ExtraForm submit): same defect. With a saved extra payment showing "200.00", pressing "Save extra payment" without typing (or pressing Enter in the field) sends `"0"` and erases it. The plans then change and the line says "Saved".
   Fix: `(typed ?? saved).trim()`, keeping `"0"` for a field that is really empty.

Add tests to `packages/web/src/debt-payoff.test.tsx` for both: render with saved terms and a saved extra, submit untouched (the same values are sent), then edit only one term (the other is kept). No current test submits an untouched prefilled field.

## Suggestions

- `packages/web/src/styles.css`: only consecutive forms are spaced. The first form sits directly against the debts table's border, and the text after the last form ("Not included..." or "Paying ...") sits directly against its button. A small top margin on `.table-scroll + .plan-form` and on a `p` after `.plan-form` would separate them.
