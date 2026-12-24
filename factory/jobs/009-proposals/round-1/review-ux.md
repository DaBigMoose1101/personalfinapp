VERDICT: CHANGES

**Required changes**

1. `packages/web/src/PlansSection.tsx` (`GoalSuggestion`: `handleSubmit`, about lines 232-248, and the date input, about line 275): an incomplete or impossible date is silently saved as "no date". A browser `type="date"` input reports `value === ""` when a segment is missing or the day does not exist (for example 02/31/2027, or one segment cleared while changing an existing date), with `validity.badInput` true. The form is `noValidate` and the code maps `""` to `null`, so "Approve with changes" approves the goal without the date the user was typing. An approved goal cannot be edited, so the user has to remove it and ask the agent again.
   Fix: put a ref on the date input. On submit, if `dateRef.current.validity.badInput`, send nothing and show a `role="alert"` message linked to that field (`aria-invalid`, `aria-describedby`), such as "Enter a full date, or clear the field for no date." A truly empty field still means null. Add a test that stubs `validity.badInput`.

**Suggestions**

- `PlansSection.tsx` `BudgetTable` and `GoalList`: Remove deletes an approved plan in one click, with no confirmation or undo, and it cannot be re-created by hand. It matches the spec and how rules and charts are removed, so it does not block, but a confirm step or an Undo would help.
- `SaveStatus.tsx` with the new past-date error: the line reads "Couldn't save: The target date must be in the future. Reload the page to see the latest." Reloading discards the open edit, and the fix is to choose Edit and change the date. A check in the form beside the date field would say this better. This also applies to a suggestion whose date has passed while it waited.
- `PlansSection.tsx`: after Approve, Reject or Remove the item disappears and keyboard focus falls to the page body. Moving it to the section heading or the next item would keep the user's place (rules behave the same today).
- `App.tsx` (`hasData`): with no accounts or transactions, a goal proposed by an outside MCP agent is not shown anywhere, although the agent is told it is waiting for approval.
