# patch mime-text.ts.patch-1

target: packages/server/src/mime-text.ts
markers: plan-body

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to understand the existing types, constants, and helpers available.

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
   64    return planNode(root, 1);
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
   75   * leaves the bytes. Then decode with new TextDecoder(charset); a ch
```

## Turn 2 (tool_calls)

### Thinking

Now let me read the test file to understand what the expected behavior is:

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

## Turn 3 (tool_calls)

### Thinking

Now I have a clear picture. The test file shows exactly what's expected. Let me analyze the doc comment and tests to write the complete `planBody` function with an internal `walk` (or `planNode`) recursive function.

Key rules from the doc comment:
1. Root is depth 1, children at depth 2, etc. MAX_DEPTH is 20.
2. A node's section is `node.part` or "1" when it has none and is not a multipart.
3. A non-multipart node is an ATTACHMENT when:
   - disposition is "attachment", OR
   - type is "message/rfc822", OR
   - type is neither text/plain nor text/html AND it has a file name (dispositionParameters.filename or parameters.name)
4. Each attachment counts 1 in `attachments`; its childNodes are never looked at.
5. A text/plain or text/html node that is not an attachment gives one part: { section, html, charset: parameters.charset or "us-ascii", encoding: encoding or "7bit", size: size or 0, fallback: null }
6. Any other leaf gives nothing.
7. "multipart/alternative": plan every child as a branch. Use the LAST branch that contains an HTML part; else the FIRST branch that has any part (plain text). Only the chosen branch's parts are used. When the chosen branch has HTML and some other branch has only plain parts, the first such plain part (of the first such branch) becomes `fallback` of the chosen branch's first HTML part. Branches not chosen do not set `cut`.
8. Other multiparts: the parts of all children, in order.
9. At most MAX_PARTS parts in the result; more are dropped and set `cut`.

Let me trace through the tests:

Test 1: Single part message (no part field, type text/plain)
- Root is depth 1, not a multipart, not an attachment (text/plain, no filename)
- Section is "1" (no part field)
- Result: { parts: [{ section: "1", html: false, charset: "us-ascii", encoding: "7bit", size: 0, fallback: null }], attachments: 0, cut: false }

Test 2: Counts attachments
- multipart/mixed with 7 children
- plain("1") - text/plain, no attachment -> part
- plain("2", { disposition: "attachment" }) - attachment
- { part: "3", type: "application/pdf", parameters: { name: "a.pdf" } } - attachment (not text/plain/html, has filename)
- { part: "4", type: "message/rfc822" } - attachment
- { part: "5", type: "image/png", disposition: "inline", dispositionParameters: { filename: "logo.png" } } - attachment (not text/plain/html, has filename)
- { part: "6", type: "text/calendar" } - not attachment (no filename, not text/plain/html... wait, text/calendar is neither text/plain nor text/html, but has no filename. So it's not an attachment and gives nothing.)
- html("8") - text/html, not attachment -> part

So sections should be ["1", "8"] and attachments should be 5. That matches.

Test 3: multipart/alternative with plain("1"), html("2"), html("3")
- Last branch with HTML is html("3")
- First branch with only plain parts is plain("1")
- Result: parts with section "3", fallback from plain("1")
- That matches.

Test 4: multipart/alternative with plain("1"), multipart/related([html("2.1"), image("2.2")], "2")
- Branch 1: plain("1") - no HTML
- Branch 2: multipart/related([html("2.1"), image("2.2")]) - has HTML (html("2.1"))
- Last branch with HTML is branch 2
- First branch with only plain parts is branch 1
- Result: parts from branch 2 with fallback from branch 1
- sections: ["2.1"]
- fallback section: "1"

Test 5: multipart/mixed with plain("1"), multipart/alternative([plain("2.1"), html("2.2")], "2"), plain("3")
- Other multipart, so parts of all children in order
- plain("1") -> part
- multipart/alternative([plain("2.1"), html("2.2")]) -> alternative rules: last HTML branch is html("2.2"), first plain-only is plain("2.1")... wait, but the result is ["1", "2.2", "3"]
- So the alternative's parts are just ["2.2"] (the HTML one)
- plain("3") -> part
- sections: ["1", "2.2", "3"]

Test 6: At most 10 parts
- 12 plain parts in multipart/mixed -> 10 parts, cut: true
- 10 plain parts -> 10 parts, cut: false

Test 7: Depth limit
- wrap(20): 20 levels deep. Root is depth 1, so the leaf is at depth 20. That's within MAX_DEPTH (20). So cut: false, parts: [{ section: "1" }]
- wrap(21): 21 levels. Root depth 1, leaf at depth 21. That's > MAX_DEPTH (20), so cut: true, parts: []
- wrap(5000): same as above.

Now let me write the implementation:

```ts
export function planBody(root: MimeNode): { parts: PlannedPart[]; attachments: number; cut: boolean } {
  const walk = (node: MimeNode, depth: number): { parts: PlannedPart[]; attachments: number; cut: boolean } => {
    // Check depth limit
    if (depth > MAX_DEPTH) {
      return { parts: [], attachments: 0, cut: true };
    }
    
    // Determine section
    const section = node.part ?? "1";
    
    // Check if multipart
    const isMultipart = node.type.startsWith("multipart/");
    
    if (!isMultipart) {
      // Non-multipart node
      // Check if attachment
      const isAttachment = 
        node.disposition === "attachment" ||
        node.type === "message/rfc822" ||
        (node.type !== "text/plain" && node.type !== "text/html" && 
         (node.dispositionParameters?.filename || node.parameters?.name));
      
      if (isAttachment) {
        return { parts: [], attachments: 1, cut: false };
      }
      
      // text/plain or text/html
      if (node.type === "text/plain" || node.type === "text/html") {
        const part: PlannedPart = {
          section,
          html: node.type === "text/html",
          charset: node.parameters?.charset ?? "us-ascii",
          encoding: node.encoding ?? "7bit",
          size: node.size ?? 0,
          fallback: null,
        };
        return { parts: [part], attachments: 0, cut: false };
      }
      
      // Other leaf
      return { parts: [], attachments: 0, cut: false };
    }
    
    // Multipart node
    const children = node.childNodes ?? [];
    
    if (node.type === "multipart/alternative") {
      // Plan every child as a branch
      const branches = children.map(child => walk(child, depth + 1));
      
      // Find the last branch with HTML
      let lastHtmlBranchIndex = -1;
      for (let i = branches.length - 1; i >= 0; i--) {
        if (branches[i].parts.some(p => p.html)) {
          lastHtmlBranchIndex = i;
          break;
        }
      }
      
      // Find the first branch with any part (plain text)
      let firstAnyBranchIndex = -1;
      for (let i = 0; i < branches.length; i++) {
        if (branches[i].parts.length > 0) {
          firstAnyBranchIndex = i;
          break;
        }
      }
      
      const chosenIndex = lastHtmlBranchIndex >= 0 ? lastHtmlBranchIndex : firstAnyBranchIndex;
      
      if (chosenIndex < 0) {
        // No branch has any parts
        const totalAttachments = branches.reduce((sum, b) => sum + b.attachments, 0);
        const cut = branches.some(b => b.cut);
        return { parts: [], attachments: totalAttachments, cut };
      }
      
      const chosenBranch = branches[chosenIndex];
      
      // Find the first plain-only branch (not the chosen one, or if chosen has HTML, find a plain-only one)
      let fallback: PlannedPart | null = null;
      if (chosenBranch.parts.some(p => p.html)) {
        // Find first branch with only plain parts
        for (const branch of branches) {
          if (branch.parts.length > 0 && !branch

### Tool write_function

```
{"marker":"plan-body","code":"// FACTORY:BEGIN plan-body\n/**\n * Which parts of a message to fetch, in reading order. Never an attachment or anything inside an\n * attached message.\n *\n * A node's section is node.part, or \"1\" when it has none and is not a multipart (a message that\n * is a single part). The root is at depth 1, its children at depth 2, and so on. A node deeper\n * than MAX_DEPTH is skipped and sets `cut`.\n *\n * A non-multipart node is an ATTACHMENT when disposition is \"attachment\", or its type is\n * \"message/rfc822\", or its type is neither text/plain nor text/html and it has a file name\n * (dispositionParameters.filename or parameters.name). Each counts 1 in `attachments`; its\n * childNodes are never looked at. A text/plain or text/html node that is not an attachment gives\n * one part: { section, html, charset: parameters.charset or \"us-ascii\", encoding: encoding or\n * \"7bit\", size: size or 0, fallback: null }. Any other leaf gives nothing.\n *\n * \"multipart/alternative\": plan every child as a branch (their attachments count and their cut\n * flags hold). Use the LAST branch that contains an HTML part; else the FIRST branch that has\n * any part (plain text). Only the chosen branch's parts are used. When the chosen branch has\n * HTML and some other branch has only plain parts, the first such plain part (of the first such\n * branch) becomes `fallback` of the chosen branch's first HTML part. Branches not chosen do not\n * set `cut`.\n * Other multiparts: the parts of all children, in order.\n *\n * At most MAX_PARTS parts in the result; more are dropped and set `cut`.\n */\nexport function planBody(root: MimeNode): { parts: PlannedPart[]; attachments: number; cut: boolean } {\n  const MAX = MAX_PARTS;\n\n  const walk = (node: MimeNode, depth: number): { parts: PlannedPart[]; attachments: number; cut: boolean } => {\n    if (depth > MAX_DEPTH) return { parts: [], attachments: 0, cut: true };\n\n    const section = node.part ?? \"1\";\n\n    /* ── leaf ─────────────────────────────────────────────────── */\n    if (!node.type.startsWith(\"multipart/\")) {\n      const isAttach =\n        node.disposition === \"attachment\" ||\n        node.type === \"message/rfc822\" ||\n        (node.type !== \"text/plain\" &&\n         node.type !== \"text/html\" &&\n         (node.dispositionParameters?.filename || node.parameters?.name));\n\n      if (isAttach) return { parts: [], attachments: 1, cut: false };\n\n      if (node.type === \"text/plain\" || node.type === \"text/html\") {\n        const part: PlannedPart = {\n          section,\n          html: node.type === \"text/html\",\n          charset: node.parameters?.charset ?? \"us-ascii\",\n          encoding: node.encoding ?? \"7bit\",\n          size: node.size ?? 0,\n          fallback: null,\n        };\n        return { parts: [part], attachments: 0, cut: false };\n      }\n      return { parts: [], attachments: 0, cut: false };\n    }\n\n    /* ── multipart ────────────────────────────────────────────── */\n    const children = node.childNodes ?? [];\n\n    if (node.type === \"multipart/alternative\") {\n      const branches = children.map((c) => walk(c, depth + 1));\n\n      // last branch with an HTML part\n      let lastHtmlIdx = -1;\n      for (let i = branches.length - 1; i >= 0; i--) {\n        if (branches[i].parts.some((p) => p.html)) { lastHtmlIdx = i; break; }\n      }\n\n      // first branch with any part\n      let firstAnyIdx = -1;\n      for (let i = 0; i < branches.length; i++) {\n        if (branches[i].parts.length > 0) { firstAnyIdx = i; break; }\n      }\n\n      const chosenIdx = lastHtmlIdx >= 0 ? lastHtmlIdx : firstAnyIdx;\n\n      if (chosenIdx < 0) {\n        return {\n          parts: [],\n          attachments: branches.reduce((s, b) => s + b.attachments, 0),\n          cut: branches.some((b) => b.cut),\n        };\n      }\n\n      const chosen = branches[chosenIdx];\n\n      // fallback: first plain-only part of
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 4 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code. Let me rewrite without them.

### Tool write_function

```
{"code":"/**\n * Which parts of a message to fetch, in reading order. Never an attachment or anything inside an\n * attached message.\n *\n * A node's section is node.part, or \"1\" when it has none and is not a multipart (a message that\n * is a single part). The root is at depth 1, its children at depth 2, and so on. A node deeper\n * than MAX_DEPTH is skipped and sets `cut`.\n *\n * A non-multipart node is an ATTACHMENT when disposition is \"attachment\", or its type is\n * \"message/rfc822\", or its type is neither text/plain nor text/html and it has a file name\n * (dispositionParameters.filename or parameters.name). Each counts 1 in `attachments`; its\n * childNodes are never looked at. A text/plain or text/html node that is not an attachment gives\n * one part: { section, html, charset: parameters.charset or \"us-ascii\", encoding: encoding or\n * \"7bit\", size: size or 0, fallback: null }. Any other leaf gives nothing.\n *\n * \"multipart/alternative\": plan every child as a branch (their attachments count and their cut\n * flags hold). Use the LAST branch that contains an HTML part; else the FIRST branch that has\n * any part (plain text). Only the chosen branch's parts are used. When the chosen branch has\n * HTML and some other branch has only plain parts, the first such plain part (of the first such\n * branch) becomes `fallback` of the chosen branch's first HTML part. Branches not chosen do not\n * set `cut`.\n * Other multiparts: the parts of all children, in order.\n *\n * At most MAX_PARTS parts in the result; more are dropped and set `cut`.\n */\nexport function planBody(root: MimeNode): { parts: PlannedPart[]; attachments: number; cut: boolean } {\n  const MAX = MAX_PARTS;\n\n  const walk = (node: MimeNode, depth: number): { parts: PlannedPart[]; attachments: number; cut: boolean } => {\n    if (depth > MAX_DEPTH) return { parts: [], attachments: 0, cut: true };\n\n    const section = node.part ?? \"1\";\n\n    /* ── leaf ─────────────────────────────────────────────────── */\n    if (!node.type.startsWith(\"multipart/\")) {\n      const isAttach =\n        node.disposition === \"attachment\" ||\n        node.type === \"message/rfc822\" ||\n        (node.type !== \"text/plain\" &&\n         node.type !== \"text/html\" &&\n         (node.dispositionParameters?.filename || node.parameters?.name));\n\n      if (isAttach) return { parts: [], attachments: 1, cut: false };\n\n      if (node.type === \"text/plain\" || node.type === \"text/html\") {\n        const part: PlannedPart = {\n          section,\n          html: node.type === \"text/html\",\n          charset: node.parameters?.charset ?? \"us-ascii\",\n          encoding: node.encoding ?? \"7bit\",\n          size: node.size ?? 0,\n          fallback: null,\n        };\n        return { parts: [part], attachments: 0, cut: false };\n      }\n      return { parts: [], attachments: 0, cut: false };\n    }\n\n    /* ── multipart ────────────────────────────────────────────── */\n    const children = node.childNodes ?? [];\n\n    if (node.type === \"multipart/alternative\") {\n      const branches = children.map((c) => walk(c, depth + 1));\n\n      // last branch with an HTML part\n      let lastHtmlIdx = -1;\n      for (let i = branches.length - 1; i >= 0; i--) {\n        if (branches[i].parts.some((p) => p.html)) { lastHtmlIdx = i; break; }\n      }\n\n      // first branch with any part\n      let firstAnyIdx = -1;\n      for (let i = 0; i < branches.length; i++) {\n        if (branches[i].parts.length > 0) { firstAnyIdx = i; break; }\n      }\n\n      const chosenIdx = lastHtmlIdx >= 0 ? lastHtmlIdx : firstAnyIdx;\n\n      if (chosenIdx < 0) {\n        return {\n          parts: [],\n          attachments: branches.reduce((s, b) => s + b.attachments, 0),\n          cut: branches.some((b) => b.cut),\n        };\n      }\n\n      const chosen = branches[chosenIdx];\n\n      // fallback: first plain-only part of the first plain-only branch\n      let fallback:
```

→

```
OK: wrote 126 lines between the plan-body markers; all functions written
```

## Stopped: every marker written
