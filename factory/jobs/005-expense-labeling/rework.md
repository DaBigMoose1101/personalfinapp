# Rework after round 2 (2026-12-23)

## User's note, verbatim
> I want the agent to first look up the business associated with each transaction then if it is still unclear ask the user how to catagorize it.

## User's decisions, chosen from options
- **Lookup: restricted.** The app adds one lookup tool that sends only a cleaned merchant name, never amounts,
  dates or accounts, to a search service. The agent gets no general web access.
- **Questions: in the chat.** The agent leaves an unclear transaction unlabeled and asks the user in the
  conversation, grouping questions by merchant. No new dashboard list.
- **Merge: rework 005 first.** Nothing merges until this is built and reviewed.

## Still open (orchestrator's note, not the user's words)
- The user has not chosen a search service. Do not sign up for one, add a key, or call a live one. Keep it
  configurable and off until the user sets it up, and list the options in `build.md` for the user to choose.
- With lookup off, the agent should still ask the user about anything unclear.
- This extends `spec.md` and the security text in `docs/architecture.md`. Where they conflict, this file wins;
  update the architecture doc to match.

# After round 3 (orchestrator's note, not the user's words)
Besides the required change in `round-3/review-ux.md`, treat this as required, because the user's decision was
"never amounts, dates or accounts": `lookupQuery` still sends such text when it is inside the merchant name.
Examples from `review-security.md` and `review-code.md`: `PAYPAL *$5.99`, `Acct 123/456/789`, `123_456_789`,
`Card 12 [number] 34`. Remove them before sending, with tests, and keep ordinary names that contain digits
(such as `7-Eleven`) usable. Document anything that can still get through.

# Rework after round 4 (2026-12-23)

## User's note, verbatim
> I want the rule changed to user set categories then the AI agent asks where a transaction goes if it is unsure.

## User's decisions, chosen from options
- **Lookup: remove it.** The agent uses the user's categories and what it already knows, then asks the user in the
  chat when unsure. Nothing goes to a search service. This replaces the lookup decision above and settles the
  lookup findings in `round-4/`.
- **Categories: both of these.**
  - The user can create their own categories, such as "Kids" or "Hobbies", and the agent sorts transactions into them.
  - When the user has categorized a merchant before, the agent uses that category for its other transactions. It asks
    only when there is no earlier choice, or the choices conflict, and it is unsure.

## Orchestrator's notes, not the user's words
- Remove the lookup completely: tool, route, setting, code, tests and docs, including the text it added to
  `docs/architecture.md`. Keep the instruction to ask in the chat, grouped by merchant.
- `spec.md` lists custom categories as out of scope. This file wins.
- Defaults where the user gave no answer; record them in `build.md`: the user creates categories in the dashboard,
  the agent cannot create them, and the built-in categories stay. Any category the user makes counts as spending.
- The agent needs a way to read the category list and the user's past choices for a merchant.
