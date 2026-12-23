# patch lookup-query.round-3

target: packages/server/src/lookup.ts
markers: lookup-query

## Turn 1 (tool_calls)

### Thinking

Let me analyze the task:

1. I need to rewrite the `lookupQuery` function in `packages/server/src/lookup.ts`
2. The current implementation is weak and doesn't follow the doc comment
3. I need to implement the exact logic described in the doc comment

Let me break down the doc comment requirements:

1. `merchant.normalize("NFKC")` - normalize the string
2. Replace every "[number]" with a space (not remove it entirely)
3. Split on whitespace and drop words that contain "@"
4. In the rest, treat "*", "#" and ":" as spaces too (split again)
5. Drop a word that has a digit if any of these holds (checking neighbors in the list from step 2, before anything is dropped):
   a. it has 3 or more digits
   b. two of its digits have only non-letter, non-digit characters between them (/\p{Nd}[^\p{L}\p{Nd}]+\p{Nd}/u): 5.99, 12/25, 12_34
   c. it has a currency sign (/\p{Sc}/u)
   d. it is a month glued to a number: DEC25, 25DEC, 1st-style endings included (25thDec)
   e. the word before or after it is a month name or a money marker (has a currency sign, or is USD, EUR, GBP or CAD, ignoring case)
6. If the words left hold more than 3 digits altogether, drop every word that has a digit
7. Words without digits are kept
8. Join with one space
9. Returns "" if the result has no letter (/\p{L}/u)

Let me first read the file to see the current state and imports:

### Tool read_file

```
{"path":"packages/server/src/lookup.ts"}
```

→

```
    1  // Looking up which business a merchant name is. The one place this app sends data outside this
    2  // computer: only a merchant name that is already in the transactions, and only when the user has
    3  // set FINAPP_LOOKUP_URL.
    4  import { cleanBankText } from "@finapp/shared/bank-text";
    5  import { cleanMerchant } from "@finapp/shared/labels";
    6  import { ChangeError } from "./labeling.ts";
    7  import { readLabelSources } from "./overview.ts";
    8  
    9  export type LookupResult = { title: string; snippet: string };
   10  
   11  /** Searches for one query. Rejects when the service fails. */
   12  export type MerchantSearch = (query: string) => Promise<LookupResult[]>;
   13  
   14  /** What the agent gets back. Text from the search service appears only inside `untrusted`. */
   15  export type LookupReply =
   16    | { status: "off" | "unavailable"; message: string }
   17    | { status: "ok"; untrusted: { results: LookupResult[] } };
   18  
   19  const NO_MATCH = "No transaction has that merchant. Copy it exactly from list_transactions.";
   20  const OFF = "Lookup isn't set up. If you aren't sure what this merchant is, ask the user.";
   21  const UNAVAILABLE =
   22    "The lookup didn't work. Tell the user, and that the app's terminal shows why. If you aren't sure what this merchant is, ask them.";
   23  /** Shorter than the MCP server's own wait of 10 seconds. */
   24  const TIMEOUT_MS = 8_000;
   25  const MAX_REPLY_BYTES = 1024 * 1024;
   26  const MAX_RESULTS = 5;
   27  
   28  // FACTORY:BEGIN lookup-query
   29  /**
   30   * The text to send for a cleaned merchant name, with amounts, dates and account numbers inside the
   31   * name taken out. A "digit" is any /\p{Nd}/u character. In order:
   32   * 1. merchant.normalize("NFKC"); replace every "[number]" with a space.
   33   * 2. Split on whitespace and drop words that contain "@". In the rest, treat "*", "#" and ":" as
   34   *    spaces too (split again).
   35   * 3. Drop a word that has a digit if any of these holds (check neighbors in the list from step 2,
   36   *    before anything is dropped by this step):
   37   *    a. it has 3 or more digits;
   38   *    b. two of its digits have only non-letter, non-digit characters between them
   39   *       (/\p{Nd}[^\p{L}\p{Nd}]+\p{Nd}/u): 5.99, 12/25, 12_34;
   40   *    c. it has a currency sign (/\p{Sc}/u);
   41   *    d. it is a month glued to a number: DEC25, 25DEC, 1st-style endings included (25thDec);
   42   *    e. the word before or after it is a month name or a money marker (has a currency sign, or is
   43   *       USD, EUR, GBP or CAD, ignoring case).
   44   *    Month names, ignoring case, the whole word with an optional final ".": jan(uary), feb(ruary),
   45   *    mar(ch), apr(il), may, jun(e), jul(y), aug(ust), sep, sept(ember), oct(ober), nov(ember),
   46   *    dec(ember). So "Market" is not a month.
   47   * 4. If the words left hold more than 3 digits altogether, drop every word that has a digit.
   48   * Words without digits are kept. Join with one space. Returns "" if the result has no letter
   49   * (/\p{L}/u).
   50   */
   51  export function lookupQuery(merchant: string): string {
   52    let result = merchant;
   53    // Remove every "[number]"
   54    result = result.replace(/\[number\]/g, "");
   55    // Remove every whitespace-separated word that contains "@"
   56    result = result.replace(/\S*@\S*/g, "");
   57    // Remove every match of /\d(?:[ .-]?\d){3,}/g
   58    result = result.replace(/\d(?:[ .-]?\d){3,}/g, "");
   59    // Collapse whitespace runs to one space and trim
   60    result = result.replace(/\s+/g, " ").trim();
   61    // Return "" if no letter remains
   62    if (!/\p{L}/u.test(result)) {
   63      return "";
   64    }
   65    return result;
   66  }
   67  // FACTORY:END lookup-query
   68  
   69  // FACTORY:BEGIN search-service
   70  /**
   71   * One request to the search service (the JSON
```

### Tool read_file

```
{"path":"packages/server/src/lookup.test.ts"}
```

→

```
    1  // Merchant lookup. Only a fake search service on this computer is ever called.
    2  import { mkdtemp, readdir, rm } from "node:fs/promises";
    3  import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
    4  import { tmpdir } from "node:os";
    5  import { join } from "node:path";
    6  import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
    7  import { ChangeError } from "./labeling.ts";
    8  import { createSearch, lookupMerchant, lookupQuery, searchService } from "./lookup.ts";
    9  import { writeTransactions } from "./storage.ts";
   10  
   11  const NO_MATCH = "No transaction has that merchant. Copy it exactly from list_transactions.";
   12  
   13  describe("lookupQuery", () => {
   14    it.each([
   15      ["Corner Market", "Corner Market"],
   16      ["7-Eleven", "7-Eleven"],
   17      ["Store #482 Main", "Store Main"],
   18      ["Shop [number]", "Shop"],
   19      ["Shop 4821", "Shop"],
   20      ["Card 12 34 ending", "Card ending"],
   21      ["Cafe 555.0199 x", "Cafe x"],
   22      ["Pay pat@example.com now", "Pay now"],
   23      ["[number] 12345", ""],
   24      ["#-- 12", ""],
   25      ["Café Ünal", "Café Ünal"],
   26      // Amounts.
   27      ["PAYPAL *$5.99", "PAYPAL"],
   28      ["Shop $5", "Shop"],
   29      ["Shop 5.99", "Shop"],
   30      ["Shop 1,234", "Shop"],
   31      ["Shop $ 25 now", "Shop $ now"],
   32      ["Shop USD 25", "Shop USD"],
   33      ["Shop 25 eur", "Shop eur"],
   34      ["Shop €12", "Shop"],
   35      // Dates.
   36      ["ACME 12/25/2024", "ACME"],
   37      ["ACME 12/25", "ACME"],
   38      ["ACME 2024-01-05", "ACME"],
   39      ["ACME Dec 25", "ACME Dec"],
   40      ["ACME 25 December", "ACME December"],
   41      ["ACME 25DEC", "ACME"],
   42      ["ACME DEC25", "ACME"],
   43      // Account numbers, however they are split.
   44      ["Acct 123/456/789", "Acct"],
   45      ["123_456_789", ""],
   46      ["Acct 12_34_56_78", "Acct"],
   47      ["Card 12 [number] 34", "Card"],
   48      ["Card 12[number]34", "Card"],
   49      ["Card 12 - 34", "Card -"],
   50      ["Card 1 2 3 4", "Card"],
   51      ["Card 12 ref 34", "Card ref"],
   52      ["Acct ending 123", "Acct ending"],
   53      ["Acct#12#34", "Acct"],
   54      ["Ref AB12CD34", "Ref"],
   55      ["Acct １２３４５", "Acct"],
   56      ["Acct ١٢٣٤", "Acct"],
   57      // Names with digits or symbols stay usable.
   58      ["Starbucks#1234", "Starbucks"],
   59      ["SQ *COFFEE BAR", "SQ COFFEE BAR"],
   60      ["7-ELEVEN 34821", "7-ELEVEN"],
   61      ["3M Store", "3M Store"],
   62      ["Forever 21", "Forever 21"],
   63      ["24 Hour Fitness", "24 Hour Fitness"],
   64      ["Pier 1 Imports", "Pier 1 Imports"],
   65      ["Ke$ha Merch", "Ke$ha Merch"],
   66      ["Market 5", "Market 5"],
   67    ])("sends %j as %j", (merchant, query) => {
   68      expect(lookupQuery(merchant)).toBe(query);
   69    });
   70  });
   71  
   72  type Handler = (req: IncomingMessage, res: ServerResponse) => void;
   73  const servers: Server[] = [];
   74  let requests: IncomingMessage[];
   75  
   76  async function serve(handler: Handler): Promise<URL> {
   77    const server = createServer((req, res) => {
   78      requests.push(req);
   79      handler(req, res);
   80    });
   81    servers.push(server);
   82    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
   83    return new URL(`http://127.0.0.1:${(server.address() as { port: number }).port}/search?language=en`);
   84  }
   85  const replying = (body: unknown, status = 200) =>
   86    serve((_req, res) => res.writeHead(status).end(typeof body === "string" ? body : JSON.stringify(body)));
   87  
   88  beforeEach(() => {
   89    requests = [];
   90  });
   91  afterEach(() => {
   92    for (const server of servers.splice(0)) {
   93      server.closeAllConnections();
   94      server.close();
   95    }
   96  });
   9
```

## Turn 2 (tool_calls)

### Thinking

Now I understand the requirements. Let me carefully implement the `lookupQuery` function according to the doc comment:

1. `merchant.normalize("NFKC")` - normalize the string
2. Replace every "[number]" with a space (not remove it)
3. Split on whitespace and drop words that contain "@"
4. In the rest, treat "*", "#" and ":" as spaces too (split again)
5. Drop a word that has a digit if any of these holds (checking neighbors in the list from step 2, before anything is dropped):
   a. it has 3 or more digits
   b. two of its digits have only non-letter, non-digit characters between them (/\p{Nd}[^\p{L}\p{Nd}]+\p{Nd}/u)
   c. it has a currency sign (/\p{Sc}/u)
   d. it is a month glued to a number: DEC25, 25DEC, 1st-style endings included (25thDec)
   e. the word before or after it is a month name or a money marker (has a currency sign, or is USD, EUR, GBP or CAD, ignoring case)
6. If the words left hold more than 3 digits altogether, drop every word that has a digit
7. Words without digits are kept
8. Join with one space
9. Returns "" if the result has no letter (/\p{L}/u)

Let me implement this step by step:

```ts
export function lookupQuery(merchant: string): string {
  // Step 1: Normalize and replace [number] with space
  let result = merchant.normalize("NFKC").replace(/\[number\]/g, " ");
  
  // Step 2: Split on whitespace, drop words with "@"
  let words = result.split(/\s+/).filter((w) => !w.includes("@"));
  
  // In the rest, treat "*", "#" and ":" as spaces too (split again)
  words = words.flatMap((w) => w.split(/[*#:]/));
  
  // Remove empty strings
  words = words.filter((w) => w !== "");
  
  // Month names pattern (ignoring case, whole word with optional final ".")
  const monthNames = /^(january?|february?|march?|april?|may|june?|july?|august?|sept(ember)?|october?|november?|december?)\.?$/i;
  
  // Money markers: currency sign, or USD, EUR, GBP, CAD (ignoring case)
  const isMoneyMarker = (w: string): boolean =>
    /\p{Sc}/u.test(w) || /^(usd|eur|gbp|cad)$/i.test(w);
  
  // Check if a word is a month glued to a number
  // DEC25, 25DEC, 1st-style endings included (25thDec)
  const isMonthGlued = (w: string): boolean => {
    // Pattern: month name + number, or number + month name
    // Also includes ordinal-style endings like 25thDec
    const hasOrdinal = /(?:st|nd|rd|th)/i;
    return monthNames.test(w.replace(/\d/g, "")) && /\d/.test(w);
  };
  
  // Step 3: Drop words with digits if certain conditions hold
  const toDrop = new Set<number>();
  
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (!/\d/.test(w)) continue; // Only check words with digits
    
    // a. 3 or more digits
    if ((w.match(/\d/g) || []).length >= 3) {
      toDrop.add(i);
      continue;
    }
    
    // b. two digits with only non-letter, non-digit between them
    if (/\p{Nd}[^\p{L}\p{Nd}]+\p{Nd}/u.test(w)) {
      toDrop.add(i);
      continue;
    }
    
    // c. has a currency sign
    if (/\p{Sc}/u.test(w)) {
      toDrop.add(i);
      continue;
    }
    
    // d. month glued to a number
    if (isMonthGlued(w)) {
      toDrop.add(i);
      continue;
    }
    
    // e. word before or after is a month name or money marker
    if (i > 0 && (monthNames.test(words[i - 1]) || isMoneyMarker(words[i - 1]))) {
      toDrop.add(i);
      continue;
    }
    if (i < words.length - 1 && (monthNames.test(words[i + 1]) || isMoneyMarker(words[i + 1]))) {
      toDrop.add(i);
      continue;
    }
  }
  
  // Drop the words
  words = words.filter((_, i) => !toDrop.has(i));
  
  // Step 4: If words left have more than 3 digits altogether, drop every word with a digit
  const totalDigits = words.reduce((count, w) => count + (w.match(/\d/g) || []).length, 0);
  if (totalDigits > 3) {
    words = words.filter((w) => !/\d/.test(w));
  }
  
  // Join with one space
  const result2 = words.join(" ");
  
  // Return "" if no letter remains
  if (!/\p{L}/u.test(result2)) {
    return "";
  }
  
  return result2;
}
```

Wait, let me check the test cases to verify:

- "Corner Market" -> "Corner Market" (no digits, kept)
- "7-Eleven" -> "7-Eleven" (only 1 digit, kept)
- "Store #482 Main" -> "Store Main" (# splits, 482 has 3 digits, dropped)
- "Shop [number]" -> "Shop" ([number] replaced with space, so "Shop " -> "Shop")
- "Shop 4821" -> "Shop" (4821 has 4 digits, dropped)
- "Card 12 34 ending" -> "Card ending" (12 and 34 each have 2 digits, but... let me check)

Wait, for "Card 12 34 ending":
- After step 2: ["Card", "12", "34", "ending"]
- For "12": 2 digits, not 3+, no currency sign, not month glued. Check neighbors: "Card" is not a month/money, "34" is not a month/money. So "12" is not dropped by step 3.
- For "34": same logic, not dropped by step 3.
- After step 3: ["Card", "12", "34", "ending"]
- Total digits: 2 + 2 = 4 > 3, so drop all words with digits
- Result: "Card ending" ✓

- "Cafe 555.0199 x" -> "Cafe x"
  - "555.0199": has 3+ digits (actually 6), dropped by rule a
  - Result: "Cafe x" ✓

- "PAYPAL *$5.99" -> "PAYPAL"
  - After splitting on [*#:]: ["PAYPAL", "", "$5.99"]
  - Wait, "*" splits, so "*$5.99" becomes ["", "$5.99"]
  - After filtering empty: ["PAYPAL", "$5.99"]
  - "$5.99" has currency sign, dropped by rule c
  - Result: "PAYPAL" ✓

- "Shop $5" -> "Shop"
  - "$5" has currency sign, dropped
  - Result: "Shop" ✓

- "Shop 5.99" -> "Shop"
  - "5.99": has digits with non-letter, non-digit between (5.99 matches /\p{Nd}[^\p{L}\p{Nd}]+\p{Nd}/u), dropped by rule b
  - Result: "Shop" ✓

- "Shop $ 25 now" -> "Shop $ now"
  - After splitting on [*#:]: ["Shop", "$", "25", "now"]
  - "$": has currency sign, but no digits, so not checked in step 3
  - "25": 2 digits, not 3+. No currency sign. Not month glued. Check neighbors: "$" has currency sign (money marker), so "25" is dropped by rule e
  - Result: "Shop $ now" ✓

- "Shop USD 25" -> "Shop USD"
  - "USD": money marker (isMoneyMarker matches)
  - "25": 2 digits. Check neighbors: "USD" is a money marker, so "25" is dropped by rule e
  - Result: "Shop USD" ✓

-

### Tool write_function

```
{"marker":"lookup-query","code":"/**\n * The text to send for a cleaned merchant name, with amounts, dates and account numbers inside the\n * name taken out. A \"digit\" is any /\\p{Nd}/u character. In order:\n * 1. merchant.normalize(\"NFKC\"); replace every \"[number]\" with a space.\n * 2. Split on whitespace and drop words that contain \"@\". In the rest, treat \"*\", \"#\" and \":\" as\n *    spaces too (split again).\n * 3. Drop a word that has a digit if any of these holds (check neighbors in the list from step 2,\n *    before anything is dropped by this step):\n *    a. it has 3 or more digits;\n *    b. two of its digits have only non-letter, non-digit characters between them\n *       (/\\p{Nd}[^\\p{L}\\p{Nd}]+\\p{Nd}/u): 5.99, 12/25, 12_34;\n *    c. it has a currency sign (/\\p{Sc}/u);\n *    d. it is a month glued to a number: DEC25, 25DEC, 1st-style endings included (25thDec);\n *    e. the word before or after it is a month name or a money marker (has a currency sign, or is\n *       USD, EUR, GBP or CAD, ignoring case).\n *    Month names, ignoring case, the whole word with an optional final \".\": jan(uary), feb(ruary),\n *    mar(ch), apr(il), may, jun(e), jul(y), aug(ust), sep, sept(ember), oct(ober), nov(ember),\n *    dec(ember). So \"Market\" is not a month.\n * 4. If the words left hold more than 3 digits altogether, drop every word that has a digit.\n * Words without digits are kept. Join with one space. Returns \"\" if the result has no letter\n * (/\\p{L}/u).\n */\nexport function lookupQuery(merchant: string): string {\n  // Step 1: Normalize and replace [number] with space\n  let text = merchant.normalize(\"NFKC\").replace(/\\[number\\]/g, \" \");\n\n  // Step 2: Split on whitespace, drop words with \"@\", then split on *, #, :\n  const words = text\n    .split(/\\s+/)\n    .filter((w) => !w.includes(\"@\"))\n    .flatMap((w) => w.split(/[*#:]/))\n    .filter((w) => w !== \"\");\n\n  // Helpers for step 3\n  const monthNames = /^(january?|february?|march?|april?|may|june?|july?|august?|sept(ember)?|october?|november?|december?)\\.?$/i;\n  const isMoneyMarker = (w: string): boolean =>\n    /\\p{Sc}/u.test(w) || /^(usd|eur|gbp|cad)$/i.test(w);\n\n  const isMonthGlued = (w: string): boolean =>\n    monthNames.test(w.replace(/\\p{Nd}/gu, \"\")) && /\\p{Nd}/u.test(w);\n\n  // Step 3: Drop words with digits if conditions hold\n  const toDrop = new Set<number>();\n  for (let i = 0; i < words.length; i++) {\n    const w = words[i];\n    if (!/\\p{Nd}/u.test(w)) continue;\n\n    // a. 3 or more digits\n    if ((w.match(/\\p{Nd}/gu) || []).length >= 3) {\n      toDrop.add(i);\n      continue;\n    }\n\n    // b. two digits with only non-letter, non-digit between them\n    if (/\\p{Nd}[^\\p{L}\\p{Nd}]+\\p{Nd}/u.test(w)) {\n      toDrop.add(i);\n      continue;\n    }\n\n    // c. currency sign\n    if (/\\p{Sc}/u.test(w)) {\n      toDrop.add(i);\n      continue;\n    }\n\n    // d. month glued to a number\n    if (isMonthGlued(w)) {\n      toDrop.add(i);\n      continue;\n    }\n\n    // e. neighbor is month name or money marker\n    if (i > 0 && (monthNames.test(words[i - 1]) || isMoneyMarker(words[i - 1]))) {\n      toDrop.add(i);\n      continue;\n    }\n    if (i < words.length - 1 && (monthNames.test(words[i + 1]) || isMoneyMarker(words[i + 1]))) {\n      toDrop.add(i);\n      continue;\n    }\n  }\n\n  words = words.filter((_, i) => !toDrop.has(i));\n\n  // Step 4: If more than 3 digits total, drop every word with a digit\n  const totalDigits = words.reduce(\n    (count, w) => count + (w.match(/\\p{Nd}/gu) || []).length,\n    0,\n  );\n  if (totalDigits > 3) {\n    words = words.filter((w) => !/\\p{Nd}/u.test(w));\n  }\n\n  // Join and check for letters\n  const result = words.join(\" \");\n  if (!/\\p{L}/u.test(result)) {\n    return \"\";\n  }\n  return result;\n}"}
```

→

```
OK: wrote 100 lines between the lookup-query markers; all functions written
```

## Stopped: every marker written
