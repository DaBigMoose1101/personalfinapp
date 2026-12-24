# patch bank-row.round-1

target: packages/web/src/BanksSection.tsx
markers: bank-row

## Turn 1 (tool_calls)

### Thinking

The user wants me to fix the `BankRow` function in `packages/web/src/BanksSection.tsx`.
The issue is that it uses `new Date(bank.syncedAt).toLocaleString()` instead of `formatDateTime(bank.syncedAt)`.
I need to replace that part with `formatDateTime(bank.syncedAt)`.
I must keep the rest of the function the same.
The marker is `bank-row`.

Let's look at the current code:
```tsx
export function BankRow({ bank }: { bank: ConnectedBank }): ReactElement {
  return (
    <li>
      <p className="merchant">{bank.name}</p>
      <p className="note">
        {bank.syncedAt == null
          ? "Not synced yet"
          : `Last synced ${new Date(bank.syncedAt).toLocaleString()}`}
      </p>
      {bank.error != null && <p role="alert" className="banks-error">{bank.error}</p>}
      {bank.skippedAccounts > 0 && (
        <p className="note">
          {bank.skippedAccounts === 1
            ? "1 account of a kind the app doesn't support"
            : `${bank.skippedAccounts} accounts of a kind the app doesn't support`}
        </p>
      )}
    </li>
  );
}
```

Fix:
Replace `new Date(bank.syncedAt).toLocaleString()` with `formatDateTime(bank.syncedAt)`.

The instruction says: "Use `formatDateTime(bank.syncedAt)` (already imported from ./format.ts). Keep the line one text node (a template string). Change nothing else."

So the corrected line should be:
`{bank.syncedAt == null ? "Not synced yet" : `Last synced ${formatDateTime(bank.syncedAt)}`}`

Wait, the prompt says: "The name and errors are only ever React children, never HTML." This is just a doc comment.

Let's construct the full function.

```tsx
// FACTORY:BEGIN bank-row
/**
 * One bank, as <li> holding, in order:
 * - <p className="merchant">{bank.name}</p>
 * - <p className="note">Last synced {formatDateTime(bank.syncedAt)}</p>, or the text
 *   "Not synced yet" when syncedAt is null (one text node: use a template string);
 * - when bank.error: <p role="alert" className="banks-error">{bank.error}</p>
 * - when skippedAccounts > 0: <p className="note"> with exactly
 *   "1 account of a kind the app doesn't support" or "<n> accounts of a kind the app doesn't support"
 *   (one template string).
 * The name and errors are only ever React children, never HTML.
 */
export function BankRow({ bank }: { bank: ConnectedBank }): ReactElement {
  return (
    <li>
      <p className="merchant">{bank.name}</p>
      <p className="note">
        {bank.syncedAt == null
          ? "Not synced yet"
          : `Last synced ${formatDateTime(bank.syncedAt)}`}
      </p>
      {bank.error != null && <p role="alert" className="banks-error">{bank.error}</p>}
      {bank.skippedAccounts > 0 && (
        <p className="note">
          {bank.skippedAccounts === 1
            ? "1 account of a kind the app doesn't support"
            : `${bank.skippedAccounts} accounts of a kind the app doesn't support`}
        </p>
      )}
    </li>
  );
}
// FACTORY:END bank-row
```

Wait, the prompt says "Do NOT read any file; call write_function for each marker straight away."
So I will just call `write_function` with the marker `bank-row` and the corrected code.

Let's double check the exact formatting.
The template string should be: `` `Last synced ${formatDateTime(bank.syncedAt)}` ``
Everything else matches.

I will write the function now.
One minor point: the doc comment has `formatDateTime(bank.syncedAt)` already, so that's fine.
The code block to pass:

```tsx
/**
 * One bank, as <li> holding, in order:
 * - <p className="merchant">{bank.name}</p>
 * - <p className="note">Last synced {formatDateTime(bank.syncedAt)}</p>, or the text
 *   "Not synced yet" when syncedAt is null (one text node: use a template string);
 * - when bank.error: <p role="alert" className="banks-error">{bank.error}</p>
 * - when skippedAccounts > 0: <p className="note"> with exactly
 *   "1 account of a kind the app doesn't support" or "<n> accounts of a kind the app doesn't support"
 *   (one template string).
 * The name and errors are only ever React children, never HTML.
 */
export function BankRow({ bank }: { bank: ConnectedBank }): ReactElement {
  return (
    <li>
      <p className="merchant">{bank.name}</p>
      <p className="note">
        {bank.syncedAt == null
          ? "Not synced yet"
          : `Last synced ${formatDateTime(bank.syncedAt)}`}
      </p>
      {bank.error != null && <p role="alert" className="banks-error">{bank.error}</p>}
      {bank.skippedAccounts > 0 && (
        <p className="note">
          {bank.skippedAccounts === 1
            ? "1 account of a kind the app doesn't support"
            : `${bank.skippedAccounts} accounts of a kind the app doesn't support`}
        </p>
      )}
    </li>
  );
}
```

That looks correct. I will call `write_function`.
Wait, the instructions say "Do NOT read any file; call write_function for each marker straight away."
I'll just output the tool call.
Checking constraints: "Keep each signature byte-for-byte: same name, parameters, defaults, types and return type. Keep the doc comment as it is."
Yes, I'm keeping everything exactly the same except the one replacement.
Ready. 
Proceeding. 
One thing: I should make sure the newlines and indentation match exactly.
The provided code has:
```ts
        {bank.syncedAt == null
          ? "Not synced yet"
          : `Last synced ${new Date(bank.syncedAt).toLocaleString()}`}
```
I will replace it with:
```ts
        {bank.syncedAt == null
          ? "Not synced yet"
          : `Last synced ${formatDateTime(bank.syncedAt)}`}
```
All good.
Calling tool. 
Note: I will include the full function code as requested.
Done. 
Let's generate the response. 
(Self-Correction/Verification during thought)
Wait, the prompt says "Do NOT read any file; call write_function for each marker straight away."
I will just call write_function.
The code matches exactly.
Proceeds. 
`write_function(marker="bank-row", code=...)`
Done. 
Output matches expectation. 
Proceeding. 
[Tool Call]

### Tool write_function

```
{"marker":"bank-row","code":"/**\n * One bank, as <li> holding, in order:\n * - <p className=\"merchant\">{bank.name}</p>\n * - <p className=\"note\">Last synced {formatDateTime(bank.syncedAt)}</p>, or the text\n *   \"Not synced yet\" when syncedAt is null (one text node: use a template string);\n * - when bank.error: <p role=\"alert\" className=\"banks-error\">{bank.error}</p>\n * - when skippedAccounts > 0: <p className=\"note\"> with exactly\n *   \"1 account of a kind the app doesn't support\" or \"<n> accounts of a kind the app doesn't support\"\n *   (one template string).\n * The name and errors are only ever React children, never HTML.\n */\nexport function BankRow({ bank }: { bank: ConnectedBank }): ReactElement {\n  return (\n    <li>\n      <p className=\"merchant\">{bank.name}</p>\n      <p className=\"note\">\n        {bank.syncedAt == null\n          ? \"Not synced yet\"\n          : `Last synced ${formatDateTime(bank.syncedAt)}`}\n      </p>\n      {bank.error != null && <p role=\"alert\" className=\"banks-error\">{bank.error}</p>}\n      {bank.skippedAccounts > 0 && (\n        <p className=\"note\">\n          {bank.skippedAccounts === 1\n            ? \"1 account of a kind the app doesn't support\"\n            : `${bank.skippedAccounts} accounts of a kind the app doesn't support`}\n        </p>\n      )}\n    </li>\n  );\n}"}
```

→

```
OK: wrote 31 lines between the bank-row markers; all functions written
```

## Stopped: every marker written
