# patch lookup.round-3

target: packages/server/src/lookup.ts
markers: failure-cause

## Turn 1 (tool_calls)

### Thinking

Let me analyze the task:

1. I need to implement the `failureCause` function in `packages/server/src/lookup.ts`
2. The function takes an `unknown` error parameter and returns a string
3. According to the doc comment:
   - If it's an Error with message matching `/^HTTP \d{3}$/`, return that message
   - If it's an Error (or DOMException) with name "TimeoutError", return "timed out"
   - If it's a TypeError, return "could not connect"
   - Otherwise, return "unexpected reply"

Let me first read the file to understand the context and see what imports are available.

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

## Turn 2 (tool_calls)

### Thinking

Now I can see the file. I need to implement the `failureCause` function. Looking at the doc comment:

1. If it's an Error whose message matches `/^HTTP \d{3}$/`, return that message
2. If it's an Error (or DOMException) with name "TimeoutError", return "timed out"
3. If it's a TypeError, return "could not connect"
4. Otherwise, return "unexpected reply"

Let me also check the tests to understand what's expected:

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

## Turn 3 (tool_calls)

### Thinking

Now I understand the tests. Looking at the test cases for `failureCause`:

1. "HTTP 403" - should return "HTTP 403" (the error message matching `/^HTTP \d{3}$/`)
2. "unexpected reply" - should return "unexpected reply" (anything else)
3. "could not connect" - should return "could not connect" (TypeError)
4. "timed out" - should return "timed out" (TimeoutError)

The function needs to:
1. Check if error is an Error with message matching `/^HTTP \d{3}$/` → return the message
2. Check if error is an Error (or DOMException) with name "TimeoutError" → return "timed out"
3. Check if error is a TypeError → return "could not connect"
4. Otherwise → return "unexpected reply"

Let me implement this:

```ts
function failureCause(error: unknown): string {
  if (error instanceof Error && /^HTTP \d{3}$/.test(error.message)) {
    return error.message;
  }
  if ((error instanceof Error || error instanceof DOMException) && error.name === "TimeoutError") {
    return "timed out";
  }
  if (error instanceof TypeError) {
    return "could not connect";
  }
  return "unexpected reply";
}
```

Wait, I need to be careful with the order. The doc says "In order:" which means we should check in that order. Let me also note that `TimeoutError` could be from `AbortSignal.timeout()` which would throw a `TimeoutError` (which is a DOMException in browsers but in Node.js it's just an Error with name "TimeoutError").

Looking at the test:
- Line 150: `await expect(searchService(url, "a", 100)).rejects.toMatchObject({ name: "TimeoutError" });`
- Line 244: `"timed out", () => serve(() => {})]` - this creates a server that doesn't respond, causing a timeout


- Line 243: `"could not connect", async () => new URL("http://127.0.0.1:1/search")]` - this tries to connect to a port that's not listening, causing a TypeError

The logic checks for HTTP errors first, then timeout errors, then connection errors, and finally falls back to a generic message. For the timeout case, I need to handle both DOMException and regular Error instances since Node.js throws a plain Error with name "TimeoutError" when a signal aborts.

### Tool write_function

```
{"marker":"failure-cause","code":"/**\n * A short, safe reason for a failed search, built only from these fixed forms. In order:\n * - an Error whose message matches /^HTTP \\d{3}$/ (searchService's own): that message;\n * - an Error (or DOMException) with name \"TimeoutError\": \"timed out\";\n * - a TypeError (what fetch throws when it can't connect): \"could not connect\";\n * - anything else: \"unexpected reply\".\n */\nfunction failureCause(error: unknown): string {\n  if (error instanceof Error && /^HTTP \\d{3}$/.test(error.message)) {\n    return error.message;\n  }\n  if ((error instanceof Error || error instanceof DOMException) && error.name === \"TimeoutError\") {\n    return \"timed out\";\n  }\n  if (error instanceof TypeError) {\n    return \"could not connect\";\n  }\n  return \"unexpected reply\";\n}"}
```

→

```
OK: wrote 19 lines between the failure-cause markers; all functions written
```

## Stopped: every marker written
