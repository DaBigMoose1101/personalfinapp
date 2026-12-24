VERDICT: CHANGES

**Required changes**

1. `packages/web/src/MetricsSection.tsx` (`MetricSuggestion`, the Approve and Reject buttons, about lines 280-295). The two buttons are direct siblings in the `figure`, JSX puts no whitespace between them, and no style gives them a gap (`.chart-card > button` sets only `margin-top`). They render touching each other, so it is easy to hit Reject when aiming for Approve, and Reject cannot be undone. Fix: give them a gap, for example `.chart-card > button + button { margin-left: 0.5rem; }` in `styles.css`, or wrap them in a flex container with `gap`.

2. `packages/web/src/MetricsSection.tsx` (`MetricResultView`, the no-rows branch, about line 185). The empty state is `<p className="note">{monthsText}<p>Nothing to show for this period.</p></p>`, a paragraph inside a paragraph. This is invalid HTML (React warns about it), and the message and the months run together as one muted block with odd spacing. Fix: return a fragment with two sibling paragraphs, `<p className="note">{monthsText}</p><p>Nothing to show for this period.</p>`, as the other branches do.

**Suggestions**

- `MetricsSection.tsx`, name check in `handleSubmit`: `cleanBankText(name) !== name` also rejects a name with a double space, but the message mentions only length and long numbers. Collapsing runs of whitespace before the check would avoid a puzzling error.
- `MetricForm`: after a server error (for example the 20 limit), `submittedName` stays set. If a metric with that name is later saved another way, such as by approving a suggestion, the form resets and discards what the user has typed since.
- `MetricForm`: on a validation error, move focus to the first bad field. With several fields between Name and the Add button, a sighted keyboard user may not see the message.
- `MetricResultView` for `change`: only the current months are shown. Adding the compared months ("compared with January 2026 to March 2026") would let the user check the number without working out the period.
