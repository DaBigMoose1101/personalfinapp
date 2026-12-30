# patch mime-text.round-1

target: packages/server/src/mime-text.ts
markers: plan-body, decode-bytes, html-to-plain

## Turn 1 (tool_calls)

### Thinking

The user wants me to fix three functions in `packages/server/src/mime-text.ts`:
1. `plan-body`
2. `decode-bytes`
3. `html-to-plain`

Let's look at the fixes:

**plan-body:**
1. In the "other multipart" loop, remove `if (parts.length >= MAX) { cut = true; break; }` so every child is walked and its attachments counted.
2. In that loop, set `cut = true` when `res.parts.length > remaining` (remaining = MAX - parts.length, never below 0), or `res.cut`.
3. In multipart/alternative, attach the fallback to the first part of `chosen.parts` whose `html` is true, not to `chosen.parts[0]`.

Let's look at the current "other multipart" loop:
```ts
    for (const child of children) {
      if (parts.length >= MAX) { cut = true; break; }
      const res = walk(child, depth + 1);
      const remaining = MAX - parts.length;
      parts.push(...res.parts.slice(0, remaining));
      totalAttachments += res.attachments;
      if (res.cut) cut = true;
    }
```

Fix 1 & 2:
```ts
    for (const child of children) {
      const res = walk(child, depth + 1);
      const remaining = MAX - parts.length;
      if (remaining > 0) {
        parts.push(...res.parts.slice(0, remaining));
      }
      totalAttachments += res.attachments;
      if (res.parts.length > remaining || res.cut) cut = true;
    }
```
Wait, the instruction says: "set `cut = true` when `res.parts.length > remaining` (remaining = MAX - parts.length, never below 0), or `res.cut`."
So `remaining` is `MAX - parts.length`. If `remaining` is 0, `res.parts.length > remaining` will be true if `res.parts.length > 0`. That makes sense.
Let's adjust:
```ts
    for (const child of children) {
      const res = walk(child, depth + 1);
      const remaining = MAX - parts.length;
      if (remaining > 0) {
        parts.push(...res.parts.slice(0, remaining));
      }
      totalAttachments += res.attachments;
      if (res.parts.length > remaining || res.cut) cut = true;
    }
```
Wait, `remaining` could be negative if `parts.length > MAX`? No, because we stop pushing when `parts.length >= MAX`. Actually, the instruction says "never below 0", so we can just use `Math.max(0, MAX - parts.length)` or check `remaining > 0`.
Let's stick to:
```ts
    for (const child of children) {
      const res = walk(child, depth + 1);
      const remaining = MAX - parts.length;
      if (remaining > 0) {
        parts.push(...res.parts.slice(0, remaining));
      }
      totalAttachments += res.attachments;
      if (res.parts.length > remaining || res.cut) cut = true;
    }
```
Actually, the original code had:
```ts
      if (parts.length >= MAX) { cut = true; break; }
      const res = walk(child, depth + 1);
      const remaining = MAX - parts.length;
      parts.push(...res.parts.slice(0, remaining));
      totalAttachments += res.attachments;
      if (res.cut) cut = true;
```
I will replace it with:
```ts
    for (const child of children) {
      const res = walk(child, depth + 1);
      const remaining = MAX - parts.length;
      if (remaining > 0) {
        parts.push(...res.parts.slice(0, remaining));
      }
      totalAttachments += res.attachments;
      if (res.parts.length > remaining || res.cut) cut = true;
    }
```

Fix 3: In multipart/alternative, attach the fallback to the first part of `chosen.parts` whose `html` is true.
Current:
```ts
      if (fallback) chosen.parts[0]!.fallback = fallback;
```
Fix:
```ts
      if (fallback) {
        const firstHtmlPart = chosen.parts.find((p) => p.html);
        if (firstHtmlPart) firstHtmlPart.fallback = fallback;
      }
```

**decode-bytes:**
4. The two hex digits of =XX must be directly at i + 1 and i + 2. Use `j` (which skips spaces and tabs) only for the soft line break check.
Current:
```ts
        // Check for =XX (two hex digits)
        if (j + 2 <= latin1.length) {
          const hex = latin1.substring(j, j + 2);
          if (/^[0-9a-fA-F]{2}$/.test(hex)) {
            result += String.fromCharCode(parseInt(hex, 16));
            i = j + 2;
            continue;
          }
        }
```
Fix: Check at `i + 1` and `i + 2` directly.
```ts
        // Check for =XX (two hex digits directly after '=')
        if (i + 2 < latin1.length) {
          const hex = latin1.substring(i + 1, i + 3);
          if (/^[0-9a-fA-F]{2}$/.test(hex)) {
            result += String.fromCharCode(parseInt(hex, 16));
            i = i + 3;
            continue;
          }
        }
```
Wait, `i + 2 < latin1.length` means indices `i+1` and `i+2` exist. `substring(i+1, i+3)` gets 2 chars.
Let's verify: if `latin1 = "=3D"`, `i=0`. `i+2 < 3` is true. `substring(1, 3)` is `"3D"`. Correct.
What if `i + 2 === latin1.length`? Then `i+1` and `i+2` exist. `i+2 < latin1.length` would be false. So we need `i + 3 <= latin1.length` or `i + 2 < latin1.length`.
Actually, `i + 2 < latin1.length` means `i+2` is a valid index. So `i+1` and `i+2` are valid. `substring(i+1, i+3)` works.
Let's use `i + 3 <= latin1.length` to be safe, or just `i + 2 < latin1.length`.
Wait, the instruction says "The two hex digits of =XX must be directly at i + 1 and i + 2."
So:
```ts
        if (i + 2 < latin1.length) {
          const hex = latin1.substring(i + 1, i + 3);
          if (/^[0-9a-fA-F]{2}$/.test(hex)) {
            result += String.fromCharCode(parseInt(hex, 16));
            i += 3;
            continue;
          }
        }
```
Actually, `i + 2 < latin1.length` is correct for 0-indexed string length. If length is 3, indices are 0,1,2. `i=0`, `i+2=2 < 3` is true. `substring(1, 3)` gets chars at 1 and 2. Correct.

**html-to-plain:**
5. Before converting, remove every "\uE000" from the html. Pass limits: { maxDepth: 200, ellipsis: "\uE000" }. After converting, if the text contains "\uE000", set cut = true and remove every one, then trim.
Current:
```ts
  // 2. Put a space before every closing cell tag
  html = html.replace(/<\/t[dh]\s*>/gi, " $&");

  // 3. Convert with html-to-text
  const text = convert(html, {
    wordwrap: false,
    limits: { maxDepth: 200 },
    selectors: [
...
  ]);

  return { text: text.trim(), cut };
```
Fix:
```ts
  // 2. Put a space before every closing cell tag
  html = html.replace(/<\/t[dh]\s*>/gi, " $&");

  // Remove any existing \uE000 from input
  html = html.replace(/\uE000/g, "");

  // 3. Convert with html-to-text
  const text = convert(html, {
    wordwrap: false,
    limits: { maxDepth: 200, ellipsis: "\uE000" },
    selectors: [
...
  ]);

  let finalCut = cut;
  if (text.includes("\uE000")) {
   

### Tool write_function

```
{"marker":"plan-body","code":"/**\n * Which parts of a message to fetch, in reading order. Never an attachment or anything inside an\n * attached message.\n *\n * A node's section is node.part, or \"1\" when it has none and is not a multipart (a message that\n * is a single part). The root is at depth 1, its children at depth 2, and so on. A node deeper\n * than MAX_DEPTH is skipped and sets `cut`.\n *\n * A non-multipart node is an ATTACHMENT when disposition is \"attachment\", or its type is\n * \"message/rfc822\", or its type is neither text/plain nor text/html and it has a file name\n * (dispositionParameters.filename or parameters.name). Each counts 1 in `attachments`; its\n * childNodes are never looked at. A text/plain or text/html node that is not an attachment gives\n * one part: { section, html, charset: parameters.charset or \"us-ascii\", encoding: encoding or\n * \"7bit\", size: size or 0, fallback: null }. Any other leaf gives nothing.\n *\n * \"multipart/alternative\": plan every child as a branch (their attachments count and their cut\n * flags hold). Use the LAST branch that contains an HTML part; else the FIRST branch that has\n * any part (plain text). Only the chosen branch's parts are used. When the chosen branch has\n * HTML and some other branch has only plain parts, the first such plain part (of the first such\n * branch) becomes `fallback` of the chosen branch's first HTML part. Branches not chosen do not\n * set `cut`.\n * Other multiparts: the parts of all children, in order.\n *\n * At most MAX_PARTS parts in the result; more are dropped and set `cut`. Every child of every\n * multipart is still walked after the list is full, so later attachments are counted, and `cut`\n * is set only when a text part really is dropped (or a child was cut).\n */\nexport function planBody(root: MimeNode): { parts: PlannedPart[]; attachments: number; cut: boolean } {\n  const MAX = MAX_PARTS;\n\n  const walk = (node: MimeNode, depth: number): { parts: PlannedPart[]; attachments: number; cut: boolean } => {\n    if (depth > MAX_DEPTH) return { parts: [], attachments: 0, cut: true };\n\n    const section = node.part ?? \"1\";\n\n    /* ── leaf ─────────────────────────────────────────────────── */\n    if (!node.type.startsWith(\"multipart/\")) {\n      const isAttach =\n        node.disposition === \"attachment\" ||\n        node.type === \"message/rfc822\" ||\n        (node.type !== \"text/plain\" &&\n         node.type !== \"text/html\" &&\n         (node.dispositionParameters?.filename || node.parameters?.name));\n\n      if (isAttach) return { parts: [], attachments: 1, cut: false };\n\n      if (node.type === \"text/plain\" || node.type === \"text/html\") {\n        const part: PlannedPart = {\n          section,\n          html: node.type === \"text/html\",\n          charset: node.parameters?.charset ?? \"us-ascii\",\n          encoding: node.encoding ?? \"7bit\",\n          size: node.size ?? 0,\n          fallback: null,\n        };\n        return { parts: [part], attachments: 0, cut: false };\n      }\n      return { parts: [], attachments: 0, cut: false };\n    }\n\n    /* ── multipart ────────────────────────────────────────────── */\n    const children = node.childNodes ?? [];\n\n    if (node.type === \"multipart/alternative\") {\n      const branches = children.map((c) => walk(c, depth + 1));\n\n      // last branch with an HTML part\n      let lastHtmlIdx = -1;\n      for (let i = branches.length - 1; i >= 0; i--) {\n        const branch = branches[i]!;\n        if (branch.parts.some((p) => p.html)) { lastHtmlIdx = i; break; }\n      }\n\n      // first branch with any part\n      let firstAnyIdx = -1;\n      for (let i = 0; i < branches.length; i++) {\n        const branch = branches[i]!;\n        if (branch.parts.length > 0) { firstAnyIdx = i; break; }\n      }\n\n      const chosenIdx = lastHtmlIdx >= 0 ? lastHtmlIdx : firstAnyIdx;\n\n      if (chosenIdx < 0) {\n        return {\n          parts: [],\
```

→

```
OK: wrote 134 lines between the plan-body markers; still to write: decode-bytes, html-to-plain
```

### Tool write_function

```
{"marker":"decode-bytes","code":"/**\n * The bytes of a fetched part as text. `encoding` (any case): \"base64\" is decoded with\n * Buffer.from(bytes.toString(\"latin1\"), \"base64\") (which ignores line breaks);\n * \"quoted-printable\": remove soft line breaks (\"=\" then optional spaces or tabs then \"\\r\\n\" or\n * \"\\n\"), turn each \"=XX\" (two hex digits, any case) into that byte, keep any other \"=\" as it is;\n * work on the latin1 string and turn it back with Buffer.from(s, \"latin1\"). Every other encoding\n * leaves the bytes. Then decode with new TextDecoder(charset); a charset TextDecoder does not\n * know (it throws RangeError) falls back to \"utf-8\". Invalid bytes become U+FFFD; never throws.\n * Input cut in the middle of an escape or a character must not throw either.\n */\nexport function decodeBytes(bytes: Buffer, encoding: string, charset: string): string {\n  const encodingLower = encoding.toLowerCase();\n\n  let latin1: string;\n  if (encodingLower === \"base64\") {\n    latin1 = bytes.toString(\"latin1\");\n    // Decode base64, ignoring line breaks (Buffer.from does this automatically)\n    const decoded = Buffer.from(latin1, \"base64\");\n    latin1 = decoded.toString(\"latin1\");\n  } else if (encodingLower === \"quoted-printable\") {\n    // Remove soft line breaks: = followed by optional spaces/tabs then \\r\\n or \\n\n    latin1 = bytes.toString(\"latin1\");\n    // Process character by character to handle cut input safely\n    let result = \"\";\n    let i = 0;\n    while (i < latin1.length) {\n      if (latin1[i] === \"=\") {\n        // Check for soft line break: = followed by optional spaces/tabs then \\r\\n or \\n\n        let j = i + 1;\n        while (j < latin1.length && (latin1[j] === \" \" || latin1[j] === \"\\t\")) {\n          j++;\n        }\n        if (j < latin1.length && latin1[j] === \"\\r\" && j + 1 < latin1.length && latin1[j + 1] === \"\\n\") {\n          i = j + 2;\n          continue;\n        }\n        if (j < latin1.length && latin1[j] === \"\\n\") {\n          i = j + 1;\n          continue;\n        }\n        // Check for =XX (two hex digits directly after '=')\n        if (i + 2 < latin1.length) {\n          const hex = latin1.substring(i + 1, i + 3);\n          if (/^[0-9a-fA-F]{2}$/.test(hex)) {\n            result += String.fromCharCode(parseInt(hex, 16));\n            i += 3;\n            continue;\n          }\n        }\n        // Keep \"=\" as is\n        result += \"=\";\n        i++;\n      } else {\n        result += latin1[i];\n        i++;\n      }\n    }\n    latin1 = result;\n  } else {\n    // Every other encoding leaves the bytes\n    latin1 = bytes.toString(\"latin1\");\n  }\n\n  // Decode with TextDecoder(charset), falling back to utf-8 on RangeError\n  try {\n    const decoder = new TextDecoder(charset);\n    const decoded = Buffer.from(latin1, \"latin1\");\n    return decoder.decode(decoded);\n  } catch (e) {\n    if (e instanceof RangeError) {\n      const decoder = new TextDecoder(\"utf-8\");\n      const decoded = Buffer.from(latin1, \"latin1\");\n      return decoder.decode(decoded);\n    }\n    throw e;\n  }\n}"}
```

→

```
OK: wrote 77 lines between the decode-bytes markers; still to write: html-to-plain
```

### Tool write_function

```
{"marker":"html-to-plain","code":"/**\n * HTML as plain text, with no image, style, script, link address or anything from the head.\n * 1. If the input has more than MAX_HTML_TAGS \"<\" characters, keep only what is before the\n *    (MAX_HTML_TAGS + 1)th and set `cut` (find it with indexOf in a loop).\n * 2. So table cells don't run together, put a space before every closing cell tag:\n *    replace(/<\\/t[dh]\\s*>/gi, \" $&\").\n *    Remove every \"\\uE000\" from the input too: it marks dropped nesting in step 3.\n * 3. convert(html, { wordwrap: false, limits: { maxDepth: 200, ellipsis: \"\\uE000\" },\n *    selectors: [...] }) from\n *    \"html-to-text\" with selectors: \"a\" options { ignoreHref: true }; \"img\", \"script\", \"style\",\n *    \"head\" format \"skip\"; \"h1\" to \"h6\" options { uppercase: false }; \"tr\" format \"block\" with\n *    options { leadingLineBreaks: 1, trailingLineBreaks: 1 }.\n * html-to-text writes the ellipsis where it drops nodes nested too deep: if the output holds\n * \"\\uE000\", set `cut` and remove every one.\n * Returns the converted text trimmed. Heading text keeps its case; \"<a href=x>Shop</a>\" gives\n * \"Shop\"; \"<img src=x alt=y>\" gives nothing; \"<tr><td>Total</td><td>$1.00</td></tr>\" gives a\n * line containing \"Total $1.00\". Requests nothing. Prints nothing.\n */\nexport function htmlToPlain(html: string): { text: string; cut: boolean } {\n  // 1. Count \"<\" characters and truncate if needed\n  let cut = false;\n  let count = 0;\n  let idx = 0;\n  while (true) {\n    const pos = html.indexOf(\"<\", idx);\n    if (pos === -1) break;\n    count++;\n    if (count > MAX_HTML_TAGS) {\n      html = html.slice(0, pos);\n      cut = true;\n      break;\n    }\n    idx = pos + 1;\n  }\n\n  // 2. Put a space before every closing cell tag\n  html = html.replace(/<\\/t[dh]\\s*>/gi, \" $&\");\n\n  // Remove any existing \\uE000 from input\n  html = html.replace(/\\uE000/g, \"\");\n\n  // 3. Convert with html-to-text\n  const text = convert(html, {\n    wordwrap: false,\n    limits: { maxDepth: 200, ellipsis: \"\\uE000\" },\n    selectors: [\n      { selector: \"a\", options: { ignoreHref: true } },\n      { selector: \"img\", format: \"skip\" },\n      { selector: \"script\", format: \"skip\" },\n      { selector: \"style\", format: \"skip\" },\n      { selector: \"head\", format: \"skip\" },\n      { selector: \"h1\", options: { uppercase: false } },\n      { selector: \"h2\", options: { uppercase: false } },\n      { selector: \"h3\", options: { uppercase: false } },\n      { selector: \"h4\", options: { uppercase: false } },\n      { selector: \"h5\", options: { uppercase: false } },\n      { selector: \"h6\", options: { uppercase: false } },\n      { selector: \"tr\", format: \"block\", options: { leadingLineBreaks: 1, trailingLineBreaks: 1 } },\n    ],\n  });\n\n  let finalCut = cut;\n  if (text.includes(\"\\uE000\")) {\n    finalCut = true;\n    text = text.replace(/\\uE000/g, \"\");\n  }\n\n  return { text: text.trim(), cut: finalCut };\n}"}
```

→

```
OK: wrote 69 lines between the html-to-plain markers; all functions written
```

## Stopped: every marker written
