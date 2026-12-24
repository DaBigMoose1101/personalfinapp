VERDICT: CHANGES

No confidentiality, injection or authorization problem was found. The one required change is a
data-integrity bug: saving silently erases the user's stored financial inputs. It is in two functions
marked security-sensitive, and their tests don't catch it.

## Required changes

1. **`packages/web/src/DebtPayoffSection.tsx:110`, `:125` and `:208`: submitting a form erases saved
   values the user can see and didn't touch.** The inputs display `typed ?? saved`, but the submit
   handlers read `typed ?? ""`. An untouched, prefilled field is therefore treated as empty.

   Reproduced in a scratch copy, with a saved rate of 6.9, minimum of $325.00 and extra of $200.00:
   - Changing only the rate to `7` and saving, while the minimum field shows `325.00`, sends
     `{"accountId":"a","apr":"7","minimumPayment":null}`. The stored minimum is deleted, and the debt
     drops out of both plans.
   - Pressing "Save extra payment" while the field shows `200.00` sends `{"extraPayment":"0"}`.
   - From the code, saving a terms form with nothing touched sends both as null, which removes the entry.

   The spec sends null or `"0"` only for an empty or absent field, and these fields aren't empty.

   Fix: validate and send what is displayed: `(typedRate ?? savedRate).trim()`,
   `(typedMin ?? savedMin).trim()` and `(typed ?? saved).trim()`. Text the user clears is `""`, not
   null, so clearing a field still removes its value.

   Tests to add in `packages/web/src/debt-payoff.test.tsx`, where every current submit test starts from
   empty saved values or types into the prefilled field:
   - with both terms saved, change one field and expect the other's displayed value to be sent;
   - submit an untouched, prefilled extra payment and expect its value, not `"0"`;
   - clear a prefilled field and expect null (terms) or `"0"` (extra).

## Suggestions

None.

## Checked

- **All 21 generated functions were read**, the security-sensitive ones line by line.
- **Authorization:** both POST routes are outside `/api/agent/`, so they need the dashboard token. Tests
  cover the agent's token and a missing one, with nothing written. The agent route only reads and refuses
  the dashboard token. The Host and Origin checks run before both.
- **Input:** schemas are strict with length limits. 400 replies name only the field, never the value or
  an unknown key. The regular expressions are anchored and don't backtrack badly.
- **Account ids:** matched with `===` against stored card and loan accounts and kept in an array, so
  `__proto__` is harmless (tested). No id reaches a file path.
- **Storage:** writes go through the queue and the atomic, 0600 writer. Damaged-file errors don't include
  the contents (tested).
- **Untrusted text:** names pass through `cleanBankText`, appear only under `untrusted` in the report, and
  are only React text in the dashboard. Tests cover both.
- **Simulation:** bounded at 600 months and by the balance limit, including for overflowing rates (tested).
- **Privacy:** no logging, no financial data in URLs, no secrets, only made-up fixtures.
- **Dependencies:** none added.
- `vitest run debt` in a scratch copy: 124 tests pass, so they miss the bug above. The full `npm test` was
  not rerun.
