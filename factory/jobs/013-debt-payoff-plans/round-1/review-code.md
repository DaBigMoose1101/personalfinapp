VERDICT: CHANGES

`npm test` passes (type check; 88 files, 1989 tests). The calculation, parsing, storage, routes and report look correct. One data-loss bug in the dashboard forms.

## Required changes

1. `packages/web/src/DebtPayoffSection.tsx`, `TermsForm` handleSubmit (`(typedRate ?? "").trim()`, `(typedMin ?? "").trim()`) and `ExtraForm` handleSubmit (`(typed ?? "").trim()`): an untouched field is shown with the saved value but submitted as empty, so saving erases stored inputs.
   - With a saved extra of $200.00 shown in the box, clicking "Save extra payment" posts `{"extraPayment":"0"}`.
   - With a saved rate of 6.9 and minimum of 325.00, editing only the minimum to 300 posts `{"apr":null,"minimumPayment":"300"}`, which deletes the rate and drops the debt out of both plans.
   - Clicking "Save terms" with nothing edited posts both null, which removes the whole entry.

   I reproduced the first two in a scratch copy. Fix: submit what the field shows, `(typedRate ?? savedRate)`, `(typedMin ?? savedMin)`, `(typed ?? saved)`. Add tests in `packages/web/src/debt-payoff.test.tsx` that submit both forms with saved values and (a) nothing typed and (b) only one of the two term fields edited, asserting the saved values are sent. No current test submits a prefilled, untouched field, which is why this passed. Saved values such as "1,234.56" already pass `parseDollarsOrZero`.

## Suggestions

- `packages/shared/src/debt-payoff.ts`, `debtPayoff`: the `monthlyCents > 0 ?` guards are not needed (`simulatePlan` already returns null for an empty list, and all-zero payments end null after 600 months), and `d.minimumCents!` is redundant after the `KnownDebt` type guard.
- `packages/web/src/DebtPayoffSection.tsx`, doc comment on `DebtPayoffSection`: "(it covers step 6 of the spec too)" and the list jumping from 5 to 7 will read oddly after merge; renumber and drop the reference to the spec.
