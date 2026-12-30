# implement mime-text

target: packages/server/src/mime-text.ts
markers: plan-body, decode-bytes, html-to-plain

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to understand the existing imports, types, constants, and helpers available.

### Tool read_file

```
{"path":"packages/server/src/mime-text.ts"}
```

→

```
    1  // Turns the parts of one email into text. Pure functions: nothing here opens a connection or
    2  // requests an address found in a message.
    3  import { convert } from "html-to-text";
    4  
    5  /** One node of a message's structure, as imapflow's bodyStructure gives it. */
    6  export type MimeNode = {
    7    /** The IMAP section, such as "1.2". Absent on the root. */
    8    part?: string;
    9    /** Lowercase, such as "text/plain" or "multipart/mixed". */
   10    type: string;
   11    parameters?: Record<string, string>;
   12    /** Content-Transfer-Encoding, lowercase. */
   13    encoding?: string;
   14    /** Size in bytes as sent. */
   15    size?: number;
   16    disposition?: string;
   17    dispositionParameters?: Record<string, string>;
   18    childNodes?: MimeNode[];
   19  };
   20  
   21  /** A part to fetch. `fallback` is the plain text to use when `html` gives no text. */
   22  export type PlannedPart = {
   23    section: string;
   24    html: boolean;
   25    charset: string;
   26    encoding: string;
   27    size: number;
   28    fallback: PlannedPart | null;
   29  };
   30  
   31  export const MAX_PARTS = 10;
   32  export const MAX_DEPTH = 20;
   33  export const MAX_BODY_BYTES = 512 * 1024;
   34  /** HTML past this many "<" is left out: the HTML parser slows down quadratically with nesting. */
   35  export const MAX_HTML_TAGS = 20_000;
   36  
   37  // FACTORY:BEGIN plan-body
   38  /**
   39   * Which parts of a message to fetch, in reading order. Never an attachment or anything inside an
   40   * attached message.
   41   *
   42   * A node's section is node.part, or "1" when it has none and is not a multipart (a message that
   43   * is a single part). The root is at depth 1, its children at depth 2, and so on. A node deeper
   44   * than MAX_DEPTH is skipped and sets `cut`.
   45   *
   46   * A non-multipart node is an ATTACHMENT when disposition is "attachment", or its type is
   47   * "message/rfc822", or its type is neither text/plain nor text/html and it has a file name
   48   * (dispositionParameters.filename or parameters.name). Each counts 1 in `attachments`; its
   49   * childNodes are never looked at. A text/plain or text/html node that is not an attachment gives
   50   * one part: { section, html, charset: parameters.charset or "us-ascii", encoding: encoding or
   51   * "7bit", size: size or 0, fallback: null }. Any other leaf gives nothing.
   52   *
   53   * "multipart/alternative": plan every child as a branch (their attachments count and their cut
   54   * flags hold). Use the LAST branch that contains an HTML part; else the FIRST branch that has
   55   * any part (plain text). Only the chosen branch's parts are used. When the chosen branch has
   56   * HTML and some other branch has only plain parts, the first such plain part (of the first such
   57   * branch) becomes `fallback` of the chosen branch's first HTML part. Branches not chosen do not
   58   * set `cut`.
   59   * Other multiparts: the parts of all children, in order.
   60   *
   61   * At most MAX_PARTS parts in the result; more are dropped and set `cut`.
   62   */
   63  export function planBody(root: MimeNode): { parts: PlannedPart[]; attachments: number; cut: boolean } {
   64    throw new Error("not implemented");
   65  }
   66  // FACTORY:END plan-body
   67  
   68  // FACTORY:BEGIN decode-bytes
   69  /**
   70   * The bytes of a fetched part as text. `encoding` (any case): "base64" is decoded with
   71   * Buffer.from(bytes.toString("latin1"), "base64") (which ignores line breaks);
   72   * "quoted-printable": remove soft line breaks ("=" then optional spaces or tabs then "\r\n" or
   73   * "\n"), turn each "=XX" (two hex digits, any case) into that byte, keep any other "=" as it is;
   74   * work on the latin1 string and turn it back with Buffer.from(s, "latin1"). Every other encoding
   75   * leaves the bytes. Then decode with new TextDecoder(char
```

### Tool read_file

```
{"path":"packages/server/src/mime-text.test.ts"}
```

→

```
    1  import { createServer } from "node:http";
    2  import { describe, expect, it, vi } from "vitest";
    3  import { decodeBytes, htmlToPlain, MAX_HTML_TAGS, planBody, type MimeNode } from "./mime-text.ts";
    4  
    5  const plain = (part?: string, more: Partial<MimeNode> = {}): MimeNode => ({ ...(part ? { part } : {}), type: "text/plain", size: 3, ...more });
    6  const html = (part?: string, more: Partial<MimeNode> = {}): MimeNode => ({ ...plain(part, more), type: "text/html" });
    7  const multi = (kind: string, childNodes: MimeNode[], part?: string): MimeNode => ({ ...(part ? { part } : {}), type: `multipart/${kind}`, childNodes });
    8  const sections = (root: MimeNode) => planBody(root).parts.map((p) => p.section);
    9  
   10  describe("planBody", () => {
   11    it("gives a single-part message section 1 with defaults", () => {
   12      expect(planBody({ type: "text/plain" })).toEqual({
   13        parts: [{ section: "1", html: false, charset: "us-ascii", encoding: "7bit", size: 0, fallback: null }],
   14        attachments: 0, cut: false,
   15      });
   16      expect(planBody(html(undefined, { encoding: "base64", parameters: { charset: "utf-8" }, size: 9 })).parts).toEqual([
   17        { section: "1", html: true, charset: "utf-8", encoding: "base64", size: 9, fallback: null },
   18      ]);
   19    });
   20    it("counts attachments and never plans them or an attached message", () => {
   21      const root = multi("mixed", [
   22        plain("1"),
   23        plain("2", { disposition: "attachment" }),
   24        { part: "3", type: "application/pdf", parameters: { name: "a.pdf" } },
   25        { part: "4", type: "message/rfc822", childNodes: [plain("4")] },
   26        { part: "5", type: "image/png", disposition: "inline", dispositionParameters: { filename: "logo.png" } },
   27        { part: "6", type: "text/calendar" },
   28        { part: "7", type: "application/octet-stream", disposition: "attachment" },
   29        html("8"),
   30      ]);
   31      expect(sections(root)).toEqual(["1", "8"]);
   32      expect(planBody(root).attachments).toBe(5);
   33    });
   34    it("uses the last HTML branch of an alternative, with the plain text to fall back on", () => {
   35      const result = planBody(multi("alternative", [plain("1"), html("2"), html("3")]));
   36      expect(result.parts.map((p) => p.section)).toEqual(["3"]);
   37      expect(result.parts[0]!.fallback).toMatchObject({ section: "1", html: false, fallback: null });
   38      expect(result.cut).toBe(false);
   39    });
   40    it("finds HTML nested in a branch, and takes the first plain branch without HTML", () => {
   41      const nested = planBody(multi("alternative", [plain("1"), multi("related", [html("2.1"), { part: "2.2", type: "image/png" }], "2")]));
   42      expect(nested.parts.map((p) => p.section)).toEqual(["2.1"]);
   43      expect(nested.parts[0]!.fallback?.section).toBe("1");
   44      expect(sections(multi("alternative", [{ part: "1", type: "text/calendar" }, plain("2"), plain("3")]))).toEqual(["2"]);
   45    });
   46    it("joins the parts of other multiparts in order", () => {
   47      expect(sections(multi("mixed", [plain("1"), multi("alternative", [plain("2.1"), html("2.2")], "2"), plain("3")]))).toEqual(["1", "2.2", "3"]);
   48    });
   49    it("takes at most 10 parts", () => {
   50      const result = planBody(multi("mixed", Array.from({ length: 12 }, (_, i) => plain(String(i + 1)))));
   51      expect(result.parts).toHaveLength(10);
   52      expect(result.cut).toBe(true);
   53      expect(planBody(multi("mixed", Array.from({ length: 10 }, (_, i) => plain(String(i + 1))))).cut).toBe(false);
   54    });
   55    it("goes at most 20 levels deep", () => {
   56      const wrap = (levels: number) => {
   57        let node: MimeNode = plain("1");
   58        for (let i = 1; i < levels; i++) node = multi("mixed", [node]);
   59        return node;
   60      };
   61      
```

## Turn 2 (tool_calls)

### Thinking

Now I have a good understanding of the code. Let me analyze each function:

1. **planBody**: This is the most complex function. It needs to:
   - Traverse a MIME tree
   - Skip nodes deeper than MAX_DEPTH (20)
   - Count attachments (disposition="attachment", type="message/rfc822", or non-text types with a filename)
   - For text/plain or text/html nodes that aren't attachments, create PlannedPart entries
   - For multipart/alternative, use the last branch with HTML, or the first branch with any part
   - For multipart/alternative, find fallback (first plain-only branch's first plain part)
   - For other multiparts, collect all children's parts in order
   - Limit to MAX_PARTS (10) parts

2. **decodeBytes**: 
   - Handle base64 decoding using Buffer.from(bytes.toString("latin1"), "base64")
   - Handle quoted-printable: remove soft line breaks, convert =XX to bytes
   - Other encodings: use bytes as-is
   - Then decode with TextDecoder(charset), falling back to utf-8 on RangeError
   - Must not throw on cut input

3. **htmlToPlain**:
   - Count "<" characters, if > MAX_HTML_TAGS, truncate and set cut
   - Replace closing table cell tags with space before them
   - Use html-to-text convert with specific options
   - Trim the result

Let me implement each function:

### planBody

The algorithm:
1. Start with root at depth 1
2. If depth > MAX_DEPTH, return { parts: [], attachments: 0, cut: true }
3. For each node:
   - If it's a non-multipart:
     - Check if it's an attachment
     - If attachment: count it, don't recurse
     - If text/plain or text/html: create a part
     - Otherwise: ignore
   - If it's multipart/mixed or similar:
     - Recurse into all children
   - If it's multipart/alternative:
     - Treat each child as a "branch"
     - For each branch, collect its parts
     - Choose the last branch with HTML, or first branch with any part
     - Set fallback appropriately

Wait, let me re-read the spec more carefully.

For multipart/alternative:
- "plan every child as a branch (their attachments count and their cut flags hold)"
- "Use the LAST branch that contains an HTML part; else the FIRST branch that has any part (plain text)"
- "Only the chosen branch's parts are used"
- "When the chosen branch has HTML and some other branch has only plain parts, the first such plain part (of the first such branch) becomes `fallback` of the chosen branch's first HTML part"
- "Branches not chosen do not set `cut`"

So for multipart/alternative, I need to:
1. Plan each child branch separately
2. Find the last branch that has an HTML part
3. If no HTML branch, use the first branch that has any part
4. Find the first plain-only branch (a branch with only plain parts, no HTML)
5. If the chosen branch has HTML and there's a plain-only branch, set the fallback

Wait, I need to think about this more carefully. Let me look at the test cases.

Test case 3:
```
planBody(multi("alternative", [plain("1"), html("2"), html("3")]))
```
Expected: parts = ["3"], fallback = { section: "1", ... }

So the last HTML branch is html("3"), and the first plain-only branch is plain("1"). The fallback of the first HTML part of the chosen branch (which is part "3") becomes part "1".

Test case 4:
```
planBody(multi("alternative", [plain("1"), multi("related", [html("2.1"), { part: "2.2", type: "image/png" }], "2")]))
```
Expected: parts = ["2.1"], fallback = "1"

So the branches are:
- Branch 1: plain("1") - has a plain part
- Branch 2: multi("related", [...]) - has an HTML part (2.1)

The last branch with HTML is branch 2. The first plain-only branch is branch 1. So fallback of 2.1 is 1.

Another test:
```
sections(multi("alternative", [{ part: "1", type: "text/calendar" }, plain("2"), plain("3")]))
```
Expected: ["2"]

So here, there's no HTML branch. The first branch with any part is branch 2 (plain("2")). Branch 1 is text/calendar which is neither text/plain nor text/html, so it doesn't give a part. So the first branch with any part is branch 2.

Wait, but the spec says "else the FIRST branch that has any part (plain text)". So we're looking for branches that have at least one part (not attachments). In this case:
- Branch 1: text/calendar - not an attachment? Let me check the attachment rules.

A non-multipart node is an ATTACHMENT when:
- disposition is "attachment", or
- its type is "message/rfc822", or
- its type is neither text/plain nor text/html and it has a file name

So text/calendar without a filename is not an attachment. But it's also not text/plain or text/html, so it gives nothing. So branch 1 has no parts.

Branch 2: plain("2") - gives a part.
Branch 3: plain("3") - gives a part.

So the first branch with any part is branch 2. That's the chosen branch.

Now, for the fallback: "When the chosen branch has HTML and some other branch has only plain parts, the first such plain part (of the first such branch) becomes `fallback` of the chosen branch's first HTML part."

In this case, the chosen branch doesn't have HTML, so no fallback is set.

Let me think about the implementation:

```typescript
export function planBody(root: MimeNode): { parts: PlannedPart[]; attachments: number; cut: boolean } {
  const result = planNode(root, 1);
  return result;
}

function planNode(node: MimeNode, depth: number): { parts: PlannedPart[]; attachments: number; cut: boolean } {
  // If depth > MAX_DEPTH, skip and set cut
  if (depth > MAX_DEPTH) {
    return { parts: [], attachments: 0, cut: true };
  }
  
  // Check if it's a non-multipart node
  if (!node.type.startsWith("multipart/")) {
    // Check if it's an attachment
    if (isAttachment(node)) {
      return { parts: [], attachments: 1, cut: false };
    }
    
    // Check if it's text/plain or text/html
    if (node.type === "text/plain" || node.type === "text/html") {
      const section = node.part || "1";
      const part: PlannedPart = {
        section,
        html: node.type === "text/html",
        charset: node.parameters?.charset || "us-ascii",
        encoding: node.encoding || "7bit",
        size: node.size || 0,
        fallback: null,
      };
      return { parts: [part], attachments: 0, cut: false };
    }
    
    // Other leaf gives nothing
    return { parts: [], attachments: 0, cut: false };
  }
  
  // It's a multipart
  const children = node.childNodes || [];
  
  if (node.type === "multipart/alternative") {
    // Plan each child as a branch
    const branches: { parts: PlannedPart[]; attachments: number; cut: boolean }[] = [];
    for (const child of children) {
      branches.push(planNode(child, depth + 1));
    }
    
    // Find the last branch with HTML
    let chosenBranchIndex = -1;
    for (let i = branches.length - 1; i >= 0; i--) {
      if (branches[i].parts.some(p => p.html)) {
        chosenBranchIndex = i;
        break;
      }
    }
    
    // If no HTML branch, find the first branch with any part
    if (chosenBranchIndex === -1) {
      for (let i = 0; i < branches.length; i++) {
        if (branches[i].parts.length > 0) {
          chosenBranchIndex = i;
          break;
        }
      }
    }
    
    // If no branch has any part, return empty
    if (chosenBranchIndex === -1) {
      return { parts: [], attachments: 0, cut: false };
    }
    
    // Find the first plain-only branch (has only plain parts, no HTML)
    let fallbackPart: PlannedPart | null = null;
    for (const branch of branches) {
      if (branch.parts.length > 0 && !branch.parts.some(p => p.html)) {
        fallbackPart = branch.parts[0];
        break;


### Tool read_file

```
{"path":"packages/server/src/mime-text.ts"}
```

→

```
    1  // Turns the parts of one email into text. Pure functions: nothing here opens a connection or
    2  // requests an address found in a message.
    3  import { convert } from "html-to-text";
    4  
    5  /** One node of a message's structure, as imapflow's bodyStructure gives it. */
    6  export type MimeNode = {
    7    /** The IMAP section, such as "1.2". Absent on the root. */
    8    part?: string;
    9    /** Lowercase, such as "text/plain" or "multipart/mixed". */
   10    type: string;
   11    parameters?: Record<string, string>;
   12    /** Content-Transfer-Encoding, lowercase. */
   13    encoding?: string;
   14    /** Size in bytes as sent. */
   15    size?: number;
   16    disposition?: string;
   17    dispositionParameters?: Record<string, string>;
   18    childNodes?: MimeNode[];
   19  };
   20  
   21  /** A part to fetch. `fallback` is the plain text to use when `html` gives no text. */
   22  export type PlannedPart = {
   23    section: string;
   24    html: boolean;
   25    charset: string;
   26    encoding: string;
   27    size: number;
   28    fallback: PlannedPart | null;
   29  };
   30  
   31  export const MAX_PARTS = 10;
   32  export const MAX_DEPTH = 20;
   33  export const MAX_BODY_BYTES = 512 * 1024;
   34  /** HTML past this many "<" is left out: the HTML parser slows down quadratically with nesting. */
   35  export const MAX_HTML_TAGS = 20_000;
   36  
   37  // FACTORY:BEGIN plan-body
   38  /**
   39   * Which parts of a message to fetch, in reading order. Never an attachment or anything inside an
   40   * attached message.
   41   *
   42   * A node's section is node.part, or "1" when it has none and is not a multipart (a message that
   43   * is a single part). The root is at depth 1, its children at depth 2, and so on. A node deeper
   44   * than MAX_DEPTH is skipped and sets `cut`.
   45   *
   46   * A non-multipart node is an ATTACHMENT when disposition is "attachment", or its type is
   47   * "message/rfc822", or its type is neither text/plain nor text/html and it has a file name
   48   * (dispositionParameters.filename or parameters.name). Each counts 1 in `attachments`; its
   49   * childNodes are never looked at. A text/plain or text/html node that is not an attachment gives
   50   * one part: { section, html, charset: parameters.charset or "us-ascii", encoding: encoding or
   51   * "7bit", size: size or 0, fallback: null }. Any other leaf gives nothing.
   52   *
   53   * "multipart/alternative": plan every child as a branch (their attachments count and their cut
   54   * flags hold). Use the LAST branch that contains an HTML part; else the FIRST branch that has
   55   * any part (plain text). Only the chosen branch's parts are used. When the chosen branch has
   56   * HTML and some other branch has only plain parts, the first such plain part (of the first such
   57   * branch) becomes `fallback` of the chosen branch's first HTML part. Branches not chosen do not
   58   * set `cut`.
   59   * Other multiparts: the parts of all children, in order.
   60   *
   61   * At most MAX_PARTS parts in the result; more are dropped and set `cut`.
   62   */
   63  export function planBody(root: MimeNode): { parts: PlannedPart[]; attachments: number; cut: boolean } {
   64    throw new Error("not implemented");
   65  }
   66  // FACTORY:END plan-body
   67  
   68  // FACTORY:BEGIN decode-bytes
   69  /**
   70   * The bytes of a fetched part as text. `encoding` (any case): "base64" is decoded with
   71   * Buffer.from(bytes.toString("latin1"), "base64") (which ignores line breaks);
   72   * "quoted-printable": remove soft line breaks ("=" then optional spaces or tabs then "\r\n" or
   73   * "\n"), turn each "=XX" (two hex digits, any case) into that byte, keep any other "=" as it is;
   74   * work on the latin1 string and turn it back with Buffer.from(s, "latin1"). Every other encoding
   75   * leaves the bytes. Then decode with new TextDecoder(char
```

## Turn 3 (tool_calls)

### Thinking

Now I have a good understanding of the file. Let me implement each function:

1. **planBody**: Complex function that traverses a MIME tree structure. Need to handle:
   - Depth limiting (MAX_DEPTH = 20)
   - Attachment detection
   - multipart/alternative special handling
   - MAX_PARTS limit (10)
   - Fallback logic for plain text when HTML is chosen

2. **decodeBytes**: Decode bytes with various encodings (base64, quoted-printable, etc.) and charsets.

3. **htmlToPlain**: Convert HTML to plain text using html-to-text library.

Let me implement each one:

### planBody

The logic:
- Root is at depth 1
- If depth > MAX_DEPTH, skip and set cut
- For non-multipart nodes:
  - Check if attachment (disposition="attachment", type="message/rfc822", or non-text type with filename)
  - If attachment: count it, don't recurse into childNodes
  - If text/plain or text/html: create a PlannedPart
  - Otherwise: nothing
- For multipart/alternative:
  - Plan each child as a branch
  - Choose last branch with HTML, or first branch with any part
  - Set fallback from first plain-only branch to chosen branch's first HTML part
- For other multiparts: collect all children's parts in order
- Limit to MAX_PARTS parts

Let me trace through the test cases to make sure I understand:

Test 1: Single part message
- `{ type: "text/plain" }` → part "1" (no part field, so use "1"), html: false, charset: "us-ascii", encoding: "7bit", size: 0, fallback: null
- `{ type: "text/html", encoding: "base64", parameters: { charset: "utf-8" }, size: 9 }` → part "1", html: true, charset: "utf-8", encoding: "base64", size: 9, fallback: null

Test 2: Multiple parts with attachments
- plain("1") → part "1"
- plain("2", { disposition: "attachment" }) → attachment
- { part: "3", type: "application/pdf", parameters: { name: "a.pdf" } } → attachment (non-text with filename)
- { part: "4", type: "message/rfc822", ... } → attachment
- { part: "5", type: "image/png", disposition: "inline", dispositionParameters: { filename: "logo.png" } } → attachment (non-text with filename)
- { part: "6", type: "text/calendar" } → not an attachment (no filename), but also not text/plain or text/html, so nothing
- { part: "7", type: "application/octet-stream", disposition: "attachment" } → attachment
- html("8") → part "8"

So sections should be ["1", "8"], attachments = 5. ✓

Test 3: multipart/alternative
- [plain("1"), html("2"), html("3")]
- Branches: [plain("1")], [html("2")], [html("3")]
- Last branch with HTML: branch 2 (html("3"))
- First branch with only plain parts: branch 0 (plain("1"))
- Fallback of html("3")'s first HTML part = plain("1")'s part
- Result: parts = [html("3")], fallback = plain("1")

Test 4: Nested alternative
- [plain("1"), multi("related", [html("2.1"), { part: "2.2", type: "image/png" }], "2")]
- Branch 0: plain("1") → parts = [plain("1")]
- Branch 1: multi("related", ...) → parts = [html("2.1")] (image/png is not text/plain or text/html, no filename, so nothing)
- Last branch with HTML: branch 1
- First branch with only plain parts: branch 0
- Fallback of html("2.1") = plain("1")
- Result: parts = [html("2.1")], fallback = plain("1")

Another test: [text/calendar, plain("2"), plain("3")]
- Branch 0: text/calendar → no parts (not attachment, not text/plain/html)
- Branch 1: plain("2") → parts = [plain("2")]
- Branch 2: plain("3") → parts = [plain("3")]
- Last branch with HTML: none
- First branch with any part: branch 1
- Result: parts = [plain("2")]

Test 5: Other multiparts
- multi("mixed", [plain("1"), multi("alternative", [plain("2.1"), html("2.2")], "2"), plain("3")])
- Branch 0: plain("1") → parts = [plain("1")]
- Branch 1: multi("alternative", ...) → parts = [html("2.2")] (last HTML branch)
- Branch 2: plain("3") → parts = [plain("3")]
- Result: sections = ["1", "2.2", "3"]

Test 6: MAX_PARTS limit
- 12 parts → take first 10, cut = true
- 10 parts → take all 10, cut = false

Test 7: MAX_DEPTH limit
- wrap(20): 20 levels deep, root at depth 1, so deepest is depth 20. Should work.
- wrap(21): 21 levels deep, deepest is depth 21 > MAX_DEPTH. Should cut.

Wait, let me re-read: "A node deeper than MAX_DEPTH is skipped and sets `cut`."

So if a node is at depth > MAX_DEPTH, it's skipped. The root is at depth 1. So:
- wrap(20): The innermost node is at depth 20. 20 is not > 20, so it's not skipped.
- wrap(21): The innermost node is at depth 21. 21 > 20, so it's skipped.

But wait, the test says wrap(21) gives cut: true and parts: []. Let me think again...

wrap(20) creates a nested structure with 20 levels. The root is at depth 1, and the innermost node is at depth 20. Since 20 is not > 20, it's processed. The innermost node is plain("1"), so it gives one part.

wrap(21) creates a nested structure with 21 levels. The root is at depth 1, and the innermost node is at depth 21. Since 21 > 20, it's skipped. But what about the parent? The parent is at depth 20, which is not > 20, so it's processed. But the parent is a multipart with one child (the innermost node at depth 21). Since the child is skipped, the parent has no parts. So the result is parts: [].

But wait, the test says wrap(21) gives cut: true. Let me think about this more carefully...

Actually, I think the cut flag should propagate up. If any node is skipped due to depth, the cut flag should be true.

Let me re-read: "A node deeper than MAX_DEPTH is skipped and sets `cut`."

So when we encounter a node at depth > MAX_DEPTH, we return { parts: [], attachments: 0, cut: true }. This cut flag should propagate up.

For wrap(21):
- depth 1: multi("mixed", [node_at_depth_2])
  - depth 2: multi("mixed", [node_at_depth_3])
    - ...
      - depth 20: multi("mixed", [node_at_depth_21])
        - depth 21: plain("1") → skip, return { parts: [], attachments: 0, cut: true }
      - depth 20: has one child which returned cut: true, so cut = true
    - ...
  - depth 1: has one child which returned cut: true, so cut = true

So the result is { parts: [], attachments: 0, cut: true }. ✓

For wrap(20):
- depth 1: multi("mixed", [node_at_depth_2])
  - ...
    - depth 20: plain("1") → return { parts: [part], attachments: 0, cut: false }
  - depth 19: has one child which returned cut: false, so cut = false
  - ...
- depth 1: has one child which returned cut: false, so cut = false

So the result is { parts: [part], attachments: 0, cut: false }. ✓

Now let me implement planBody:

```typescript
export function planBody(root: MimeNode): { parts: PlannedPart[]; attachments: number; cut: boolean } {
  return planNode(root, 1);
}

function planNode(node: MimeNode, depth: number): { parts: PlannedPart[]; attachments:

### Tool write_function

```
{"marker":"plan-body","code":"export function planBody(root: MimeNode): { parts: PlannedPart[]; attachments: number; cut: boolean } {\n  return planNode(root, 1);\n}\n\nfunction isAttachment(node: MimeNode): boolean {\n  if (node.disposition === \"attachment\") return true;\n  if (node.type === \"message/rfc822\") return true;\n  if (node.type !== \"text/plain\" && node.type !== \"text/html\") {\n    if (node.dispositionParameters?.filename || node.parameters?.name) return true;\n  }\n  return false;\n}\n\nfunction planNode(node: MimeNode, depth: number): { parts: PlannedPart[]; attachments: number; cut: boolean } {\n  if (depth > MAX_DEPTH) {\n    return { parts: [], attachments: 0, cut: true };\n  }\n\n  // Non-multipart node\n  if (!node.type.startsWith(\"multipart/\")) {\n    if (isAttachment(node)) {\n      return { parts: [], attachments: 1, cut: false };\n    }\n    if (node.type === \"text/plain\" || node.type === \"text/html\") {\n      const section = node.part ?? \"1\";\n      return {\n        parts: [{\n          section,\n          html: node.type === \"text/html\",\n          charset: node.parameters?.charset ?? \"us-ascii\",\n          encoding: node.encoding ?? \"7bit\",\n          size: node.size ?? 0,\n          fallback: null,\n        }],\n        attachments: 0,\n        cut: false,\n      };\n    }\n    return { parts: [], attachments: 0, cut: false };\n  }\n\n  // Multipart node\n  const children = node.childNodes ?? [];\n  const isAlternative = node.type === \"multipart/alternative\";\n\n  if (isAlternative) {\n    // Plan every child as a branch\n    const branches: { parts: PlannedPart[]; attachments: number; cut: boolean }[] = [];\n    for (const child of children) {\n      branches.push(planNode(child, depth + 1));\n    }\n\n    // Find the last branch that contains an HTML part\n    let chosenIndex = -1;\n    for (let i = branches.length - 1; i >= 0; i--) {\n      if (branches[i].parts.some(p => p.html)) {\n        chosenIndex = i;\n        break;\n      }\n    }\n\n    // Else the first branch that has any part\n    if (chosenIndex === -1) {\n      for (let i = 0; i < branches.length; i++) {\n        if (branches[i].parts.length > 0) {\n          chosenIndex = i;\n          break;\n        }\n      }\n    }\n\n    // If no branch has parts, return empty with accumulated attachments\n    if (chosenIndex === -1) {\n      let totalAttachments = 0;\n      let cut = false;\n      for (const branch of branches) {\n        totalAttachments += branch.attachments;\n        if (branch.cut) cut = true;\n      }\n      return { parts: [], attachments: totalAttachments, cut };\n    }\n\n    // Find the chosen branch's parts\n    const chosen = branches[chosenIndex];\n    const parts = [...chosen.parts];\n    let totalAttachments = chosen.attachments;\n    let cut = chosen.cut;\n\n    // When the chosen branch has HTML and some other branch has only plain parts,\n    // the first such plain part becomes fallback of the chosen branch's first HTML part\n    if (chosen.parts.some(p => p.html)) {\n      for (const branch of branches) {\n        if (branch.parts.length > 0 && !branch.parts.some(p => p.html)) {\n          const firstPlain = branch.parts[0];\n          // Set fallback on the first HTML part of the chosen branch\n          const htmlPart = parts.find(p => p.html);\n          if (htmlPart) {\n            htmlPart.fallback = firstPlain;\n          }\n          break;\n        }\n      }\n    }\n\n    // Accumulate attachments and cut from all branches (but cut only if chosen branch has it)\n    for (let i = 0; i < branches.length; i++) {\n      if (i !== chosenIndex) {\n        totalAttachments += branches[i].attachments;\n        // Branches not chosen do not set cut\n      }\n    }\n\n    return { parts, attachments: totalAttachments, cut };\n  }\n\n  // Other multiparts: parts of all children in order\n  const allParts: PlannedPart[] = [];\n  let totalAttachments = 0;\n  let cut = false;\n\n  for (co
```

→

```
OK: wrote 28 lines between the plan-body markers; still to write: decode-bytes, html-to-plain
```

### Tool write_function

```
{"marker":"decode-bytes","code":"export function decodeBytes(bytes: Buffer, encoding: string, charset: string): string {\n  const encodingLower = encoding.toLowerCase();\n\n  let latin1: string;\n  if (encodingLower === \"base64\") {\n    latin1 = bytes.toString(\"latin1\");\n    // Decode base64, ignoring line breaks (Buffer.from does this automatically)\n    const decoded = Buffer.from(latin1, \"base64\");\n    latin1 = decoded.toString(\"latin1\");\n  } else if (encodingLower === \"quoted-printable\") {\n    // Remove soft line breaks: = followed by optional spaces/tabs then \\r\\n or \\n\n    latin1 = bytes.toString(\"latin1\");\n    // Process character by character to handle cut input safely\n    let result = \"\";\n    let i = 0;\n    while (i < latin1.length) {\n      if (latin1[i] === \"=\") {\n        // Check for soft line break: = followed by optional spaces/tabs then \\r\\n or \\n\n        let j = i + 1;\n        while (j < latin1.length && (latin1[j] === \" \" || latin1[j] === \"\\t\")) {\n          j++;\n        }\n        if (j < latin1.length && latin1[j] === \"\\r\" && j + 1 < latin1.length && latin1[j + 1] === \"\\n\") {\n          i = j + 2;\n          continue;\n        }\n        if (j < latin1.length && latin1[j] === \"\\n\") {\n          i = j + 1;\n          continue;\n        }\n        // Check for =XX (two hex digits)\n        if (j + 2 <= latin1.length) {\n          const hex = latin1.substring(j, j + 2);\n          if (/^[0-9a-fA-F]{2}$/.test(hex)) {\n            result += String.fromCharCode(parseInt(hex, 16));\n            i = j + 2;\n            continue;\n          }\n        }\n        // Keep \"=\" as is\n        result += \"=\";\n        i++;\n      } else {\n        result += latin1[i];\n        i++;\n      }\n    }\n    latin1 = result;\n  } else {\n    // Every other encoding leaves the bytes\n    latin1 = bytes.toString(\"latin1\");\n  }\n\n  // Decode with TextDecoder(charset), falling back to utf-8 on RangeError\n  try {\n    const decoder = new TextDecoder(charset);\n    const decoded = Buffer.from(latin1, \"latin1\");\n    return decoder.decode(decoded);\n  } catch (e) {\n    if (e instanceof RangeError) {\n      const decoder = new TextDecoder(\"utf-8\");\n      const decoded = Buffer.from(latin1, \"latin1\");\n      return decoder.decode(decoded);\n    }\n    throw e;\n  }\n}"}
```

→

```
OK: wrote 77 lines between the decode-bytes markers; still to write: html-to-plain
```

### Tool write_function

```
{"marker":"html-to-plain","code":"export function htmlToPlain(html: string): { text: string; cut: boolean } {\n  // 1. Count \"<\" characters and truncate if needed\n  let cut = false;\n  let count = 0;\n  let idx = 0;\n  while (true) {\n    const pos = html.indexOf(\"<\", idx);\n    if (pos === -1) break;\n    count++;\n    if (count > MAX_HTML_TAGS) {\n      html = html.slice(0, pos);\n      cut = true;\n      break;\n    }\n    idx = pos + 1;\n  }\n\n  // 2. Put a space before every closing cell tag\n  html = html.replace(/<\\/t[dh]\\s*>/gi, \" $&\");\n\n  // 3. Convert with html-to-text\n  const text = convert(html, {\n    wordwrap: false,\n    limits: { maxDepth: 200 },\n    selectors: [\n      { selector: \"a\", options: { ignoreHref: true } },\n      { selector: \"img\", format: \"skip\" },\n      { selector: \"script\", format: \"skip\" },\n      { selector: \"style\", format: \"skip\" },\n      { selector: \"head\", format: \"skip\" },\n      { selector: \"h1\", options: { uppercase: false } },\n      { selector: \"h2\", options: { uppercase: false } },\n      { selector: \"h3\", options: { uppercase: false } },\n      { selector: \"h4\", options: { uppercase: false } },\n      { selector: \"h5\", options: { uppercase: false } },\n      { selector: \"h6\", options: { uppercase: false } },\n      { selector: \"tr\", format: \"block\", options: { leadingLineBreaks: 1, trailingLineBreaks: 1 } },\n    ],\n  });\n\n  return { text: text.trim(), cut };\n}"}
```

→

```
OK: wrote 56 lines between the html-to-plain markers; all functions written
```

## Stopped: every marker written
