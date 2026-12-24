VERDICT: CHANGES

**Required changes**

1. `packages/web/src/styles.css:522-527` (`.export-form`, followed by the note at `packages/web/src/ExportSection.tsx:135`): there is no space between the controls row and the folder note. `p` has `margin: 0`, `.note` only has a bottom margin and `.export-form` sets none, so the note sits flush against the bordered selects and Download button and reads as crowding them. Fix: add `margin-bottom: 0.75rem;` to `.export-form`, matching the spacing used under `.bank-actions` and between form blocks.

**Suggestions**

- `packages/web/src/ExportSection.tsx:100-128`: every other labelled field in the app (`.month`, `.search`, `.plan-form label`, `.add-category label`) stacks the label above its control. These two are inline. Making `.export-form label` a column with `gap: 0.25rem`, with `align-items: flex-end` on the row (as `.add-category` does), would match.
- `packages/web/src/styles.css:529-532`: the `.export-form button[aria-disabled="true"]` opacity repeats the global `[aria-disabled="true"]` rule. Only `cursor: default` is needed.
- `packages/server/src/xlsx.ts:28` (`HEADER_STYLE`): the header cells of money and number columns are left-aligned while the values below are right-aligned. A bold, right-aligned header style for non-text columns would line them up.

Not checked visually: no screenshot was taken, and the `.xlsx` was not opened in a spreadsheet program. This review is from the code and CSS.
