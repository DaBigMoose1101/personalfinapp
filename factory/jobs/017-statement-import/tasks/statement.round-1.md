target: packages/shared/src/statement.ts
markers: parse-statement-amount, trailing-money

## Current code

```ts
/**
 * Reads one amount written by a bank, or null if the text is anything else. No float arithmetic
 * (build cents from the digit strings: whole * 100 + fraction padded to two digits). The text is
 * trimmed. Then, all of it must be:
 * - optionally, at the end, "CR" (explicit "in") or "DR" (explicit "out"), any letter case,
 *   with or without spaces before it; otherwise explicit is null;
 * - at most one sign: a leading "+", "-" or "\u2212" (minus sign); or a trailing "-" or "\u2212"; or
 *   parentheses around the number. All but "+" make cents negative;
 * - at most one "$", only at the start or right after a leading sign or "(" ("$5", "$-5", "-$5",
 *   "($5)", "$(5)"); a "$" anywhere else ("1$2", "5$") makes it null;
 * - the number: digits, either plain or with comma groups of exactly three ("1,234,567"), then
 *   optionally "." and 1 or 2 digits. ".5", "1,23", "1.234" and inner spaces are null.
 * An absolute value over MAX_AMOUNT_CENTS is null (exactly the maximum is allowed). Zero is
 * cents 0, never -0. An empty text is null. Never throws.
 */
export function parseStatementAmount(text: string): ParsedAmount | null {
  const s = text.trim();
  if (s.length === 0) return null;

  // Extract optional trailing CR/DR (case insensitive, with optional spaces before)
  let explicit: "in" | "out" | null = null;
  const upper = s.toUpperCase();
  if (upper.endsWith("CR") || upper.endsWith("DR")) {
    explicit = upper.endsWith("CR") ? "in" : "out";
    const before = s.slice(0, -2);
    const trimmedBefore = before.trimEnd();
    if (trimmedBefore.length === 0) return null;
    const betweenPart = before.slice(trimmedBefore.length);
    if (!/^\s*$/.test(betweenPart)) return null;
  }

  let amountPart = explicit !== null ? s.slice(0, -2).trimEnd() : s;

  // Count $ signs - must be 0 or 1
  const dollarCount = (amountPart.match(/\$/g) || []).length;
  if (dollarCount > 1) return null;
  amountPart = amountPart.replace(/\$/, "");

  // Check for signs - at most one sign type allowed
  let negative = false;
  let signUsed = false;

  // Leading sign: +, -, − (U+2212)
  if (amountPart.length > 0 && (amountPart[0] === "+" || amountPart[0] === "-" || amountPart.charCodeAt(0) === 0x2212)) {
    if (amountPart[0] !== "+") {
      negative = true;
    }
    signUsed = true;
    amountPart = amountPart.slice(1);
    if (amountPart.length === 0) return null;
  }

  // Parentheses around the number
  if (amountPart[0] === "(") {
    if (signUsed) return null;
    if (amountPart[amountPart.length - 1] !== ")") return null;
    negative = true;
    signUsed = true;
    amountPart = amountPart.slice(1, -1);
    if (amountPart.length === 0) return null;
  }

  // Trailing sign: -, − (U+2212) - not +
  if (amountPart.length > 0 && (amountPart[amountPart.length - 1] === "-" || amountPart.charCodeAt(amountPart.length - 1) === 0x2212)) {
    if (signUsed) return null;
    negative = true;
    signUsed = true;
    amountPart = amountPart.slice(0, -1);
    if (amountPart.length === 0) return null;
  }

  // Parse the number: digits, either plain or with comma groups of exactly 3, optionally "." and 1-2 digits
  const numMatch = amountPart.match(/^(\d+|\d{1,3}(?:,\d{3})+)(?:\.(\d{1,2}))?$/);
  if (!numMatch) return null;

  const wholeStr = numMatch[1]!.replace(/,/g, "");
  const fracStr = numMatch[2] || "";
  const whole = Number(wholeStr);
  const frac = Number(fracStr.padEnd(2, "0"));
  const cents = whole * 100 + frac;

  // Check MAX_AMOUNT_CENTS
  if (cents > MAX_AMOUNT_CENTS) return null;

  // Apply sign, zero is never -0
  const resultCents = negative ? (cents === 0 ? 0 : -cents) : cents;

  return { cents: resultCents, explicit };
}

/**
 * Splits the money amounts off the end of a line. The line is split at whitespace into tokens. A
 * money token is one that parseStatementAmount accepts AND that has exactly two decimals (a "."
 * followed by two digits, then only ")", "-", "\u2212", "CR" or "DR"). A separate token "CR" or "DR"
 * (any case) belongs to the token before it only when that
 * token is a money token; anywhere else it is ordinary text and stays in `text`. Take money tokens from the end while they
 * last. amounts are in line order; text is the remaining tokens joined with one space.
 */
function trailingMoney(line: string): { text: string; amounts: ParsedAmount[] } {
  // Split the line at whitespace into tokens
  const tokens = line.trim().split(/\s+/);
  const amounts: ParsedAmount[] = [];

  // First, handle CR/DR tokens: a separate token "CR" or "DR" (any case) belongs to the money token before it
  // We need to process from the end, so let's first merge CR/DR into the preceding token
  const processedTokens: string[] = [];
  let i = 0;
  while (i < tokens.length) {
    const token = tokens[i]!;
    const upper = token.toUpperCase();
    if (upper === "CR" || upper === "DR") {
      // This CR/DR belongs to the previous token
      if (processedTokens.length > 0) {
        processedTokens[processedTokens.length - 1] = processedTokens[processedTokens.length - 1] + " " + token;
      }
      // If no previous token, just skip (CR/DR at start of line doesn't belong to anything)
    } else {
      processedTokens.push(token);
    }
    i++;
  }

  // Now take money tokens from the end while they last
  // A money token is one that parseStatementAmount accepts AND that has exactly two decimals
  // (a "." followed by two digits, then only ")", "-", "\u2212", "CR" or "DR")
  while (processedTokens.length > 0) {
    const lastToken = processedTokens[processedTokens.length - 1]!;
    // Check if it has exactly two decimals: "." followed by two digits, then only ")", "-", "\u2212", "CR" or "DR"
    const hasTwoDecimals = /\.\d{2}\s*[)\u2212-]?\s*(CR|DR)?$/i.test(lastToken);
    if (!hasTwoDecimals) break;

    const parsed = parseStatementAmount(lastToken);
    if (parsed === null) break;

    amounts.push(parsed);
    processedTokens.pop();
  }

  // amounts are in line order (they were collected from end, so reverse)
  amounts.reverse();

  // text is the remaining tokens joined with one space
  const text = processedTokens.join(" ");

  return { text, amounts };
}
```

## Diagnosis and fixes

1. parse-statement-amount: "$" is removed from anywhere, so "1$2.00" reads as 1200 and "5.00$" and "5$.00" are accepted. Only allow "$" at the very start, or right after a leading sign or "(": do not strip it globally. For example, after removing CR/DR, apply `amountPart.replace(/^([+\-\u2212(]?)\$/, "$1")` once, then handle signs and parentheses as now, then also allow one "$" right after "(" when a sign preceded nothing; any "$" still left fails the number regex. Must accept "$5", "$-5", "-$5", "($5)", "$(5)", "+$5", "$5.00 CR". Also delete the no-op `betweenPart` check.
2. trailing-money: every "CR"/"DR" token is merged into the token before it, and a leading one is dropped, so "DR SMITH DENTAL 50.00" loses "DR". Merge it only when the previous token is itself a money token (parseStatementAmount accepts it and it matches the two-decimals test); otherwise keep it as an ordinary token.

## Context

ParsedAmount = { cents, explicit }. MAX_AMOUNT_CENTS is in the file.

## Tests

packages/shared/src/statement.test.ts: parseStatementAmount, statementRows.

## Constraints

Fix only what is listed; keep signatures and doc comments. No new functions, classes or imports. Strict TypeScript with noUncheckedIndexedAccess: indexing an array or regex match gives `T | undefined`; use `!` where the index is known to be valid. Never `any`. Everything you need is here: don't read files. Call write_function once per marker, without deliberating at length.
