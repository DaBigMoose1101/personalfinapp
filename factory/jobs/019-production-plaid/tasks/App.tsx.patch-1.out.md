# patch App.tsx.patch-1

target: packages/web/src/App.tsx
markers: empty-state-text

## Turn 1 (tool_calls)

### Thinking

The user wants me to fix the `emptyStateText` function in `packages/web/src/App.tsx`.
The current implementation returns the sample text only if `dataSet === "sample"`, and the connect text otherwise.
The diagnosis says: "Only 'sandbox' and 'production' should get the Connect text; every other value (including a missing one) gets the sample text, as before."
So I need to change the condition to return the connect text only when `dataSet === "sandbox" || dataSet === "production"`, and return the sample text otherwise.

Current code:
```ts
function emptyStateText(dataSet: Overview["dataSet"]): string {
  if (dataSet === "sample") {
    return "Run npm run sample-data in the project folder, then reload this page.";
  }
  return "Connect a bank to see its accounts and transactions.";
}
```

Fixed code:
```ts
function emptyStateText(dataSet: Overview["dataSet"]): string {
  if (dataSet === "sandbox" || dataSet === "production") {
    return "Connect a bank to see its accounts and transactions.";
  }
  return "Run npm run sample-data in the project folder, then reload this page.";
}
```

Let's verify the marker and file.
File: `packages/web/src/App.tsx`
Marker: `empty-state-text`

I will call `write_function` with the corrected code.
The signature and doc comment should remain exactly as they are.

```ts
// FACTORY:BEGIN empty-state-text
/**
 * What to do when there are no accounts: for "sample", "Run npm run sample-data in the project
 * folder, then reload this page."; for "sandbox" and "production", "Connect a bank to see its
 * accounts and transactions.".
 */
function emptyStateText(dataSet: Overview["dataSet"]): string {
  if (dataSet === "sandbox" || dataSet === "production") {
    return "Connect a bank to see its accounts and transactions.";
  }
  return "Run npm run sample-data in the project folder, then reload this page.";
}
// FACTORY:END empty-state-text
```

Wait, the prompt says "Keep the doc comment as it is." and "Keep each signature byte-for-byte".
I will provide the full function including doc comment and signature.

Let's construct the call.
Code to provide:
```ts
/**
 * What to do when there are no accounts: for "sample", "Run npm run sample-data in the project
 * folder, then reload this page."; for "sandbox" and "production", "Connect a bank to see its
 * accounts and transactions.".
 */
function emptyStateText(dataSet: Overview["dataSet"]): string {
  if (dataSet === "sandbox" || dataSet === "production") {
    return "Connect a bank to see its accounts and transactions.";
  }
  return "Run npm run sample-data in the project folder, then reload this page.";
}
```

I'll call `write_function` now.
All steps are clear.
Proceeding. 
One minor thing: the prompt says "for an overview with no dataSet field." This implies `dataSet` might be undefined or missing. The type `Overview["dataSet"]` probably allows `undefined` or it's just a union. The logic `dataSet === "sandbox" || dataSet === "production"` will correctly be false for `undefined`, returning the sample text, which matches the requirement.

Ready.✅

### Tool write_function

```
{"marker":"empty-state-text","code":"/**\n * What to do when there are no accounts: for \"sample\", \"Run npm run sample-data in the project\n * folder, then reload this page.\"; for \"sandbox\" and \"production\", \"Connect a bank to see its\n * accounts and transactions.\".\n */\nfunction emptyStateText(dataSet: Overview[\"dataSet\"]): string {\n  if (dataSet === \"sandbox\" || dataSet === \"production\") {\n    return \"Connect a bank to see its accounts and transactions.\";\n  }\n  return \"Run npm run sample-data in the project folder, then reload this page.\";\n}"}
```

→

```
OK: wrote 11 lines between the empty-state-text markers; all functions written
```

## Stopped: every marker written
