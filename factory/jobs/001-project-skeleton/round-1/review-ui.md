VERDICT: PASS

Checked by building the page and taking headless Firefox screenshots at 360 px and 1440 px, light and dark. Text is readable in all four, nothing overflows, and hierarchy is clear.

**Required changes**

None.

**Suggestions**

1. `packages/web/src/styles.css:40` (`header`): at wide widths the title sits at the far left while the content is centred in a 48rem column. Aligning the title to the same column would tie the two together.
