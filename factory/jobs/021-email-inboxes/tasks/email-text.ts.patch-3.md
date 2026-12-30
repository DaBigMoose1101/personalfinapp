target: packages/shared/src/email-text.ts
markers: mask-links

## Current code

```ts
// FACTORY:BEGIN mask-links
/**
 * Step 2: link addresses become "[link]". Work token by token, where a token is a maximal run
 * of characters that are not whitespace, "<", ">" or '"' (text.replace(/[^\s<>"]+/g, ...)).
 * In a token, find the earliest index where a link starts; the token from there to its end
 * becomes "[link]" and what is before stays. A link starts at:
 * a) a scheme followed by "://": /(?<![A-Za-z0-9+.-])[A-Za-z0-9+.-]+:\/\//
 * b) "www.", "mailto:" or "tel:" (any case), not preceded by a letter or digit (\p{L} \p{N})
 *    and followed by at least one more character;
 * c) a bare domain directly followed by "/", "?" or "#", optionally with a port (":" and 1 to
 *    5 digits) in between. To find it, take each maximal run of [\p{L}\p{M}\p{N}_.-] (use the
 *    lookbehind (?<![\p{L}\p{M}\p{N}_.-]) so the scan stays linear), check what follows the run,
 *    split the run on ".", and require a last label of 2 or more letters (\p{L}) with a
 *    non-empty label before it. The link starts where the run's last unbroken chain of
 *    non-empty labels starts.
 * "Total $12.00<https://a.co/x>" gives "Total $12.00<[link]>". "Amazon.com", "and/or",
 * "$12.00/month", "Tel: 555" and "Hotel:Ritz" stay as they are. Never a regular expression with
 * nested quantifiers that can backtrack: the input can be 512 KiB.
 */
export function maskLinks(text: string): string {
  // Split into tokens: maximal runs of non-whitespace, <, >, "
  const tokens = text.split(/([^\s<>"]+)/g);

  return tokens.map((token) => {
    if (!token) return token;

    // Find the earliest link start among all three kinds
    let earliestIndex: number | null = null;

    // Check for scheme://
    const schemeMatch = token.match(
      /(?<![A-Za-z0-9+.-])[A-Za-z0-9+.-]+:\/\//,
    );
    if (schemeMatch && schemeMatch.index !== undefined) {
      if (earliestIndex === null || schemeMatch.index < earliestIndex) {
        earliestIndex = schemeMatch.index;
      }
    }

    // Check for www., mailto:, tel: (case insensitive)
    const prefixMatch = token.match(
      /(?<![\p{L}\p{N}])(?:www\.|mailto:|tel:)(?=.)/iu,
    );
    if (prefixMatch && prefixMatch.index !== undefined) {
      if (earliestIndex === null || prefixMatch.index < earliestIndex) {
        earliestIndex = prefixMatch.index;
      }
    }

    // Check for bare domain followed by /, ?, or # (optionally with port)
    const domainRegex =
      /(?<![\p{L}\p{M}\p{N}_.-])[\p{L}\p{M}\p{N}_.-]+(?=(?::\d{1,5})?[\/?#])/gu;
    for (const domainMatch of token.matchAll(domainRegex)) {
      const match = domainMatch[0];
      const matchIndex = domainMatch.index!;
      const labels = match.split(".");

      // Require at least 2 labels, last label 2+ letters only, and non-empty label before last
      if (
        labels.length >= 2 &&
        /^\p{L}{2,}$/u.test(labels[labels.length - 1]) &&
        labels[labels.length - 2].length > 0
      ) {
        // Find where the last unbroken chain of non-empty labels starts
        let chainStart = labels.length - 1;
        while (chainStart > 0 && (labels[chainStart - 1] ?? "").length > 0) chainStart--;
        const domainStartIndex =
          matchIndex + labels.slice(0, chainStart).reduce((sum, label) => sum + label.length + 1, 0);
        if (earliestIndex === null || domainStartIndex < earliestIndex) {
          earliestIndex = domainStartIndex;
        }
      }
    }

    if (earliestIndex !== null) {
      return token.slice(0, earliestIndex) + "[link]";
    }

    return token;
  }).join("");
}
// FACTORY:END mask-links
```

## Failures, diagnosis and fixes
Type check errors (the tests pass except as noted; change no behavior):
```
packages/shared/src/email-text.ts(100,29): error TS2345: Argument of type 'string | undefined' is not assignable to parameter of type 'string'.
    > /^\p{L}{2,}$/u.test(labels[labels.length - 1]) &&
packages/shared/src/email-text.ts(101,9): error TS2532: Object is possibly 'undefined'.
    > labels[labels.length - 2].length > 0
```
1. With noUncheckedIndexedAccess, use `(labels[i] ?? "")`.

## Context


## Tests
npm test runs tsc first.

## Constraints
Use only the file's existing imports. Don't add module-level functions, exports or imports (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess. Keep the doc comment above the function.

Do not deliberate at length; apply the numbered fixes and call write_function.
