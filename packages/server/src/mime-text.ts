// Turns the parts of one email into text. Pure functions: nothing here opens a connection or
// requests an address found in a message.
import { convert } from "html-to-text";

/** One node of a message's structure, as imapflow's bodyStructure gives it. */
export type MimeNode = {
  /** The IMAP section, such as "1.2". Absent on the root. */
  part?: string;
  /** Lowercase, such as "text/plain" or "multipart/mixed". */
  type: string;
  parameters?: Record<string, string>;
  /** Content-Transfer-Encoding, lowercase. */
  encoding?: string;
  /** Size in bytes as sent. */
  size?: number;
  disposition?: string;
  dispositionParameters?: Record<string, string>;
  childNodes?: MimeNode[];
};

/** A part to fetch. `fallback` is the plain text to use when `html` gives no text. */
export type PlannedPart = {
  section: string;
  html: boolean;
  charset: string;
  encoding: string;
  size: number;
  fallback: PlannedPart | null;
};

export const MAX_PARTS = 10;
export const MAX_DEPTH = 20;
export const MAX_BODY_BYTES = 512 * 1024;
/** HTML past this many "<" is left out: the HTML parser slows down quadratically with nesting. */
export const MAX_HTML_TAGS = 20_000;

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

      return { parts: chosen.parts, attachments: branches.reduce((s, b) => s + b.attachments, 0), cut: chosen.cut };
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
  const encodingLower = encoding.toLowerCase();

  let latin1: string;
  if (encodingLower === "base64") {
    latin1 = bytes.toString("latin1");
    // Decode base64, ignoring line breaks (Buffer.from does this automatically)
    const decoded = Buffer.from(latin1, "base64");
    latin1 = decoded.toString("latin1");
  } else if (encodingLower === "quoted-printable") {
    // Remove soft line breaks: = followed by optional spaces/tabs then \r\n or \n
    latin1 = bytes.toString("latin1");
    // Process character by character to handle cut input safely
    let result = "";
    let i = 0;
    while (i < latin1.length) {
      if (latin1[i] === "=") {
        // Check for soft line break: = followed by optional spaces/tabs then \r\n or \n
        let j = i + 1;
        while (j < latin1.length && (latin1[j] === " " || latin1[j] === "\t")) {
          j++;
        }
        if (j < latin1.length && latin1[j] === "\r" && j + 1 < latin1.length && latin1[j + 1] === "\n") {
          i = j + 2;
          continue;
        }
        if (j < latin1.length && latin1[j] === "\n") {
          i = j + 1;
          continue;
        }
        // Check for =XX (two hex digits directly after '=')
        if (i + 2 < latin1.length) {
          const hex = latin1.substring(i + 1, i + 3);
          if (/^[0-9a-fA-F]{2}$/.test(hex)) {
            result += String.fromCharCode(parseInt(hex, 16));
            i += 3;
            continue;
          }
        }
        // Keep "=" as is
        result += "=";
        i++;
      } else {
        result += latin1[i];
        i++;
      }
    }
    latin1 = result;
  } else {
    // Every other encoding leaves the bytes
    latin1 = bytes.toString("latin1");
  }

  // Decode with TextDecoder(charset), falling back to utf-8 on RangeError
  try {
    const decoder = new TextDecoder(charset);
    const decoded = Buffer.from(latin1, "latin1");
    return decoder.decode(decoded);
  } catch (e) {
    if (e instanceof RangeError) {
      const decoder = new TextDecoder("utf-8");
      const decoded = Buffer.from(latin1, "latin1");
      return decoder.decode(decoded);
    }
    throw e;
  }
}
// FACTORY:END decode-bytes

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
// FACTORY:END html-to-plain
