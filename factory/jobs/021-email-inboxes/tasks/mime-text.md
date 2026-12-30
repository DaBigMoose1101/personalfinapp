target: packages/server/src/mime-text.ts
markers: plan-body, decode-bytes, html-to-plain

## Functions

```ts
// FACTORY:BEGIN plan-body
/**
 * Which parts of a message to fetch, in reading order. Never an attachment or anything inside an
 * attached message.
 *
 * A node's section is node.part, or "1" when it has none and is not a multipart (a message that
 * is a single part). The root is at depth 1, its children at depth 2, and so on. A node deeper
 * than MAX_DEPTH is skipped and sets `cut`.
 *
 * A non-multipart node is an ATTACHMENT when disposition is "attachment", or its type is
 * "message/rfc822", or its type is neither text/plain nor text/html and it has a file name
 * (dispositionParameters.filename or parameters.name). Each counts 1 in `attachments`; its
 * childNodes are never looked at. A text/plain or text/html node that is not an attachment gives
 * one part: { section, html, charset: parameters.charset or "us-ascii", encoding: encoding or
 * "7bit", size: size or 0, fallback: null }. Any other leaf gives nothing.
 *
 * "multipart/alternative": plan every child as a branch (their attachments count and their cut
 * flags hold). Use the LAST branch that contains an HTML part; else the FIRST branch that has
 * any part (plain text). Only the chosen branch's parts are used. When the chosen branch has
 * HTML and some other branch has only plain parts, the first such plain part (of the first such
 * branch) becomes `fallback` of the chosen branch's first HTML part. Branches not chosen do not
 * set `cut`.
 * Other multiparts: the parts of all children, in order.
 *
 * At most MAX_PARTS parts in the result; more are dropped and set `cut`.
 */
export function planBody(root: MimeNode): { parts: PlannedPart[]; attachments: number; cut: boolean } {
  throw new Error("not implemented");
}
// FACTORY:END plan-body

// FACTORY:BEGIN decode-bytes
/**
 * The bytes of a fetched part as text. `encoding` (any case): "base64" is decoded with
 * Buffer.from(bytes.toString("latin1"), "base64") (which ignores line breaks);
 * "quoted-printable": remove soft line breaks ("=" then optional spaces or tabs then "\r\n" or
 * "\n"), turn each "=XX" (two hex digits, any case) into that byte, keep any other "=" as it is;
 * work on the latin1 string and turn it back with Buffer.from(s, "latin1"). Every other encoding
 * leaves the bytes. Then decode with new TextDecoder(charset); a charset TextDecoder does not
 * know (it throws RangeError) falls back to "utf-8". Invalid bytes become U+FFFD; never throws.
 * Input cut in the middle of an escape or a character must not throw either.
 */
export function decodeBytes(bytes: Buffer, encoding: string, charset: string): string {
  throw new Error("not implemented");
}
// FACTORY:END decode-bytes

// FACTORY:BEGIN html-to-plain
/**
 * HTML as plain text, with no image, style, script, link address or anything from the head.
 * 1. If the input has more than MAX_HTML_TAGS "<" characters, keep only what is before the
 *    (MAX_HTML_TAGS + 1)th and set `cut` (find it with indexOf in a loop).
 * 2. So table cells don't run together, put a space before every closing cell tag:
 *    replace(/<\/t[dh]\s*>/gi, " $&").
 * 3. convert(html, { wordwrap: false, limits: { maxDepth: 200 }, selectors: [...] }) from
 *    "html-to-text" with selectors: "a" options { ignoreHref: true }; "img", "script", "style",
 *    "head" format "skip"; "h1" to "h6" options { uppercase: false }; "tr" format "block" with
 *    options { leadingLineBreaks: 1, trailingLineBreaks: 1 }.
 * Returns the converted text trimmed. Heading text keeps its case; "<a href=x>Shop</a>" gives
 * "Shop"; "<img src=x alt=y>" gives nothing; "<tr><td>Total</td><td>$1.00</td></tr>" gives a
 * line containing "Total $1.00". Requests nothing. Prints nothing.
 */
export function htmlToPlain(html: string): { text: string; cut: boolean } {
  throw new Error("not implemented");
}
// FACTORY:END html-to-plain
```

## Context
Types and constants are at the top of packages/server/src/mime-text.ts. `convert` is from "html-to-text" (version 10): convert(html: string, options: { wordwrap: false, limits: { maxDepth: number }, selectors: { selector: string, format?: string, options?: object }[] }): string. Block format options include leadingLineBreaks and trailingLineBreaks; heading options include uppercase; anchor options include ignoreHref.

## Tests
packages/server/src/mime-text.test.ts

## Constraints
Use only the file's existing imports. Don't add functions, exports or imports at module level (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess. No console output. 
