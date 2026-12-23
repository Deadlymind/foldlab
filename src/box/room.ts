// How much fits inside. The measures that people type are those of the closed
// box from outside; walls, glued flaps and tucked-in tabs all take something
// away from them, one thickness of board each.
import { air, type Blank, corners, type Measures } from "./blank";
import type { StructureId } from "./structures";
import { locked } from "./structures/mailer";

export type Room = { w: number; d: number; h: number; /** Where the size holds, if not everywhere. */ where?: "middle" | "roof" };

/** Thicknesses in the way of width, depth and height. */
const layers: Record<Exclude<StructureId, "mailer" | "pillow">, readonly [number, number, number]> = {
  // Two walls; two walls and the tab behind the front; a cover and a small flap at each closed end.
  carton: [2, 3, 4],
  open: [2, 3, 2],
  gable: [2, 3, 2],
  // Behind the front lies the glue flap.
  sleeve: [2, 3, 0],
  // The corner tabs stand behind the front and the back.
  tray: [2, 4, 1],
};

/** What the box takes up when it is closed, with everything that stands out from it: the lid over a tray, a roof and a handle. */
export function closedSize(blank: Blank): Pick<Measures, "w" | "d" | "h"> {
  const points = corners(blank, blank.pose(1));
  const [w, h, d] = [0, 1, 2].map((axis) => Math.max(...points.map((point) => point[axis])) - Math.min(...points.map((point) => point[axis])));
  return { w, d, h };
}

export function roomIn(id: StructureId, { w, d, h, board }: Measures): Room {
  // The ends of a pillow box curve inwards by half its depth each, and two flaps lie there.
  if (id === "pillow") return { w, d: d - 2 * board, h: Math.max(0, h - d - 2 * board), where: "middle" };
  // The tab of the lid stands behind the front with a little air.
  if (id === "mailer") return { w: w - locked(board), d: d - 3 * board - 0.3 - board * 0.1, h: h - 2 * board };
  const [a, b, c] = layers[id];
  // A tab slides in behind the front, and that takes a little air as well.
  const slack = id === "sleeve" || id === "tray" ? 0 : air(board);
  return { w: w - a * board, d: d - b * board - slack, h: h - c * board, ...(id === "gable" ? { where: "roof" as const } : {}) };
}
