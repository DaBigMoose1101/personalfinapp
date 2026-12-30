target: packages/server/src/mime-text.ts
markers: html-to-plain

## Current code

```ts
// FACTORY:BEGIN html-to-plain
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
  const text = convert(html, {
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
// FACTORY:END html-to-plain
```

## Failures, diagnosis and fixes
tsc: error TS2588: Cannot assign to 'text' because it is a constant (tests: TypeError: Assignment to constant variable).
1. Declare the converted result with `let text = convert(...)` instead of `const text`. Change nothing else.

## Context


## Tests
packages/server/src/mime-text.test.ts

## Constraints
Use only the file's existing imports. Don't add module-level functions, exports or imports (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess. Keep the doc comment above the function.

Do not deliberate at length; apply the numbered fixes and call write_function.
