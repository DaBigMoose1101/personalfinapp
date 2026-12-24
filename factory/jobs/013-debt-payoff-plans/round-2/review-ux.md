VERDICT: PASS

## Required changes

None.

Round 1 points, checked:
1. Fixed. `TermsForm` submits what each field shows (`typedRate ?? savedRate`, `typedMin ?? savedMin`); a deliberately cleared field still sends null.
2. Fixed. `ExtraForm` submits `typed ?? saved`; only a really empty field sends `"0"`.

The requested tests are in `packages/web/src/debt-payoff.test.tsx` (untouched submit, one-term edit, cleared fields); the file passes, 23 of 23.
The spacing suggestion was taken in `styles.css` (read only, not viewed in a browser).

## Suggestions

None.
