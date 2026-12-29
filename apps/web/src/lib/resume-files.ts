import type { Job, TailoredResume } from "../api";

/**
 * Reads and writes resume files in the browser. The libraries are large, so each loads the first time it's needed.
 */

export const MAX_BYTES = 15e6;
/** A problem the person can do something about. Its message is shown as it is. */
export class FileProblem extends Error {}

async function openPdf(file: File) {
  const [pdf, worker] = await Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url")]);
  pdf.GlobalWorkerOptions.workerSrc = worker.default;
  return pdf.getDocument({ data: await file.arrayBuffer() }).promise;
}

async function readPdf(file: File): Promise<string> {
  const pdf = await openPdf(file);
  let text = "";
  for (let number = 1; number <= pdf.numPages; number++) {
    const { items } = await (await pdf.getPage(number)).getTextContent();
    let lastY: number | undefined;
    for (const item of items) {
      if (!("str" in item)) continue;
      const y = Number(item.transform[5]);
      if (lastY !== undefined && Math.abs(y - lastY) > 3 && !text.endsWith("\n")) text += "\n";
      text += item.str + (item.hasEOL ? "\n" : "");
      lastY = y;
    }
    text += "\n";
  }
  return text;
}

export async function readText(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  if (file.size > MAX_BYTES) throw new FileProblem("That file is over 15 MB. Use a smaller one or paste the text.");
  if (/\.(txt|md)$/.test(name)) return file.text();
  if (name.endsWith(".pdf")) return readPdf(file);
  if (name.endsWith(".docx")) {
    const { default: mammoth } = await import("mammoth");
    return (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value;
  }
  throw new FileProblem("Use a PDF, .docx or text file.");
}

/** Pictures of a PDF's first pages, wide enough to read in the larger view. Drawn as for print, which carries on while the tab is in the background. */
export async function drawPages(file: File, max = 3): Promise<{ pages: number; images: string[] }> {
  const pdf = await openPdf(file);
  const images: string[] = [];
  for (let number = 1; number <= Math.min(max, pdf.numPages); number++) {
    const page = await pdf.getPage(number);
    const viewport = page.getViewport({ scale: 1000 / page.getViewport({ scale: 1 }).width });
    const canvas = Object.assign(document.createElement("canvas"), { width: viewport.width, height: viewport.height });
    await page.render({ canvas, viewport, intent: "print" }).promise;
    images.push(canvas.toDataURL("image/jpeg", 0.8));
  }
  return { pages: pdf.numPages, images };
}

export type Block = { type: "name" | "heading" | "job" | "text" | "item"; text: string };

const simplify = (text: string) =>
  text
    .replace(/[\u00a0\u2000-\u200a\u202f]/g, " ")
    .replace(/[\u200b-\u200d\ufeff]/g, "")
    .replace(/[\u2010\u2011]/g, "-")
    .replace(/→/g, "to");

/** The tailored resume as it is downloaded: only the lines that are kept, in order. */
export function layOut({ lines }: TailoredResume): Block[] {
  const kept = lines.filter((line) => line.on).map((line) => ({ ...line, text: simplify(line.text) }));
  const find = (kind: string) => kept.find((line) => line.kind === kind)?.text;
  const blocks: Block[] = [{ type: "name", text: find("name") || "Resume" }];
  const [contact, summary] = [find("contact"), find("summary")];
  if (contact) blocks.push({ type: "text", text: contact });
  if (summary) blocks.push({ type: "heading", text: "Summary" }, { type: "text", text: summary });
  const skills = kept.filter((line) => line.kind === "skill").map((line) => line.text);
  if (skills.length > 0) blocks.push({ type: "heading", text: "Skills" }, { type: "text", text: skills.join(", ") });
  let inExperience = false;
  for (const { kind, text } of kept) {
    if (kind === "job") {
      if (!inExperience) blocks.push({ type: "heading", text: "Experience" });
      inExperience = true;
      blocks.push({ type: "job", text });
    }
    if (kind === "head") blocks.push({ type: "heading", text });
    if (kind === "bullet") blocks.push({ type: "item", text });
  }
  return blocks;
}

export function resumeFileName({ resume, company }: Pick<Job, "resume" | "company">, extension: "pdf" | "docx"): string {
  const name = resume?.lines.find((line) => line.kind === "name")?.text || "Resume";
  const safe = `${name} ${company}`
    .normalize("NFC")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");
  return `${safe.slice(0, 90)}.${extension}`;
}

/** The PDF's built-in font only has Western European letters. */
export const fitsPdfFont = (blocks: Block[]) => !blocks.some(({ text }) => /[^\n\x20-\x7e\u00a1-\u00ff–—‘’“”•…€™ŒœŠšŽžŸ]/.test(text));

const PDF_STYLE = {
  name: { size: 20, weight: "bold", gap: 4 },
  heading: { size: 12, weight: "bold", gap: 12 },
  job: { size: 10.5, weight: "bold", gap: 7 },
  text: { size: 10.5, weight: "normal", gap: 3 },
  item: { size: 10.5, weight: "normal", gap: 3 },
};

export async function makePdf(blocks: Block[]): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "pt", format: "a4" });
  const [left, right, top, bottom] = [54, 541, 54, 800];
  let y = top;
  for (const { type, text } of blocks) {
    const { size, weight, gap } = PDF_STYLE[type];
    const indent = type === "item" ? 12 : 0;
    pdf.setFont("helvetica", weight).setFontSize(size);
    const lines: string[] = pdf.splitTextToSize(text, right - left - indent);
    y += gap;
    // A heading never ends a page on its own.
    const needs = lines.length * size * 1.3 + (type === "heading" || type === "job" ? 34 : 0);
    if (y + needs > bottom && lines.length < 30) {
      pdf.addPage();
      y = top;
    }
    lines.forEach((line, i) => {
      if (y + size > bottom) {
        pdf.addPage();
        y = top;
      }
      y += size * 1.3;
      if (type === "item" && i === 0) pdf.text("•", left + 2, y);
      pdf.text(line, left + indent, y);
    });
    if (type === "heading") {
      pdf.setLineWidth(0.6).line(left, y + 4, right, y + 4);
      y += 4;
    }
  }
  return pdf.output("blob");
}

export async function makeDocx(blocks: Block[]): Promise<Blob> {
  const { Document, HeadingLevel, Packer, Paragraph, TextRun } = await import("docx");
  const run = {
    name: { size: 40, bold: true },
    heading: { size: 24, bold: true, color: "000000" },
    job: { bold: true },
    text: {},
    item: {},
  };
  const before = { name: 30, heading: 220, job: 130, text: 30, item: 30 };
  const margin = { top: 1080, bottom: 1080, left: 1080, right: 1080 };
  const children = blocks.map(
    ({ type, text }) =>
      new Paragraph({
        ...(type === "heading" && { heading: HeadingLevel.HEADING_2 }),
        ...(type === "item" && { bullet: { level: 0 } }),
        keepNext: type === "heading" || type === "job",
        spacing: { before: before[type], after: 40 },
        children: [new TextRun({ text, font: "Arial", size: 21, ...run[type] })],
      }),
  );
  return Packer.toBlob(new Document({ sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin } }, children }] }));
}
