# patch mime-text.round-1-2

target: packages/server/src/mime-text.ts
markers: html-to-plain

## Turn 1 (tool_calls)

### Thinking

The user wants me to fix the `html-to-plain` function in `packages/server/src/mime-text.ts`.
The diagnosis says:
`tsc: error TS2588: Cannot assign to 'text' because it is a constant (tests: TypeError: Assignment to constant variable).`
Fix 1: Declare the converted result with `let text = convert(...)` instead of `const text`. Change nothing else.

Let's look at the current code:
```ts
  // 3. Convert with html-to-text
  const text = convert(html, {
    // ...
  });

  let finalCut = cut;
  if (text.includes("\uE000")) {
    finalCut = true;
    text = text.replace(/\uE000/g, "");
  }
```

The fix is simply changing `const text` to `let text`.

I will call `write_function` with the corrected function.
The marker is `html-to-plain`.
I will keep everything else exactly the same.

Let's construct the new function body.
```ts
/**
 * HTML as plain text, with no image, style, script, link address or anything from the head.
 * 1. If the input has more than MAX_HTML_TAGS "<" characters, keep only what is before the
 *    (MAX_HTML_TAGS + 1)th and set `cut` (find it with indexOf in a loop).
 * 2. So table cells don't run together, put a space before every closing cell tag:
 *    replace(/<\/t[dh]\s*>/gi, " $&").
 *    Remove every "\uE000" from the input too: it marks dropped nesting in step 3.
 * 3. convert(html, { wordwrap: false, limits: { maxDepth: 200, ellipsis: "\uE000" },
 *    selectors: [...] }) from
 *    "html-to-text" with selectors: "a" options { ignoreHref: true }; "img", "script", "style",
 *    "head" format "skip"; "h1" to "h6" options { uppercase: false }; "tr" format "block" with
 *    options { leadingLineBreaks: 1, trailingLineBreaks: 1 }.
 * html-to-text writes the ellipsis where it drops nodes nested too deep: if the output holds
 * "\uE000", set `cut` and remove every one.
 * Returns the converted text trimmed. Heading text keeps its case; "<a href=x>Shop</a>" gives
 * "Shop"; "<img src=x alt=y>" gives nothing; "<tr><td>Total</td><td>$1.00</td></tr>" gives a
 * line containing "Total $1.00". Requests nothing. Prints nothing.
 */
export function htmlToPlain(html: string): { text: string; cut: boolean } {
  // 1. Count "<" characters and truncate if needed
  let cut = false;
  let count = 0;
  let idx = 0;
  while (true) {
    const pos = html.indexOf("<", idx);
    if (pos === -1) break;
    count++;
    if (count > MAX_HTML_TAGS) {
      html = html.slice(0, pos);
      cut = true;
      break;
    }
    idx = pos + 1;
  }

  // 2. Put a space before every closing cell tag
  html = html.replace(/<\/t[dh]\s*>/gi, " $&");

  // Remove any existing \uE000 from input
  html = html.replace(/\uE000/g, "");

  // 3. Convert with html-to-text
  let text = convert(html, {
    wordwrap: false,
    limits: { maxDepth: 200, ellipsis: "\uE000" },
    selectors: [
      { selector: "a", options: { ignoreHref: true } },
      { selector: "img", format: "skip" },
      { selector: "script", format: "skip" },
      { selector: "style", format: "skip" },
      { selector: "head", format: "skip" },
      { selector: "h1", options: { uppercase: false } },
      { selector: "h2", options: { uppercase: false } },
      { selector: "h3", options: { uppercase: false } },
      { selector: "h4", options: { uppercase: false } },
      { selector: "h5", options: { uppercase: false } },
      { selector: "h6", options: { uppercase: false } },
      { selector: "tr", format: "block", options: { leadingLineBreaks: 1, trailingLineBreaks: 1 } },
    ],
  });

  let finalCut = cut;
  if (text.includes("\uE000")) {
    finalCut = true;
    text = text.replace(/\uE000/g, "");
  }

  return { text: text.trim(), cut: finalCut };
}
```

Wait, the instructions say "Change nothing else."
So I will just replace `const text` with `let text`.

Let's verify the exact code to pass to `write_function`.
I'll copy the whole function exactly as requested, just with `let text`.
Everything matches.
Proceeding. 
One minor point: `MAX_HTML_TAGS` and `convert` are used but not imported in the provided snippet, but the constraints say "Use only the file's existing imports." So I assume they are already imported at the top of the file, and I just need to provide the function.

I will call `write_function` now.

### Tool write_function

```
{"marker":"html-to-plain","code":"/**\n * HTML as plain text, with no image, style, script, link address or anything from the head.\n * 1. If the input has more than MAX_HTML_TAGS \"<\" characters, keep only what is before the\n *    (MAX_HTML_TAGS + 1)th and set `cut` (find it with indexOf in a loop).\n * 2. So table cells don't run together, put a space before every closing cell tag:\n *    replace(/<\\/t[dh]\\s*>/gi, \" $&\").\n *    Remove every \"\\uE000\" from the input too: it marks dropped nesting in step 3.\n * 3. convert(html, { wordwrap: false, limits: { maxDepth: 200, ellipsis: \"\\uE000\" },\n *    selectors: [...] }) from\n *    \"html-to-text\" with selectors: \"a\" options { ignoreHref: true }; \"img\", \"script\", \"style\",\n *    \"head\" format \"skip\"; \"h1\" to \"h6\" options { uppercase: false }; \"tr\" format \"block\" with\n *    options { leadingLineBreaks: 1, trailingLineBreaks: 1 }.\n * html-to-text writes the ellipsis where it drops nodes nested too deep: if the output holds\n * \"\\uE000\", set `cut` and remove every one.\n * Returns the converted text trimmed. Heading text keeps its case; \"<a href=x>Shop</a>\" gives\n * \"Shop\"; \"<img src=x alt=y>\" gives nothing; \"<tr><td>Total</td><td>$1.00</td></tr>\" gives a\n * line containing \"Total $1.00\". Requests nothing. Prints nothing.\n */\nexport function htmlToPlain(html: string): { text: string; cut: boolean } {\n  // 1. Count \"<\" characters and truncate if needed\n  let cut = false;\n  let count = 0;\n  let idx = 0;\n  while (true) {\n    const pos = html.indexOf(\"<\", idx);\n    if (pos === -1) break;\n    count++;\n    if (count > MAX_HTML_TAGS) {\n      html = html.slice(0, pos);\n      cut = true;\n      break;\n    }\n    idx = pos + 1;\n  }\n\n  // 2. Put a space before every closing cell tag\n  html = html.replace(/<\\/t[dh]\\s*>/gi, \" $&\");\n\n  // Remove any existing \\uE000 from input\n  html = html.replace(/\\uE000/g, \"\");\n\n  // 3. Convert with html-to-text\n  let text = convert(html, {\n    wordwrap: false,\n    limits: { maxDepth: 200, ellipsis: \"\\uE000\" },\n    selectors: [\n      { selector: \"a\", options: { ignoreHref: true } },\n      { selector: \"img\", format: \"skip\" },\n      { selector: \"script\", format: \"skip\" },\n      { selector: \"style\", format: \"skip\" },\n      { selector: \"head\", format: \"skip\" },\n      { selector: \"h1\", options: { uppercase: false } },\n      { selector: \"h2\", options: { uppercase: false } },\n      { selector: \"h3\", options: { uppercase: false } },\n      { selector: \"h4\", options: { uppercase: false } },\n      { selector: \"h5\", options: { uppercase: false } },\n      { selector: \"h6\", options: { uppercase: false } },\n      { selector: \"tr\", format: \"block\", options: { leadingLineBreaks: 1, trailingLineBreaks: 1 } },\n    ],\n  });\n\n  let finalCut = cut;\n  if (text.includes(\"\\uE000\")) {\n    finalCut = true;\n    text = text.replace(/\\uE000/g, \"\");\n  }\n\n  return { text: text.trim(), cut: finalCut };\n}"}
```

→

```
OK: wrote 69 lines between the html-to-plain markers; all functions written
```

## Stopped: every marker written
