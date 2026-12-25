VERDICT: PASS

**Required changes**

None.

Round 1, item 1 (long bank name widens the link block): fixed. `.bank-link p` (`packages/web/src/styles.css:502`) now has `min-width: 0; overflow-wrap: anywhere;`, which lets the "Sign in to <name> on Plaid's page." line wrap. Checked by reading the code and CSS; the page was not rendered.

**Suggestions**

None.
