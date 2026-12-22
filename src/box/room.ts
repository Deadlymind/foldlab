// How much fits inside. The measures that people type are those of the closed
// box from outside; walls, glued flaps and tucked-in tabs all take something
// away from them, one thickness of board each.
import type { Measures } from "./blank";
import type { StructureId } from "./structures";
import { rolled } from "./structures/mailer";

export type Room = { w: number; d: number; h: number; /** Where the size holds, if not everywhere. */ where?: "middle" | "roof" };

/** Thicknesses in the way of width, depth and height. */
const layers: Record<Exclude<StructureId, "mailer" | "pillow">, readonly [number, number, number]> = {
  // Two walls; two walls and the tab behind the front; a cover and a small flap at each closed end.
  carton: [2, 3, 4],
  open: [2, 3, 2],
  gable: [2, 3, 2],
  sleeve: [2, 3, 0],
  // The corner tabs stand behind the front and the back.
  tray: [2, 4, 1],
};

export function roomIn(id: StructureId, { w, d, h, board }: Measures): Room {
  // The ends of a pillow box curve inwards by half its depth each.
  if (id === "pillow") return { w, d: d - 2 * board, h: Math.max(0, h - d - 4 * board), where: "middle" };
  // The tab of the lid stands behind the front with a little air.
  if (id === "mailer") return { w: w - rolled(board), d: d - 3 * board - 0.3 - board * 0.1, h: h - 2 * board };
  const [a, b, c] = layers[id];
  return { w: w - a * board, d: d - b * board, h: h - c * board, ...(id === "gable" ? { where: "roof" as const } : {}) };
}
