target: packages/server/src/agent-api.ts
markers: parse-query, read-agent-report

## Current code
```ts
/**
 * Turns a query string (without "?") into an object, parsed with URLSearchParams. Returns null
 * if any key appears more than once, or if any key is "__proto__". The value of a key in NUMBER_KEYS becomes a number only if
 * it matches /^\d{1,7}$/; otherwise, and for all other keys, it stays a string. Build the object
 * with Object.fromEntries, so that no key is treated specially. "" gives {}. Never throws.
 */
function parseQuery(query: string): Record<string, unknown> | null {
  const params = new URLSearchParams(query);
  const entries: [string, string][] = [];

  for (const [key, value] of params.entries()) {
    entries.push([key, value]);
  }

  // Check for duplicate keys
  const keyCount = new Map<string, number>();
  for (const [key] of entries) {
    keyCount.set(key, (keyCount.get(key) ?? 0) + 1);
  }
  for (const count of keyCount.values()) {
    if (count > 1) return null;
  }

  const result: Record<string, unknown> = {};
  for (const [key, value] of entries) {
    if (NUMBER_KEYS.has(key)) {
      if (/^\d{1,7}$/.test(value)) {
        result[key] = Number(value);
      } else {
        result[key] = value;
      }
    } else {
      result[key] = value;
    }
  }

  return Object.fromEntries(Object.entries(result));
}

/**
 * Answers one agent request. `name` is "accounts", "transactions", "cash-flow" or "money-flow"
 * (schemas accountsInput, transactionsInput, cashFlowInput, moneyFlowInput; reports
 * accountsReport, transactionsReport, cashFlowReport, moneyFlowReport). `query` is the request
 * text after the first "?", or "". Cases, in order:
 * - any other name (including "constructor"): 404 "Not found";
 * - parseQuery(query) is null: 400 "Invalid input";
 * - the schema's safeParse fails: 400 "Invalid input: <path of the first issue joined with '.'>",
 *   or "Invalid input" if that path is empty. Never include a value, an unknown key or the zod
 *   message;
 * - only now read the data with readDataSet(dir);
 * - the report throws ReportInputError: 400 with that error's message;
 * - success: 200, JSON.stringify of the report.
 * Storage errors (DataFileError and others) are not caught; they pass through.
 */
export async function readAgentReport(dir: string, name: string, query: string): Promise<AgentReply> {
  const parsed = parseQuery(query);
  if (parsed === null) {
    return { status: 400, body: "Invalid input" };
  }

  if (name === "accounts") {
    const result = accountsInput.safeParse(parsed);
    if (!result.success) {
      const path = result.error.issues[0]?.path;
      const pathStr = path ? path.join(".") : "";
      return { status: 400, body: pathStr ? `Invalid input: ${pathStr}` : "Invalid input" };
    }
    const data = await readDataSet(dir);
    return { status: 200, body: JSON.stringify(accountsReport(data)) };
  }

  if (name === "transactions") {
    const result = transactionsInput.safeParse(parsed);
    if (!result.success) {
      const path = result.error.issues[0]?.path;
      const pathStr = path ? path.join(".") : "";
      return { status: 400, body: pathStr ? `Invalid input: ${pathStr}` : "Invalid input" };
    }
    const data = await readDataSet(dir);
    try {
      return { status: 200, body: JSON.stringify(transactionsReport(data, result.data)) };
    } catch (err) {
      if (err instanceof ReportInputError) {
        return { status: 400, body: err.message };
      }
      throw err;
    }
  }

  if (name === "cash-flow") {
    const result = cashFlowInput.safeParse(parsed);
    if (!result.success) {
      const path = result.error.issues[0]?.path;
      const pathStr = path ? path.join(".") : "";
      return { status: 400, body: pathStr ? `Invalid input: ${pathStr}` : "Invalid input" };
    }
    const data = await readDataSet(dir);
    return { status: 200, body: JSON.stringify(cashFlowReport(data, result.data)) };
  }

  if (name === "money-flow") {
    const result = moneyFlowInput.safeParse(parsed);
    if (!result.success) {
      const path = result.error.issues[0]?.path;
      const pathStr = path ? path.join(".") : "";
      return { status: 400, body: pathStr ? `Invalid input: ${pathStr}` : "Invalid input" };
    }
    const data = await readDataSet(dir);
    return { status: 200, body: JSON.stringify(moneyFlowReport(data, result.data)) };
  }

  return { status: 404, body: "Not found" };
}
```

## Output
```
accounts?__proto__=1: got 200, expected 400 "Invalid input" (same for the other __proto__ cases)
bogus?a=1&a=2: got 400, expected 404 "Not found"
```

## Diagnosis and fixes
1. parse-query: `result["__proto__"] = value` sets the prototype, so the key is silently dropped, and zod would also skip it. Return null if any key is "__proto__". Collect [key, value] pairs (with the number conversion) and call Object.fromEntries on the pairs once; no `result[key] =` assignment.
2. read-agent-report: the name check must come first. An unknown name gives 404 before parseQuery is called.

## Context
Imports, AgentReply and NUMBER_KEYS are at the top of the file. You may restructure the branches, but define no new function.

## Tests
packages/server/src/agent-api.test.ts

## Constraints
TypeScript, erasable syntax only, strict, noUncheckedIndexedAccess. Add no imports, no new functions or classes; keep each signature. Copy each doc comment exactly as shown (it has been updated).
