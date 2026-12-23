// Everything that is saved: the box, its board, its colours and what is printed where.
import type { Measures } from "./blank";
import { isMotif, type MotifId } from "./motifs";
import { clamp } from "./shapes";
import { fitted, type StructureId, structures, thickest, thinnest } from "./structures";
import { type Stretch, stretches, type Weight } from "./type";

/** A colour of its own, or one of the three that belong to the design. */
export type Role = "stock" | "ink" | "accent";
export type Colour = Role | `#${string}`;

type Placed = {
  id: string;
  /** The middle of it, from 0 to 1 across the panel as one reads it. */
  x: number;
  y: number;
  turn: number;
  colour: Colour;
  /** Type size, or the width of a picture or mark, as a part of the shorter side of the panel. So print keeps its look when a panel gets longer or a box changes its kind. */
  size: number;
};
export type TextItem = Placed & { kind: "text"; text: string; weight: Weight; stretch: Stretch; align: "start" | "middle" | "end"; /** Every line is set as wide as the panel. */ fill: boolean };
export type PictureItem = Placed & { kind: "picture"; src: string; ratio: number; name: string; /** How many pixels it is wide, to know how sharp it prints. */ pixels: number };
export type MotifItem = Placed & { kind: "motif"; motif: MotifId };
export type Item = TextItem | PictureItem | MotifItem;
export type Area = { fill?: Colour; items: readonly Item[] };

export type Sheet = { width: number; height: number; margin: number; gap: number; quantity: number };
export type Design = Measures & {
  structure: StructureId;
  /** Grams per square metre. */
  weight: number;
  inside: string;
  stock: string;
  ink: string;
  accent: string;
  /** Print by panel id. "around" is the row of walls as one surface. */
  areas: Readonly<Record<string, Area>>;
  sheet: Sheet;
};

export const boards = [
  { id: "paper", name: "Heavy paper", board: 0.25, weight: 200, inside: "#ffffff" },
  { id: "card", name: "Card", board: 0.4, weight: 300, inside: "#f3efe6" },
  { id: "kraft", name: "Kraft board", board: 0.5, weight: 350, inside: "#c0946a" },
  { id: "solid", name: "Grey board", board: 1, weight: 620, inside: "#a39d92" },
  { id: "flute", name: "Fine corrugated", board: 1.5, weight: 420, inside: "#c0946a" },
  { id: "double", name: "Corrugated", board: 3, weight: 520, inside: "#c0946a" },
] as const;
export const boardOf = (design: Pick<Design, "board" | "weight">) => boards.find((one) => one.board === design.board && one.weight === design.weight);

/** From here on, board of this thickness is corrugated: two papers with a wave between them. */
export const corrugated = 1.3;
/**
 * What board of a thickness usually weighs, in grams per square metre, with the
 * boards above as fixed points. Solid board weighs more the thicker it is.
 * Corrugated board is mostly air: the papers stay the same, only the wave grows.
 */
export function usualWeight(board: number): number {
  const wavy = board >= corrugated;
  const known: readonly { board: number; weight: number }[] = [...(wavy ? [] : [{ board: 0, weight: 0 }]), ...boards.filter((one) => one.board >= corrugated === wavy)];
  // Between two boards that are known, or further on in the same direction.
  const next = known.findIndex((one) => one.board >= board);
  const to = Math.max(1, next < 0 ? known.length - 1 : next);
  const [low, high] = [known[to - 1], known[to]];
  return Math.round(low.weight + ((board - low.board) * (high.weight - low.weight)) / (high.board - low.board));
}

export const palettes = [
  { name: "Kraft", stock: "#cfa173", ink: "#2b1a0f", accent: "#ffffff" },
  { name: "White", stock: "#ffffff", ink: "#1c1c1c", accent: "#c81e1e" },
  { name: "Mandarin", stock: "#ff6939", ink: "#301825", accent: "#ffeac7" },
  { name: "Moss", stock: "#173e33", ink: "#f8e9c1", accent: "#b2d284" },
  { name: "Iris", stock: "#c9b9ff", ink: "#2d1647", accent: "#f45333" },
  { name: "Pool", stock: "#1437a6", ink: "#f3ecba", accent: "#99d9ff" },
] as const;

export const colourOf = (design: Pick<Design, Role>, colour: Colour): string => (colour === "stock" || colour === "ink" || colour === "accent" ? design[colour] : colour);

let count = 0;
/** A name for an item that no other item of the design has. */
export const newId = (areas: Design["areas"]): string => {
  const taken = new Set(Object.values(areas).flatMap((area) => area.items.map((item) => item.id)));
  do count += 1;
  while (taken.has(`i${count}`));
  return `i${count}`;
};

export const text = (id: string, words: string, more: Partial<TextItem> = {}): TextItem => ({ id, kind: "text", text: words, x: 0.5, y: 0.5, turn: 0, colour: "ink", size: 0.12, weight: 800, stretch: 75, align: "middle", fill: false, ...more });
export const motif = (id: string, which: MotifId, more: Partial<MotifItem> = {}): MotifItem => ({ id, kind: "motif", motif: which, x: 0.5, y: 0.5, turn: 0, colour: "accent", size: 0.5, ...more });

export const plainSheet: Sheet = { width: 1000, height: 700, margin: 10, gap: 5, quantity: 100 };
/** A box without print. What a stored design leaves out is taken from here. */
export const bare: Design = {
  structure: "carton",
  ...(structures[0].sample as Pick<Measures, "w" | "d" | "h">),
  board: 0.5,
  weight: 350,
  inside: "#c0946a",
  stock: "#cfa173",
  ink: "#2b1a0f",
  accent: "#ffffff",
  areas: {},
  sheet: plainSheet,
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const number = (value: unknown, low: number, high: number, other: number): number => (typeof value === "number" && Number.isFinite(value) ? clamp(value, low, high) : other);
const hex = (value: unknown, other: string): string => (typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : other);
const colour = (value: unknown, other: Colour): Colour => (value === "stock" || value === "ink" || value === "accent" ? value : (hex(value, other) as Colour));
const words = (value: unknown, longest: number): string => (typeof value === "string" ? value.slice(0, longest) : "");

function readItem(value: unknown): Item | undefined {
  if (!isRecord(value) || typeof value.id !== "string") return undefined;
  const placed = { id: value.id.slice(0, 40), x: number(value.x, -0.5, 1.5, 0.5), y: number(value.y, -0.5, 1.5, 0.5), turn: number(value.turn, -360, 360, 0), size: number(value.size, 0.01, 3, 0.2) };
  if (value.kind === "text") {
    const stretch = Number(value.stretch) as Stretch;
    const weight = Number(value.weight);
    return { ...placed, kind: "text", text: words(value.text, longestText), colour: colour(value.colour, "ink"), fill: value.fill === true, stretch: stretch in stretches ? stretch : 100, weight: weight === 400 || weight === 600 ? weight : 800, align: value.align === "start" || value.align === "end" ? value.align : "middle" };
  }
  if (value.kind === "motif") return isMotif(value.motif) ? { ...placed, kind: "motif", motif: value.motif, colour: colour(value.colour, "accent") } : undefined;
  if (value.kind === "picture" && typeof value.src === "string" && /^data:image\/(png|jpeg|webp);base64,/.test(value.src)) return { ...placed, kind: "picture", src: value.src, name: words(value.name, 120), ratio: number(value.ratio, 0.02, 50, 1), pixels: Math.round(number(value.pixels, 1, 20_000, 1000)), colour: "ink" };
  return undefined;
}
export const longestText = 400;
/** More than this on one panel is not kept. */
export const mostItems = 40;

/** Takes a stored design apart and keeps what makes sense, so that an old or damaged one cannot break the app. */
export function readDesign(value: unknown): Design | undefined {
  if (!isRecord(value) || !structures.some(({ id }) => id === value.structure)) return undefined;
  const base = bare;
  const structure = value.structure as StructureId;
  const sheet = isRecord(value.sheet) ? value.sheet : {};
  const areas: Record<string, Area> = {};
  const taken = new Set<string>();
  /** Two pieces of one name would be moved and deleted together. */
  const named = (item: Item): Item => {
    let { id } = item;
    for (let number = 2; !id || taken.has(id); number += 1) id = `${item.id || "i"}-${number}`;
    taken.add(id);
    return id === item.id ? item : { ...item, id };
  };
  for (const [id, area] of Object.entries(isRecord(value.areas) ? value.areas : {}).slice(0, 60)) {
    if (!isRecord(area)) continue;
    const items = (Array.isArray(area.items) ? area.items : []).slice(0, mostItems).map(readItem).filter((item) => item !== undefined).map(named);
    areas[id] = area.fill === undefined ? { items } : { items, fill: colour(area.fill, "stock") };
  }
  const measures = fitted(structure, { w: number(value.w, 1, 5000, base.w), d: number(value.d, 1, 5000, base.d), h: number(value.h, 1, 5000, base.h), board: number(value.board, thinnest, thickest, base.board) });
  return {
    structure,
    ...measures,
    weight: number(value.weight, 40, 3000, base.weight),
    inside: hex(value.inside, base.inside),
    stock: hex(value.stock, base.stock),
    ink: hex(value.ink, base.ink),
    accent: hex(value.accent, base.accent),
    areas,
    sheet: { width: number(sheet.width, 50, 3000, plainSheet.width), height: number(sheet.height, 50, 3000, plainSheet.height), margin: number(sheet.margin, 0, 100, plainSheet.margin), gap: number(sheet.gap, 0, 50, plainSheet.gap), quantity: Math.round(number(sheet.quantity, 1, 1_000_000, plainSheet.quantity)) },
  };
}
