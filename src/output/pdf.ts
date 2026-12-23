// The pattern as a PDF at actual size. The print goes in as a picture with 300
// dots per inch; cut and crease lines stay lines, so they are sharp at any size.
import type { PDFDocument, PDFPage } from "pdf-lib";
import type { Blank } from "@/box/blank";
import { type Lines, pathData } from "@/box/lines";
import { checkRise, edge, foot, joinsOf, overlap, type Page, type Pages, type PaperId, pagesOf } from "@/box/pages";
import type { Layer } from "@/box/print";
import type { Point, Rect } from "@/box/shapes";
import { glueHatch } from "@/box/svg";
import { rtl } from "@/i18n";
import { type Pictures, paintPattern } from "@/stage/paint";
import { bytesOf, packed } from "./packed";

const point = 72 / 25.4;
const dots = 300 / 25.4;
/** Pixels in one piece of the print. Larger pictures are cut up, because phones cannot make them in one go. */
const most = 2400;

export type PdfText = {
  title: string;
  /** "Page 2 of 6, row 1, column 2" */
  page: (number: number, of: number, page: Page) => string;
  /** What to do with the margin that lies over another page. */
  trim: (page: number) => string;
  /** The line that shows whether the scale is right: its length in millimetres and what stands under it. */
  check: { long: number; says: string };
};
export type PdfJob = {
  blank: Blank;
  lines: Lines;
  layers: readonly Layer[];
  grounds: readonly { panel: number; colour: string }[];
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

const png = async (canvas: HTMLCanvasElement): Promise<Uint8Array> => bytesOf(await packed(canvas, "The print is too large for this browser."));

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

  if (pages.pages.length > 1) await drawJoins(file, sheet, job, pages, page, canvas);
  await drawFoot(file, sheet, job, pages, page, index, canvas);
}

/** Starts a drawing in millimetres for words. They go in as pictures, so every script comes out right. */
function lettering(canvas: HTMLCanvasElement, wide: number, tall: number): CanvasRenderingContext2D {
  const scale = Math.min(dots, 4000 / wide);
  canvas.width = Math.round(wide * scale);
  canvas.height = Math.round(tall * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot draw the print.");
  context.scale(scale, scale);
  context.fillStyle = "#2b1a0f";
  context.strokeStyle = "#2b1a0f";
  context.textBaseline = "alphabetic";
  // Words keep their place in every language, only the letters run the other way.
  context.direction = rtl() ? "rtl" : "ltr";
  return context;
}

/** The frame, the lines and marks for laying the next pages against this one, and what to do about it. */
async function drawJoins(file: PDFDocument, sheet: PDFPage, { text, family }: PdfJob, pages: Pages, page: Page, canvas: HTMLCanvasElement): Promise<void> {
  const { degrees, rgb } = await import("pdf-lib");
  const { lines, marks, trims } = joinsOf(pages, page);
  const { w, h } = page.part;
  const at = ([x, y]: Point) => ({ x: x * point, y: (pages.height - y) * point });
  const grey = rgb(0.6, 0.6, 0.6);
  sheet.drawRectangle({ ...at([edge, edge + h]), width: w * point, height: h * point, borderColor: grey, borderWidth: 0.4 });
  // An edge is laid on these lines, over board of any colour.
  for (const [start, end] of lines) sheet.drawLine({ start: at(start), end: at(end), thickness: 0.5, color: rgb(0.25, 0.25, 0.25), dashArray: [4, 3] });
  if (marks.length) sheet.drawSvgPath(pathData(marks.map((points) => ({ points, closed: true }))), { ...at([0, 0]), scale: point, color: rgb(0.169, 0.102, 0.059) });
  // The words stand in the margin that comes off, so nothing of them is left on the box.
  const tall = 3.4;
  for (const { side, page: other } of trims) {
    const long = side === "left" ? h : w - 2 * (overlap + 3);
    const context = lettering(canvas, long, tall);
    context.font = `400 2.6px ${family}`;
    context.textAlign = "center";
    context.fillText(text.trim(other + 1), long / 2, 2.5, long);
    const image = await file.embedPng(await png(canvas));
    const size = { width: long * point, height: tall * point };
    if (side === "left") sheet.drawImage(image, { ...at([edge - 0.4, edge + h]), ...size, rotate: degrees(90) });
    else sheet.drawImage(image, { ...at([edge + overlap + 3, edge - 0.4]), ...size });
  }
}

/** The line to check the scale with, the name of the page and a small map. */
async function drawFoot(file: PDFDocument, sheet: PDFPage, { text, family }: PdfJob, pages: Pages, page: Page, index: number, canvas: HTMLCanvasElement): Promise<void> {
  const { rgb } = await import("pdf-lib");
  const { long, says } = text.check;
  // Real lines, so that it is as long as it says, whatever the resolution.
  const line = (x1: number, y1: number, x2: number, y2: number) => sheet.drawLine({ start: { x: x1 * point, y: y1 * point }, end: { x: x2 * point, y: y2 * point }, thickness: 0.3 * point, color: rgb(0.169, 0.102, 0.059) });
  line(edge, checkRise, edge + long, checkRise);
  for (const x of [edge, edge + long]) line(x, checkRise - 1.5, x, checkRise + 1.5);

  const wide = pages.width - 2 * edge;
  const context = lettering(canvas, wide, foot);
  context.lineWidth = 0.3;
  context.font = `400 2.8px ${family}`;
  context.textAlign = "left";
  const map = Math.min(10, 22 / Math.max(1, pages.columns));
  const mapWidth = pages.pages.length > 1 ? map * pages.columns * 0.75 + 4 : 0;
  context.fillText(says, 0, 12, wide - mapWidth);
  context.textAlign = "right";
  context.font = `600 3.2px ${family}`;
  const label = pages.pages.length > 1 ? `${text.title}, ${text.page(index + 1, pages.pages.length, page)}` : text.title;
  context.fillText(label, wide - mapWidth, 7.4, wide - mapWidth - long - 6);
  if (mapWidth) {
    // It begins below the marks for joining the pages.
    const tall = Math.min(map, 11 / pages.rows);
    for (const other of pages.pages) {
      const x = wide - map * 0.75 * (pages.columns - other.column + 1);
      const y = 2.4 + tall * (other.row - 1);
      context.strokeRect(x, y, map * 0.75, tall);
      if (other === page) context.fillRect(x, y, map * 0.75, tall);
    }
  }
  sheet.drawImage(await file.embedPng(await png(canvas)), { x: edge * point, y: (edge - 2) * point, width: wide * point, height: foot * point });
}
