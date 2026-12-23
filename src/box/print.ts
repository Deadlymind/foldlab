// What is printed on a blank, as one list of simple marks. The drawing on the
// screen, the texture of the folded box, the PDF and the SVG are all made from it.
import type { Blank } from "./blank";
import { type Colour, colourOf, type Design, type Item, type TextItem } from "./design";
import { shapeData } from "./lines";
import { dot, type Vec } from "./matrix";
import { motifs } from "./motifs";
import type { Point, Rect } from "./shapes";
import { filled, type Line, type Measure, type Stretch, type Weight } from "./type";

/** A flat motion with scaling, in the order that canvas and SVG use. */
export type Flat = readonly [number, number, number, number, number, number];
const turned = (degrees: number, x: number, y: number, scale = 1): Flat => {
  const angle = (degrees * Math.PI) / 180;
  const c = Math.round(Math.cos(angle) * 1e9) / 1e9;
  const s = Math.round(Math.sin(angle) * 1e9) / 1e9;
  return [c * scale, s * scale, -s * scale, c * scale, x, y];
};
export const through = ([a, b, c, d, e, f]: Flat, [x, y]: Point): Point => [a * x + c * y + e, b * x + d * y + f];

/** The surface of a panel as one reads it on the closed box: its middle, its size and how it is turned on the sheet. */
export type Surface = { id: string; name: string; /** What it runs over: one panel, or all walls in a row. */ panels: readonly number[]; x: number; y: number; w: number; h: number; turn: number; clip: string };

/**
 * Which way is up on every panel, in quarter turns clockwise. On a wall, up is
 * up. On top one reads from the front, and so one does when the box is tipped
 * back to look at its base.
 */
function uprights(blank: Blank): number[] {
  const pose = blank.pose(1);
  return blank.panels.map((_, panel) => {
    const pieces = blank.facets.flatMap((facet, index) => (facet.panel === panel ? [index] : []));
    const mat = pose[pieces[Math.floor(pieces.length / 2)]];
    const level = mat[9];
    const wanted: Vec = Math.abs(level) < 0.8 ? [0, 1, 0] : [0, 0, level > 0 ? -1 : 1];
    const right = dot(wanted, [mat[0], mat[1], mat[2]]);
    const up = dot(wanted, [mat[4], mat[5], mat[6]]);
    if (Math.abs(right) > Math.abs(up)) return right > 0 ? 1 : 3;
    return up >= 0 ? 0 : 2;
  });
}

const surfaceOn = (id: string, name: string, panels: readonly number[], { x, y, w, h }: Rect, quarter: number, clip: string): Surface => ({ id, name, panels, x: x + w / 2, y: y + h / 2, w: quarter % 2 ? h : w, h: quarter % 2 ? w : h, turn: quarter * 90, clip });

/** Every surface that can be printed. The glue flap is left out: ink keeps glue from holding. */
export function surfacesOf(blank: Blank): Surface[] {
  const up = uprights(blank);
  const list = blank.panels.flatMap((panel, index) => (panel.kind === "glue" ? [] : [surfaceOn(panel.id, panel.name, [index], panel.face, up[index], shapeData(panel.outline, panel.holes))]));
  if (blank.around) {
    const { rect, panels } = blank.around;
    list.unshift(surfaceOn("around", "All around", panels, rect, 0, panels.map((index) => shapeData(blank.panels[index].outline)).join("")));
  }
  return list;
}

export type Mark =
  | { kind: "text"; text: string; size: number; weight: Weight; stretch: Stretch; /** The exact width, where a line has to fill a space. */ width?: number; anchor: "start" | "middle" | "end"; colour: string; at: Flat }
  | { kind: "path"; d: string; colour: string; at: Flat }
  | { kind: "picture"; src: string; w: number; h: number; at: Flat };
/** One item as marks, with the size of the box around it. */
export type Placed = { item: Item; w: number; h: number; at: Flat; marks: Mark[] };
export type Layer = { surface: Surface; placed: Placed[] };

const cap = 0.69;
export const leadingOf = (item: Pick<TextItem, "weight">): number => (item.weight === 800 ? 0.94 : 1.18);

/** What the sizes of items are measured in: the shorter side of the surface. */
export const unitOf = ({ w, h }: Pick<Surface, "w" | "h">): number => Math.min(w, h);

/** How long a line may be on a surface, when it is turned by an angle. */
function roomFor({ w, h }: Surface, turn: number): { along: number; across: number } {
  const angle = (turn * Math.PI) / 180;
  const c = Math.abs(Math.cos(angle));
  const s = Math.abs(Math.sin(angle));
  const least = (a: number, b: number) => Math.min(c > 1e-6 ? a / c : Number.POSITIVE_INFINITY, s > 1e-6 ? b / s : Number.POSITIVE_INFINITY);
  return { along: least(w, h) * 0.93, across: least(h, w) * 0.95 };
}

function setText(item: TextItem, surface: Surface, measure: Measure): { lines: Line[]; steps: number[]; w: number; h: number } {
  const { along, across } = roomFor(surface, item.turn);
  const size = item.size * unitOf(surface);
  const words = item.text.split("\n");
  let lines = words.map((line): Line => (item.fill && line.trim() ? filled(line, size, item.weight, along, measure) : { text: line, size, stretch: item.stretch, width: size * measure(line, item.weight, item.stretch) }));
  const leading = leadingOf(item);
  const tall = (list: Line[]) => list.reduce((sum, line, index) => sum + (index ? leading : cap) * line.size, 0);
  // Print never runs off the panel: what is too long or too tall gets smaller.
  const shrink = Math.min(1, along / Math.max(1e-6, ...lines.map((line) => line.width)), across / Math.max(1e-6, tall(lines)));
  if (shrink < 1) lines = lines.map((line) => ({ ...line, size: line.size * shrink, width: item.fill ? Math.min(line.width, along) : line.width * shrink }));
  const h = tall(lines);
  let y = -h / 2;
  const steps = lines.map((line, index) => {
    y += (index ? leading : cap) * line.size;
    return y;
  });
  return { lines, steps, w: Math.max(...lines.map((line) => line.width)), h };
}

export function place(item: Item, surface: Surface, colours: Pick<Design, "stock" | "ink" | "accent">, measure: Measure): Placed {
  const frame = turned(surface.turn, surface.x, surface.y);
  const [x, y] = through(frame, [(item.x - 0.5) * surface.w, (item.y - 0.5) * surface.h]);
  const at = turned(surface.turn + item.turn, x, y);
  const paint = (colour: Colour) => colourOf(colours, colour);
  if (item.kind === "picture") {
    const w = item.size * unitOf(surface);
    const h = w / item.ratio;
    return { item, w, h, at, marks: [{ kind: "picture", src: item.src, w, h, at }] };
  }
  if (item.kind === "motif") {
    const w = item.size * unitOf(surface);
    return { item, w, h: w, at, marks: [{ kind: "path", d: motifs[item.motif].d, colour: paint(item.colour), at: turned(surface.turn + item.turn, x, y, w / 100) }] };
  }
  const { lines, steps, w, h } = setText(item, surface, measure);
  const start = item.align === "start" ? -w / 2 : item.align === "end" ? w / 2 : 0;
  return {
    item,
    w,
    h,
    at,
    marks: lines.flatMap((line, index): Mark[] => {
      if (!line.text.trim()) return [];
      const [lx, ly] = through(at, [start, steps[index]]);
      return [{ kind: "text", text: line.text, size: line.size, weight: item.weight, stretch: line.stretch, width: item.fill ? line.width : undefined, anchor: item.align, colour: paint(item.colour), at: turned(surface.turn + item.turn, lx, ly) }];
    }),
  };
}

/** All print of a design, the row of walls first and single panels on top of it. */
export function layersOf(blank: Blank, design: Pick<Design, "stock" | "ink" | "accent" | "areas">, measure: Measure): Layer[] {
  return surfacesOf(blank).flatMap((surface) => {
    const area = Object.hasOwn(design.areas, surface.id) ? design.areas[surface.id] : undefined;
    return area?.items.length ? [{ surface, placed: area.items.map((item) => place(item, surface, design, measure)) }] : [];
  });
}

/** The colour of every panel that is not the plain board. */
export function groundsOf(blank: Blank, design: Pick<Design, "stock" | "ink" | "accent" | "areas">): { panel: number; d: string; colour: string }[] {
  return blank.panels.flatMap((panel, index) => {
    const area = Object.hasOwn(design.areas, panel.id) ? design.areas[panel.id] : undefined;
    const fill = panel.kind === "glue" ? undefined : area?.fill;
    return fill && fill !== "stock" ? [{ panel: index, d: shapeData(panel.outline, panel.holes), colour: colourOf(design, fill) }] : [];
  });
}
