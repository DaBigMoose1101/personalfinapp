target: packages/shared/src/email-text.ts
markers: mask-links, mask-email-numbers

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

    // Check for scheme://
    const schemeMatch = token.match(
      /(?<![A-Za-z0-9+.-])[A-Za-z0-9+.-]+:\/\//,
    );
    if (schemeMatch) {
      return token.slice(0, schemeMatch.index) + "[link]";
    }

    // Check for www., mailto:, tel: (case insensitive)
    const prefixMatch = token.match(
      /(?<![\p{L}\p{N}])((?:www|mailto|tel):.{1,})/iu,
    );
    if (prefixMatch) {
      return token.slice(0, prefixMatch.index) + "[link]";
    }

    // Check for bare domain followed by /, ?, or # (optionally with port)
    const domainMatch = token.match(
      /(?<![\p{L}\p{M}\p{N}_.-])([\p{L}\p{M}\p{N}_.-]+)(\/|\?|#|$)/gu,
    );
    if (domainMatch) {
      const match = domainMatch[0];
      const domainPart = match.replace(/\/|\?|#/, "");
      const labels = domainPart.split(".");

      // Require at least 2 labels, last label 2+ letters, and non-empty label before last
      if (
        labels.length >= 2 &&
        /\p{L}{2,}/u.test(labels[labels.length - 1]) &&
        labels[labels.length - 2].length > 0
      ) {
        // Find where the last unbroken chain of non-empty labels starts
        let chainStart = labels.length - 1;
        for (let i = labels.length - 1; i >= 1; i--) {
          if (labels[i].length === 0) {
            chainStart = i + 1;
            break;
          }
        }
        const domainStartIndex =
          token.indexOf(labels.slice(chainStart).join("."));
        if (domainStartIndex !== -1) {
          return token.slice(0, domainStartIndex) + "[link]";
        }
      }
    }

    return token;
  }).join("");
}
// FACTORY:END mask-links

// FACTORY:BEGIN mask-email-numbers
/**
 * Step 3: eight or more decimal digits (\p{Nd}), perhaps split by single spaces or hyphens,
 * become "[number]", except whole dates. For each match of /\p{Nd}(?:[ -]?\p{Nd})+/gu (a "run"):
 * split the run on whole dates, keeping them (String.split with one capturing group). A whole
 * date is YYYY-MM-DD or MM-DD-YYYY in ASCII digits, year 19xx or 20xx, month 01-12, day 01-31,
 * preceded by the start of the run or a space and followed by the end of the run or a space.
 * The dates stay as they are; in each other piece, replace
 * /\p{Nd}(?:[ -]?\p{Nd}){7,}/gu with "[number]".
 * So "2026-12-30", "12-30-2026" and "2026-12-30 14:05" stay, "12345678" and "1234-5678" become
 * "[number]", and "1234567" stays.
 */
export function maskEmailNumbers(text: string): string {
  // Date pattern: YYYY-MM-DD or MM-DD-YYYY
  // Year 19xx or 20xx, month 01-12, day 01-31
  const datePattern =
    /(?:19|20)\d{2}-((?:0[1-9]|1[0-2]))-((?:0[1-9]|[12]\d|3[01]))|((?:0[1-9]|1[0-2]))-((?:0[1-9]|[12]\d|3[01]))-(?:19|20)\d{2}/;

  return text.replace(/\p{Nd}(?:[ -]?\p{Nd})+/gu, (run) => {
    // Try to split on whole dates
    // A whole date is preceded by start of run or space, followed by end of run or space
    const parts = run.split(
      /(?:(?<=^)|(?<= ))(?:(?:19|20)\d{2}-((?:0[1-9]|1[0-2]))-((?:0[1-9]|[12]\d|3[01]))|((?:0[1-9]|1[0-2]))-((?:0[1-9]|[12]\d|3[01]))-(?:19|20)\d{2})(?=$| )/u,
    );

    // If split produced more than one part, dates were found
    if (parts.length > 1) {
      return parts
        .map((part) => {
          // Check if this part is a date (it matched the capture groups)
          if (
            datePattern.test(part) &&
            (part.startsWith("19") ||
              part.startsWith("20") ||
              /^\d{2}-\d{2}-\d{4}$/.test(part))
          ) {
            return part;
          }
          // Replace 8+ digit sequences with [number]
          return part.replace(/\p{Nd}(?:[ -]?\p{Nd}){7,}/gu, "[number]");
        })
        .join("");
    }

    // No dates found, just replace 8+ digit sequences
    return run.replace(/\p{Nd}(?:[ -]?\p{Nd}){7,}/gu, "[number]");
  });
}
// FACTORY:END mask-email-numbers
```

## Failures, diagnosis and fixes
```
'go to www.shop.example today' -> got 'go to www.shop.[link] today', expected 'go to [link] today'
'open shop.example/orders/1' -> got 'open shop.[link]', expected 'open [link]'
'Amazon.com' -> got 'Amazon.[link]', expected unchanged
'me@shop.example' -> got 'me@shop.[link]', expected unchanged
'2026-12-30' -> TypeError: Cannot read properties of undefined (reading 'replace')
```
maskLinks:
1. The www/mailto/tel pattern wrongly requires ":" after "www". Use /(?<![\p{L}\p{N}])(?:www\.|mailto:|tel:)(?=.)/iu. "Tel: 555" is safe because a token has no space, so "Tel:" has nothing after it.
2. The domain check accepts "$" after the run: it must require "/", "?" or "#" after the run, optionally with a port: /(?<![\p{L}\p{M}\p{N}_.-])[\p{L}\p{M}\p{N}_.-]+(?=(?::\d{1,5})?[\/?#])/gu. Loop over ALL matches (token.matchAll), in order, and take the first that is a domain.
3. A run is a domain when, split on ".", its last label is 2+ letters only (/^\p{L}{2,}$/u) and the label before it is non-empty. The link starts at the START of the whole unbroken chain of non-empty labels that ends with the last label: walk labels from the end backwards while non-empty; the start index is match.index plus the length of the labels before the chain (each plus 1 for its "."). So "shop.example/orders" masks from "shop", and "sub.shop.co.uk/x" from "sub". Never use token.indexOf to find it.
4. Take the EARLIEST start among the three kinds (scheme, prefix, domain), not the first kind that matches.
maskEmailNumbers:
5. The split regex has four capturing groups, so undefined entries appear. Use exactly ONE capturing group around the whole date and non-capturing groups inside: /(?<![^ ])((?:19|20)[0-9]{2}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12][0-9]|3[01])|(?:0[1-9]|1[0-2])-(?:0[1-9]|[12][0-9]|3[01])-(?:19|20)[0-9]{2})(?![^ ])/. Then parts.map((part, i) => i % 2 === 1 ? part : part.replace(/\p{Nd}(?:[ -]?\p{Nd}){7,}/gu, "[number]")).join(""). Nothing else is needed.

## Context


## Tests
packages/shared/src/email-text.test.ts

## Constraints
Use only the file's existing imports. Don't add module-level functions, exports or imports (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess. Keep the doc comment above the function.

Do not deliberate at length; apply the numbered fixes and call write_function.
