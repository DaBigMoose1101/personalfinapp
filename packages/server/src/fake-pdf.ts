// Small PDFs built in code for tests.

/** Text at (x, y) points from the bottom left, in 10 point Helvetica. */
export type Text = [x: number, y: number, text: string];

const escape = (text: string) => text.replace(/[\\()]/g, "\\$&");

/** A PDF with one page per entry of `pages`. `trailer` adds entries to the trailer. */
export function fakePdf(pages: Text[][], trailer = ""): Buffer {
  const objects = [
    "<</Type/Catalog/Pages 2 0 R>>",
    `<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${4 + 2 * i} 0 R`).join(" ")}]>>`,
    "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>",
  ];
  for (const [i, texts] of pages.entries()) {
    const stream = texts.map(([x, y, text]) => `BT /F1 10 Tf ${x} ${y} Td (${escape(text)}) Tj ET`).join("\n");
    objects.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Resources<</Font<</F1 3 0 R>>>>/Contents ${5 + 2 * i} 0 R>>`);
    objects.push(`<</Length ${stream.length}>>\nstream\n${stream}\nendstream`);
  }
  let out = "%PDF-1.4\n";
  const offsets = objects.map((body, i) => {
    const at = out.length;
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return at;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  out += offsets.map((at) => `${String(at).padStart(10, "0")} 00000 n \n`).join("");
  out += `trailer\n<</Size ${objects.length + 1}/Root 1 0 R${trailer}>>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

/** A PDF that needs a password: the empty one does not match these keys. */
export const lockedPdf = () =>
  fakePdf([[[50, 700, "hidden"]]], `/Encrypt<</Filter/Standard/V 1/R 2/O<${"ab".repeat(32)}>/U<${"cd".repeat(32)}>/P -4>>/ID[<00><00>]`);
