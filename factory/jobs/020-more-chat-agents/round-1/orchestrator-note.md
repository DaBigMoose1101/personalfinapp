# Orchestrator note, round 1

Besides the required changes in the reviews, treat this suggestion as required. The UX and code reviews both raised it:

- With two tabs open, after one picks Gemini the other can still say the chat goes to Claude/Anthropic, and its next
  message goes to Google. A message must never go to a provider other than the one shown in the tab that sent it.
  Add a test for it.

The other suggestions stay optional.
