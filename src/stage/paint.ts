// Puts print on a canvas: for the texture of the folded box, the pages of the
// PDF and the picture. It draws the same marks as the SVG on the screen.
import type { Blank } from "@/box/blank";
import { inkData, inked } from "@/box/ink";
import { beside, type Lines, pathData } from "@/box/lines";
import type { Layer, Mark } from "@/box/print";
import type { Rect } from "@/box/shapes";
import { isRtl, type Measure, type Stretch, stretches, type Weight } from "@/box/type";

const fontOf = (weight: Weight, stretch: Stretch, size: number, family: string): string => `${weight} ${stretches[stretch]} ${size}px ${family}`;

/** The font stack of the page, as a canvas needs it: without variables. */
export function familyOf(): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue("--print-font").trim();
  return value || "Archivo, Arial, sans-serif";
}

const size = 100;
/** Measures words with the real font. Make a new one when fonts have arrived. */
export function measureWith(family: string): Measure {
  const context = document.createElement("canvas").getContext("2d");
  const known = new Map<string, number>();
  return (text, weight, stretch) => {
    if (!context) return 0;
    const key = `${weight} ${stretch} ${text}`;
    let width = known.get(key);
    if (width === undefined) {
      const font = fontOf(weight, stretch, size, family);
      if (context.font !== font) context.font = font;
      width = context.measureText(text).width / size;
      if (known.size > 4000) known.clear();
      known.set(key, width);
    }
    return width;
  };
}

/** Waits for the cuts of the font that some words need. */
export async function loadType(words: readonly { text: string; weight: Weight; stretch: Stretch }[], family: string): Promise<void> {
  await Promise.all(words.map(({ text, weight, stretch }) => document.fonts.load(fontOf(weight, stretch, 20, family), text || "a").catch(() => [])));
}

export type Pictures = ReadonlyMap<string, CanvasImageSource>;
const pictures = new Map<string, Promise<HTMLImageElement>>();
/** Decodes a picture once, however often it is drawn. */
export function loadPicture(src: string): Promise<HTMLImageElement> {
  const known = pictures.get(src);
  if (known) return known;
  const image = new Image();
  image.src = src;
  const ready = image.decode().then(() => image);
  pictures.set(src, ready);
  ready.catch(() => pictures.delete(src));
  if (pictures.size > 40) pictures.delete(pictures.keys().next().value ?? "");
  return ready;
}
/** A picture that cannot be decoded is left out; everything else still prints. */
export async function loadPictures(layers: readonly Layer[]): Promise<Pictures> {
  const wanted = new Set(layers.flatMap(({ placed }) => placed.flatMap(({ marks }) => marks.flatMap((mark) => (mark.kind === "picture" ? [mark.src] : [])))));
  const list = await Promise.all([...wanted].map(async (src) => [src, await loadPicture(src).catch(() => undefined)] as const));
  return new Map(list.flatMap(([src, image]) => (image ? [[src, image] as const] : [])));
}

function drawMark(context: CanvasRenderingContext2D, mark: Mark, family: string, images: Pictures): void {
  context.save();
  context.transform(...mark.at);
  if (mark.kind === "path") {
    context.fillStyle = mark.colour;
    context.fill(new Path2D(mark.d), "evenodd");
  } else if (mark.kind === "picture") {
    const image = images.get(mark.src);
    if (image) context.drawImage(image, -mark.w / 2, -mark.h / 2, mark.w, mark.h);
  } else {
    // Set large and scaled down: canvases round the widths of tiny type.
    context.font = fontOf(mark.weight, mark.stretch, size, family);
    context.direction = isRtl(mark.text) ? "rtl" : "ltr";
    context.textAlign = mark.anchor === "middle" ? "center" : mark.anchor === "start" ? "left" : "right";
    context.fillStyle = mark.colour;
    const k = mark.size / size;
    const wide = mark.width ? mark.width / Math.max(1e-6, context.measureText(mark.text).width * k) : 1;
    context.scale(k * wide, k);
    context.fillText(mark.text, 0, 0);
  }
  context.restore();
}

export type Picture = {
  blank: Blank;
  layers: readonly Layer[];
  grounds: readonly { panel: number; colour: string }[];
  /** The colour of the board under the print, or nothing for bare board. */
  ground?: string;
  /** How far the print runs on past a cut, in millimetres. */
  bleed?: number;
  family: string;
  images: Pictures;
  /** Creases and cuts on top, as in the drawing. */
  creases?: Lines;
};

/** Draws a part of the pattern so that it fills a canvas. */
export function paintPattern(canvas: HTMLCanvasElement, part: Rect, scale: number, { blank, layers, grounds, ground, bleed = 0, family, images, creases }: Picture): void {
  canvas.width = Math.max(1, Math.round(part.w * scale));
  canvas.height = Math.max(1, Math.round(part.h * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot draw the print.");
  context.setTransform(scale, 0, 0, scale, -part.x * scale, -part.y * scale);
  const area = (panels: readonly number[]) => new Path2D(inkData(blank, panels, bleed));
  if (ground) {
    context.fillStyle = ground;
    context.fill(area(inked(blank)));
  }
  for (const { panel, colour } of grounds) {
    context.fillStyle = colour;
    context.fill(area([panel]));
  }
  for (const { surface, placed } of layers) {
    context.save();
    context.clip(area(surface.panels));
    for (const { marks } of placed) for (const mark of marks) drawMark(context, mark, family, images);
    context.restore();
  }
  if (creases) {
    const line = Math.max(0.35, Math.min(0.9, blank.bounds.w / 420));
    context.strokeStyle = "#1c5bb8";
    context.lineWidth = line;
    context.setLineDash([line * 7, line * 4]);
    // Thick board bends round a corner as wide as itself, and a line in the middle would be stretched all over it. It gets a thin line on both sides.
    context.stroke(new Path2D(pathData(blank.board < 1 ? creases.crease : creases.crease.flatMap((path) => [beside(path, 2 * line), beside(path, -2 * line)]))));
  }
}

/** The largest texture that is worth its memory: sharp on this screen, and never more than a phone can hold. */
export function textureScale({ w, h }: Rect, pixelsPerMillimetre: number, most = 4096): number {
  const longest = Math.min(most, window.matchMedia("(pointer: coarse)").matches ? 2048 : most);
  return Math.min(pixelsPerMillimetre, longest / Math.max(w, h));
}
