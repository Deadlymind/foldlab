import type { Blank, Measure, Measures } from "../blank";
import { clamp } from "../shapes";
import { gable } from "./gable";
import { mailer, rolled } from "./mailer";
import { pillow } from "./pillow";
import { tray } from "./tray";
import { carton, open, sleeve } from "./tube-boxes";

export type StructureId = "carton" | "mailer" | "tray" | "pillow" | "gable" | "open" | "sleeve";
export type Structure = {
  id: StructureId;
  name: string;
  /** What it is good for, in one sentence. */
  does: string;
  /** The panel that people see first, where a name or a picture belongs. */
  main: string;
  build: (measures: Measures) => Blank;
  /** A size that suits it, for the first look at it. */
  sample: Pick<Measures, Measure>;
  /** The smallest and largest value of a measure, which may depend on the other two. */
  range: (measure: Measure, now: Measures) => Range;
};

export const smallest = 15;
export const largest = 600;
export const thinnest = 0.2;
export const thickest = 5;
/** Where board has to bend smoothly or lie folded onto itself, it cannot be as thick as elsewhere. */
export const stiffest: Partial<Record<StructureId, number>> = { pillow: 1, gable: 1.6 };

type Range = readonly [low: number, high: number];
/** A range in whole millimetres that never leaves what can be built at all. */
const between = (low: number, high = largest): Range => {
  const bottom = Math.min(largest, Math.max(smallest, Math.ceil(low)));
  return [bottom, Math.max(bottom, Math.min(largest, Math.floor(high)))];
};
/** Room for a few thicknesses of board in every direction. */
const roomy =
  (times: number) =>
  (_: Measure, now: Measures): Range =>
    between(now.board * times);

export const structures: readonly Structure[] = [
  { id: "carton", name: "Tuck-end carton", does: "Stands on a shelf and closes at both ends without glue.", main: "front", build: carton, sample: { w: 62, d: 34, h: 88 }, range: roomy(6) },
  {
    id: "mailer",
    name: "Mailer",
    does: "Goes through the post. The sides roll over and lock without glue.",
    main: "lid",
    build: mailer,
    sample: { w: 150, d: 100, h: 42 },
    // Each side needs the whole width while it rolls over.
    range: (measure, now) => (measure === "h" ? between(now.board * 7, now.w - rolled(now.board)) : measure === "w" ? between(Math.max(now.board * 14, now.h + rolled(now.board))) : between(now.board * 14)),
  },
  { id: "tray", name: "Tray with lid", does: "Two pieces for a gift: the lid lifts off.", main: "lid-top", build: tray, sample: { w: 90, d: 90, h: 36 }, range: roomy(6) },
  {
    id: "pillow",
    name: "Pillow box",
    does: "Curved ends hold it shut. For small, light things.",
    main: "front",
    build: pillow,
    sample: { w: 78, d: 26, h: 112 },
    // A panel that bulges further than this would crease on its own. The board takes its thickness from the bulge on both sides.
    range: (measure, now) => {
      const least = now.board * 8;
      if (measure === "w") return between(Math.max(now.d, least) / 0.38);
      if (measure === "h") return between(Math.max(now.d, least) / 0.6);
      const high = Math.max(5, Math.floor(Math.min(now.w * 0.38, now.h * 0.6)));
      const low = Math.max(Math.min(8, high), least);
      return [low, Math.max(low, high)];
    },
  },
  {
    id: "gable",
    name: "Gable box",
    does: "Has a roof and a handle. For cake, lunch or a present.",
    main: "front",
    build: gable,
    sample: { w: 110, d: 70, h: 74 },
    // The triangles of the roof fold inwards, half the depth from each side.
    range: (measure, now) => (measure === "d" ? between(now.board * 8, now.w) : measure === "w" ? between(now.d) : between(now.board * 6)),
  },
  { id: "open", name: "Open box", does: "No lid. Holds pencils, samples or seedlings.", main: "front", build: open, sample: { w: 74, d: 74, h: 92 }, range: roomy(6) },
  { id: "sleeve", name: "Sleeve", does: "Slides over a tray or a bar of soap.", main: "front", build: sleeve, sample: { w: 86, d: 30, h: 58 }, range: roomy(6) },
];

export const structureOf = (id: string): Structure => structures.find((structure) => structure.id === id) ?? structures[0];

/** Brings measures into the range that the structure can be built in. */
export function fitted(id: StructureId, measures: Measures): Measures {
  const { range } = structureOf(id);
  const board = clamp(measures.board, thinnest, thickest);
  let now: Measures = { ...measures, board };
  // Twice, because one measure can limit another.
  for (let round = 0; round < 2; round += 1) {
    for (const measure of ["w", "h", "d"] as const) {
      const [low, high] = range(measure, now);
      // Fine enough for a sixteenth of an inch, 1.5875 mm.
      now = { ...now, [measure]: Math.round(clamp(now[measure], low, Math.max(low, high)) * 1e4) / 1e4 };
    }
  }
  return now;
}
/** Whether a box can be built in exactly this size. */
const isBuildable = (id: StructureId, measures: Measures): boolean => {
  const { w, d, h } = fitted(id, measures);
  return w === measures.w && d === measures.d && h === measures.h;
};
/** The thickest board that a box of this size can be built from, down to a hundredth of a millimetre. */
export function thickestFor(id: StructureId, measures: Measures): number {
  if (isBuildable(id, { ...measures, board: thickest })) return thickest;
  let [good, bad] = [Math.round(thinnest * 100), Math.round(thickest * 100)];
  while (bad - good > 1) {
    const middle = Math.floor((good + bad) / 2);
    if (isBuildable(id, { ...measures, board: middle / 100 })) good = middle;
    else bad = middle;
  }
  return good / 100;
}
