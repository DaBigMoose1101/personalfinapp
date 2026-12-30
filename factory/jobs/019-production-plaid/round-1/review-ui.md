VERDICT: CHANGES

**Required changes**

1. `packages/web/src/styles.css:567-573` (block used by `BanksSection.tsx`, `ConnectConfirm`): the new warning block has no inner spacing rules, so it inherits `h1, h2, p { margin: 0 }`. The three warnings run together with no gap (once they wrap at narrow width they read as one paragraph, and the user cannot tell where one ends), and the "Use a slot and continue" / "Not now" buttons sit directly against the last line of text. Meanwhile the `h3` keeps its `1rem` top margin on top of the box padding, and `.bank-actions` adds its `0.75rem` bottom margin inside the box, so the outer spacing is loose while the content is cramped. Fix, for example:
   ```css
   .bank-confirm h3 { margin-top: 0; }
   .bank-confirm p + p { margin-top: 0.5rem; }
   .bank-confirm .bank-actions { margin: 0.75rem 0 0; }
   ```

**Suggestions**

- `BanksSection.tsx`, `SlotCount`: at 10 of 10, "Plaid will refuse another bank..." is muted `.note` text, the same weight as the count. Normal text color (or the same treatment as other warnings) would make it stand out.
- `styles.css`, `.bank-confirm`: add `background: var(--surface)` to match the other bordered boxes (`.rules`, `.table-scroll`, `.empty-state`).
- `BanksSection.tsx`, `BankLink`: the "don't press Cancel or stop the app" line looks the same as the routine "Finish in the Plaid tab" line directly above it. A `font-weight: 600` would set it apart.

Checked by reading the CSS and markup; not viewed in a browser.
