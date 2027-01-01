VERDICT: PASS

Reviewed from the diff and surrounding code; I did not run the app or the tests.

## Required changes

None.

## Suggestions

1. packages/web/src/chart-form.ts:916-919 (readDraft): a title with a double space inside ("Rent  2026"), or a pasted tab or non-breaking space, is refused with "Enter a title of 1 to 80 characters, without long numbers.", which gives the user no clue what is wrong. The rule follows the spec. A later change could collapse whitespace runs before checking and sending, or the message could mention extra spaces.
2. packages/web/src/styles.css:496-513: the ".chart-card ..." table rules don't reach the preview of the add form, which isn't inside a .chart-card (the edit preview is). A long unbroken merchant name there can push the amounts into sideways scroll, and the numbers table lacks its nowrap months and spacing. Adding ".chart-preview" to those selectors would make both previews match saved charts.
3. packages/web/src/SaveStatus.tsx (older code): after a server error the form correctly stays open with its text, but the message says "Reload the page to see the latest.", and reloading discards what was typed.
4. packages/web/src/ChartForm.tsx, handleSubmit: after a refused submit, focus stays on the button. Moving it to the first invalid field would save keyboard users a trip back; the alerts are already announced.
