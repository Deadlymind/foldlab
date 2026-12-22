// The pattern as a PDF at actual size. The print goes in as a picture with 300
// dots per inch; cut and crease lines stay lines, so they are sharp at any size.
import type { PDFDocument, PDFPage } from "pdf-lib";
import type { Blank } from "@/box/blank";
import { type Lines, pathData } from "@/box/lines";
import { edge, foot, overlap, type Page, type Pages, type PaperId, pagesOf } from "@/box/pages";
import type { Layer } from "@/box/print";
import type { Rect } from "@/box/shapes";
import { glueHatch } from "@/box/svg";
import { rtl } from "@/i18n";
import { type Pictures, paintPattern } from "@/stage/paint";

const point = 72 / 25.4;
const dots = 300 / 25.4;
/** Pixels in one piece of the print. Larger pictures are cut up, because phones cannot make them in one go. */
const most = 2400;

export type PdfText = {
  title: string;
  /** "Page 2 of 6, row 1, column 2" */
  page: (number: number, of: number, page: Page) => string;
  scale: string;
};
export type PdfJob = {
  blank: Blank;
  lines: Lines;
  layers: readonly Layer[];
  grounds: readonly { d: string; colour: string }[];
  images: Pictures;
  family: string;
  paper: PaperId;
  print: boolean;
  ground?: string;
  bleed: number;
  /** Hatches on the glue flap. */
  marks: boolean;
  text: PdfText;
  /** Further pages, already drawn: the folding guide. */
  extra?: readonly { picture: Uint8Array; width: number; height: number }[];
  onProgress?: (done: number, all: number) => void;
};

const png = (canvas: HTMLCanvasElement): Promise<Uint8Array> =>
  new Promise((resolve, reject) =>
    canvas.toBlob((blob) => {
      if (blob) blob.arrayBuffer().then((buffer) => resolve(new Uint8Array(buffer)), reject);
      else reject(new Error("The print is too large for this browser."));
    }, "image/png"),
  );

export async function makePdf(job: PdfJob): Promise<Uint8Array> {
  const { PDFDocument } = await import("pdf-lib");
  const { blank, paper, bleed, text } = job;
  const pages = pagesOf(blank, paper, job.print ? bleed : 0);
  const file = await PDFDocument.create();
  file.setTitle(text.title, { showInWindowTitleBar: true });
  file.setCreator("FoldLab");
  const canvas = document.createElement("canvas");
  for (const [index, page] of pages.pages.entries()) {
    job.onProgress?.(index, pages.pages.length);
    await drawPage(file, job, pages, page, index, canvas);
    // Let the page breathe between two pictures.
    await new Promise((resolve) => setTimeout(resolve));
  }
  for (const { picture, width, height } of job.extra ?? []) {
    const sheet = file.addPage([width * point, height * point]);
    sheet.drawImage(await file.embedPng(picture), { x: 0, y: 0, width: width * point, height: height * point });
  }
  canvas.width = 1;
  job.onProgress?.(pages.pages.length, pages.pages.length);
  return file.save();
}

async function drawPage(file: PDFDocument, job: PdfJob, pages: Pages, page: Page, index: number, canvas: HTMLCanvasElement): Promise<void> {
  const { rgb, pushGraphicsState, popGraphicsState, rectangle, clip, endPath, LineCapStyle } = await import("pdf-lib");
  const { blank, lines, layers, grounds, images, family, ground, bleed, print } = job;
  const { width, height } = pages;
  const { part } = page;
  const sheet = file.addPage([width * point, height * point]);
  // From millimetres on the pattern to points on the paper, which count from the bottom.
  const at = (x: number, y: number) => ({ x: (x - part.x + edge) * point, y: (height - edge - (y - part.y)) * point });
  const origin = at(0, 0);

  if (print) {
    // Very large sheets get fewer dots, or the file would not fit into memory.
    const resolution = Math.min(dots, Math.sqrt(90e6 / (part.w * part.h)));
    const step = most / resolution;
    for (let y = 0; y < part.h - 1e-6; y += step) {
      for (let x = 0; x < part.w - 1e-6; x += step) {
        // Neighbours share a hair, so that no viewer shows a white seam.
        const piece: Rect = { x: part.x + x, y: part.y + y, w: Math.min(step + 0.1, part.w - x), h: Math.min(step + 0.1, part.h - y) };
        paintPattern(canvas, piece, resolution, { blank, layers, grounds, ground, bleed, family, images });
        const image = await file.embedPng(await png(canvas));
        const place = at(piece.x, piece.y + piece.h);
        sheet.drawImage(image, { ...place, width: piece.w * point, height: piece.h * point });
      }
    }
  }

  const corner = at(part.x, part.y + part.h);
  sheet.pushOperators(pushGraphicsState(), rectangle(corner.x, corner.y, part.w * point, part.h * point), clip(), endPath());
  const stroke = (d: string, colour: ReturnType<typeof rgb>, borderWidth: number, dash?: number[]) => {
    if (d) sheet.drawSvgPath(d, { ...origin, scale: point, borderColor: colour, borderWidth: borderWidth / point, borderDashArray: dash, borderLineCap: LineCapStyle.Butt });
  };
  const blue = rgb(0.11, 0.357, 0.722);
  if (job.marks) stroke(glueHatch(blank), rgb(0.55, 0.68, 0.87), 0.4);
  stroke(pathData(lines.crease), blue, 0.7, [3, 1.6]);
  stroke(pathData(lines.cut), rgb(0.784, 0.118, 0.118), 0.8);
  sheet.pushOperators(popGraphicsState());

  if (pages.pages.length > 1) drawJoins(sheet, pages, page, at, rgb(0.6, 0.6, 0.6));
  await drawFoot(file, sheet, job, pages, page, index, canvas);
}

/** Frame and dashed lines that show where the neighbouring pages lie. */
function drawJoins(sheet: PDFPage, pages: Pages, page: Page, at: (x: number, y: number) => { x: number; y: number }, color: ReturnType<typeof import("pdf-lib").rgb>): void {
  const { part } = page;
  const [left, top, right, bottom] = [part.x, part.y, part.x + part.w, part.y + part.h];
  const line = (x1: number, y1: number, x2: number, y2: number, dashArray?: number[]) => sheet.drawLine({ start: at(x1, y1), end: at(x2, y2), thickness: 0.4, color, dashArray });
  line(left, top, right, top);
  line(left, bottom, right, bottom);
  line(left, top, left, bottom);
  line(right, top, right, bottom);
  const beside = (row: number, column: number) => pages.pages.some((other) => other.row === page.row + row && other.column === page.column + column);
  if (beside(0, 1)) line(right - overlap, top, right - overlap, bottom, [4, 3]);
  if (beside(1, 0)) line(left, bottom - overlap, right, bottom - overlap, [4, 3]);
}

/** The line to check the scale with, the name of the page and a small map. Drawn as a picture, so every script comes out right. */
async function drawFoot(file: PDFDocument, sheet: PDFPage, { text, family }: PdfJob, pages: Pages, page: Page, index: number, canvas: HTMLCanvasElement): Promise<void> {
  const wide = pages.width - 2 * edge;
  const scale = Math.min(dots, 4000 / wide);
  canvas.width = Math.round(wide * scale);
  canvas.height = Math.round(foot * scale);
  const context = canvas.getContext("2d");
  if (!context) return;
  context.scale(scale, scale);
  context.fillStyle = "#2b1a0f";
  context.strokeStyle = "#2b1a0f";
  context.lineWidth = 0.3;
  // Exactly 20 mm.
  context.beginPath();
  context.moveTo(0.15, 5);
  context.lineTo(0.15, 8);
  context.moveTo(0.15, 6.5);
  context.lineTo(20.15, 6.5);
  context.moveTo(20.15, 5);
  context.lineTo(20.15, 8);
  context.stroke();
  context.font = `400 2.8px ${family}`;
  context.textBaseline = "alphabetic";
  // The caption keeps its place in every language, only its words run the other way.
  context.direction = rtl() ? "rtl" : "ltr";
  context.textAlign = "left";
  const map = Math.min(10, 22 / Math.max(1, pages.columns));
  const mapWidth = pages.pages.length > 1 ? map * pages.columns * 0.75 + 4 : 0;
  context.fillText(text.scale, 0, 12, wide - mapWidth);
  context.textAlign = "right";
  context.font = `600 3.2px ${family}`;
  const label = pages.pages.length > 1 ? `${text.title}, ${text.page(index + 1, pages.pages.length, page)}` : text.title;
  context.fillText(label, wide - mapWidth, 7.4, wide - mapWidth - 26);
  if (mapWidth) {
    const tall = Math.min(map, 12 / pages.rows);
    for (const other of pages.pages) {
      const x = wide - map * 0.75 * (pages.columns - other.column + 1);
      const y = 1 + tall * (other.row - 1);
      context.strokeRect(x, y, map * 0.75, tall);
      if (other === page) context.fillRect(x, y, map * 0.75, tall);
    }
  }
  sheet.drawImage(await file.embedPng(await png(canvas)), { x: edge * point, y: (edge - 2) * point, width: wide * point, height: foot * point });
}
