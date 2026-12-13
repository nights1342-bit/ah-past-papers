// Builds a small, valid PDF in memory for the browser checks: one page per entry, each a different colour with its number written on it in
// Helvetica (a standard font the file does not carry, so the reader has to fetch it). Every offset in the cross-reference table is real.
// pages: [{ width, height, color: [r, g, b] (0-255) }]. padding: extra bytes of an unused stream object, to make the file as big as a scanned
// paper (the size is then pages' bytes + padding + a few dozen of framing; use sizeOf() below to land on an exact size).
export function makePdf(pages, { padding = 0 } = {}) {
  const objects = [];
  objects[1] = '<</Type/Catalog/Pages 2 0 R>>';
  objects[2] = `<</Type/Pages/Kids[${pages.map((_, i) => `${4 + 2 * i} 0 R`).join(' ')}]/Count ${pages.length}>>`;
  objects[3] = '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>';
  pages.forEach((pg, i) => {
    const [r, g, b] = pg.color.map((c) => (c / 255).toFixed(3));
    const content = `${r} ${g} ${b} rg 20 20 ${pg.width - 40} ${pg.height - 40} re f 0 0 0 rg BT /F1 48 Tf 40 40 Td (Page ${i + 1}) Tj ET`;
    objects[4 + 2 * i] = `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${pg.width} ${pg.height}]/Resources<</Font<</F1 3 0 R>>>>/Contents ${5 + 2 * i} 0 R>>`;
    objects[5 + 2 * i] = `<</Length ${content.length}>>\nstream\n${content}\nendstream`;
  });
  if (padding > 0) objects[objects.length] = `<</Length ${padding}>>\nstream\n${'x'.repeat(padding)}\nendstream`;
  let out = '%PDF-1.4\n';
  const offsets = [];
  for (let n = 1; n < objects.length; n++) { offsets[n] = out.length; out += `${n} 0 obj\n${objects[n]}\nendobj\n`; }
  const xref = out.length;
  out += `xref\n0 ${objects.length}\n0000000000 65535 f \n${offsets.slice(1).map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<</Size ${objects.length}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1'); // everything above is plain ASCII, so characters and bytes are the same thing
}

// Five distinct colours, cycling, so a page that was drawn from the wrong page number shows.
export const PAGE_COLOURS = [[200, 30, 30], [30, 160, 60], [40, 70, 200], [220, 170, 20], [140, 40, 170]];

// The padding that makes makePdf(pages, { padding }) exactly `total` bytes long (the digits in the Length and the cross-reference table change
// with the size, so it is found by trying again until the length stops moving).
export function paddingFor(pages, total) {
  let padding = Math.max(1, total - 2000);
  for (let i = 0; i < 6; i++) {
    const length = makePdf(pages, { padding }).length;
    if (length === total) return padding;
    padding += total - length;
  }
  throw new Error(`cannot make a PDF of ${total} bytes`);
}
