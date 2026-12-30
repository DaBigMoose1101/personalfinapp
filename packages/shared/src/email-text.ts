// Makes email text safe to hand to an agent. No zod.
// Every function here runs in linear time, and none ever catches an error to return its input.

// FACTORY:BEGIN normalize-email-space
/**
 * Step 1 of cleanEmailText. In order:
 * - "\r\n" and "\r" become "\n";
 * - every other control, format, surrogate, line separator or paragraph separator character
 *   (\p{Cc} \p{Cf} \p{Cs} \p{Zl} \p{Zp}, but NOT "\n") becomes one space each;
 * - each run of whitespace other than "\n" becomes one space;
 * - every line is trimmed (no space just before or after a "\n");
 * - 3 or more "\n" in a row become 2;
 * - the whole result is trimmed.
 * Use regular expressions that cannot backtrack quadratically: collapse the runs first
 * (/[^\S\n]+/g), then remove the single spaces around "\n" (/ ?\n ?/g).
 */
export function normalizeEmailSpace(text: string): string {
  // 1. \r\n and \r become \n
  let result = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");

  // 2. Other control, format, surrogate, line/paragraph separator chars become spaces (but NOT \n)
  result = result.replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/gu, (m) => (m === "\n" ? m : " "));

  // 3. Each run of whitespace other than \n becomes one space
  result = result.replace(/[^\S\n]+/g, " ");

  // 4. Trim every line (no space just before or after a \n)
  result = result.replace(/ ?\n ?/g, "\n");

  // 5. 3 or more \n in a row become 2
  result = result.replace(/\n{3,}/g, "\n\n");

  // 6. Trim the whole result
  result = result.trim();

  return result;
}
// FACTORY:END normalize-email-space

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
        /^\p{L}{2,}$/u.test(labels[labels.length - 1] ?? "") &&
        (labels[labels.length - 2] ?? "").length > 0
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
  return text.replace(/\p{Nd}(?:[ -]?\p{Nd})+/gu, (run) => {
    // Split on whole dates with exactly one capturing group
    const parts = run.split(
      /(?<![^ ])((?:19|20)[0-9]{2}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12][0-9]|3[01])|(?:0[1-9]|1[0-2])-(?:0[1-9]|[12][0-9]|3[01])-(?:19|20)[0-9]{2})(?![^ ])/u,
    );

    // Even parts (0, 2, ...) are non-dates, odd parts (1, 3, ...) are dates
    return parts
      .map((part, i) => (i % 2 === 1 ? part : part.replace(/\p{Nd}(?:[ -]?\p{Nd}){7,}/gu, "[number]")))
      .join("");
  });
}
// FACTORY:END mask-email-numbers

// FACTORY:BEGIN clean-email-text
/**
 * The cleaned text: normalizeEmailSpace, then maskLinks, then maskEmailNumbers, then cut to
 * `max` code points (never splitting a surrogate pair). `truncated` is true only if the cut
 * removed something. No try/catch: a failure throws.
 */
export function cleanEmailText(text: string, max: number): { text: string; truncated: boolean } {
  let result = normalizeEmailSpace(text);
  result = maskLinks(result);
  result = maskEmailNumbers(result);

  // Cut to max code points, never splitting a surrogate pair
  const codePoints = Array.from(result);
  if (codePoints.length > max) {
    return { text: codePoints.slice(0, max).join(""), truncated: true };
  }
  return { text: result, truncated: false };
}
// FACTORY:END clean-email-text

// FACTORY:BEGIN clean-email-line
/** One line: every "\r\n", "\r" or "\n" becomes a space, then cleanEmailText(..., 200).text. */
export function cleanEmailLine(text: string): string {
  // Every \r\n, \r, or \n becomes a space
  const singleLine = text.replace(/\r\n/g, " ").replace(/\r/g, " ").replace(/\n/g, " ");
  return cleanEmailText(singleLine, 200).text;
}
// FACTORY:END clean-email-line
