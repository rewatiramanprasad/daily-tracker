/**
 * Text from a PDF, line by line, read in the browser with pdf.js (the file never leaves
 * the device). pdf.js is loaded only when someone picks a PDF.
 */

export type TextPiece = { str: string; x: number; y: number };

/** Pieces within this many points of each other vertically are on the same line. */
const SAME_LINE = 2;

/** Groups text pieces into lines (top to bottom), each read left to right. */
export function linesFromItems(items: TextPiece[]): string[] {
  const rows: { y: number; pieces: TextPiece[] }[] = [];
  for (const it of items) {
    if (!it.str.trim()) continue;
    const row = rows.find((r) => Math.abs(r.y - it.y) <= SAME_LINE);
    if (row) row.pieces.push(it);
    else rows.push({ y: it.y, pieces: [it] });
  }
  return rows
    .sort((a, b) => b.y - a.y) // PDF y grows upwards
    .map((r) =>
      r.pieces
        .sort((a, b) => a.x - b.x)
        .map((p) => p.str.trim())
        .join("  "),
    );
}

/** Every line of every page, in reading order. */
export async function pdfLines(data: ArrayBuffer): Promise<string[]> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();
  const task = pdfjs.getDocument({ data });
  const doc = await task.promise;
  const lines: string[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const content = await page.getTextContent();
    const items: TextPiece[] = [];
    for (const it of content.items) {
      if ("str" in it) items.push({ str: it.str, x: it.transform[4], y: it.transform[5] });
    }
    lines.push(...linesFromItems(items));
  }
  await task.destroy();
  return lines;
}
