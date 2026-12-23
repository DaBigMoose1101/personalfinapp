VERDICT: CHANGES

## Required changes

1. **`packages/server/src/storage.ts:75` (`invalidValueMessage`): error messages can contain merchant names and transaction ids.**
   For `rules.json` and `labels.json`, the first segment of the issue path is a record key, which is file content. Checked against `rulesSchema`: `{"Dr Smith Oncology":"pets"}` gives the issue path `["Dr Smith Oncology"]`, so the message is `rules.json is damaged: invalid value at Dr Smith Oncology`. The same happens on the "Refusing to write" path. These messages are meant to be printed (`sample-data.ts` prints `error.message`), and merchant names are private financial data and untrusted text.
   This is concern 1 in build.md. The spec's path rule conflicts with its flat rule that messages "never include file contents or values", and with AC5 (a planted marker never appears in the message). The privacy rule should win. The spec's example (`0.balanceCents`) and every exact message currently tested are unaffected.
   **Fix:** never put a record key in the message. Both record files have a string as the first path segment, while the array files start with a number, so dropping or replacing a leading string segment with a fixed placeholder is enough. Update the function's comment and record the resolution of the spec conflict in build.md.
   **Tests:** `storage.test.ts:165-177` covers schema failures only for `accounts.json`, so nothing catches this. Add read and write cases for both `RULES_FILE` and `LABELS_FILE` with `MARKER` as the key and an invalid value, using `expectDataError`.

## Suggestions

1. `packages/shared/src/schemas.ts` (`labelsSchema`, `rulesSchema`): zod's `z.record` silently skips a `__proto__` key. `{"__proto__":"pets"}` parses successfully as `{}`, so such an entry is dropped without an error on read or write. It does not pollute any prototype. Merchant names will come from outside, so consider rejecting that key when the labeling job starts writing rules.
