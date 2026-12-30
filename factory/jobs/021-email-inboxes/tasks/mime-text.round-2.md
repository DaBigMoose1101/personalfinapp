target: packages/server/src/mime-text.ts
markers: plan-body

## Current code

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
 * At most MAX_PARTS parts in the result; more are dropped and set `cut`. Every child of every
 * multipart is still walked after the list is full, so later attachments are counted, and `cut`
 * is set only when a text part really is dropped (or a child was cut).
 */
export function planBody(root: MimeNode): { parts: PlannedPart[]; attachments: number; cut: boolean } {
  const MAX = MAX_PARTS;

  const walk = (node: MimeNode, depth: number): { parts: PlannedPart[]; attachments: number; cut: boolean } => {
    if (depth > MAX_DEPTH) return { parts: [], attachments: 0, cut: true };

    const section = node.part ?? "1";

    /* ── leaf ─────────────────────────────────────────────────── */
    if (!node.type.startsWith("multipart/")) {
      const isAttach =
        node.disposition === "attachment" ||
        node.type === "message/rfc822" ||
        (node.type !== "text/plain" &&
         node.type !== "text/html" &&
         (node.dispositionParameters?.filename || node.parameters?.name));

      if (isAttach) return { parts: [], attachments: 1, cut: false };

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
      return { parts: [], attachments: 0, cut: false };
    }

    /* ── multipart ────────────────────────────────────────────── */
    const children = node.childNodes ?? [];

    if (node.type === "multipart/alternative") {
      const branches = children.map((c) => walk(c, depth + 1));

      // last branch with an HTML part
      let lastHtmlIdx = -1;
      for (let i = branches.length - 1; i >= 0; i--) {
        const branch = branches[i]!;
        if (branch.parts.some((p) => p.html)) { lastHtmlIdx = i; break; }
      }

      // first branch with any part
      let firstAnyIdx = -1;
      for (let i = 0; i < branches.length; i++) {
        const branch = branches[i]!;
        if (branch.parts.length > 0) { firstAnyIdx = i; break; }
      }

      const chosenIdx = lastHtmlIdx >= 0 ? lastHtmlIdx : firstAnyIdx;

      if (chosenIdx < 0) {
        return {
          parts: [],
          attachments: branches.reduce((s, b) => s + b.attachments, 0),
          cut: branches.some((b) => b.cut),
        };
      }

      const chosen = branches[chosenIdx]!;

      // fallback: first plain-only part of the first plain-only branch
      let fallback: PlannedPart | null = null;
      if (chosen.parts.some((p) => p.html)) {
        for (const br of branches) {
          if (
            br.parts.length > 0 &&
            !br.parts.some((p) => p.html)
          ) {
            fallback = br.parts[0] ?? null;
            break;
          }
        }
      }

      if (fallback) {
        const firstHtmlPart = chosen.parts.find((p) => p.html);
        if (firstHtmlPart) firstHtmlPart.fallback = fallback;
      }

      return { parts: chosen.parts, attachments: chosen.attachments, cut: chosen.cut };
    }

    // other multipart – concatenate children
    const parts: PlannedPart[] = [];
    let totalAttachments = 0;
    let cut = false;

    for (const child of children) {
      const res = walk(child, depth + 1);
      const remaining = MAX - parts.length;
      if (remaining > 0) {
        parts.push(...res.parts.slice(0, remaining));
      }
      totalAttachments += res.attachments;
      if (res.parts.length > remaining || res.cut) cut = true;
    }

    return { parts, attachments: totalAttachments, cut };
  };

  return walk(root, 1);
}
// FACTORY:END plan-body
```

## Failures, diagnosis and fixes
In multipart/alternative, when a branch is chosen, the attachments of the other branches are lost.
1. In that final return, use attachments: branches.reduce((s, b) => s + b.attachments, 0). Leave parts and cut as they are. Change nothing else.

## Context


## Tests
packages/server/src/mime-text.test.ts

## Constraints
Use only the file's existing imports. Don't add module-level functions, exports or imports (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess. Keep the doc comment above the function.

Do not deliberate at length; apply the numbered fixes and call write_function.
