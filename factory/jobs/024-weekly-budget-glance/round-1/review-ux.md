VERDICT: PASS

## Required changes

None.

## Suggestions

1. packages/web/src/GlanceSection.tsx:115-130: Home now shows two different weekly figures, "Budget this week" here and "... or $X a week" in "Spending limit" (SpendingLimitSection.tsx:38), and nothing on the page says why they differ. A short note under the table would help, such as "Worked out from what was left for the month when this week began." The spec fixes this section's sentences, so this is a follow-up and does not block.
2. README.md, new "At a glance" paragraph: "Unlike the limit above it, the week follows today's date" reads wrongly, because on Home the "Spending limit" section is below "At a glance". "Unlike the spending limit" avoids this.
