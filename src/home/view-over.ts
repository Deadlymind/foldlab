import { type Blank, corners, during } from "@/box/blank";
import { apply, join, type Mat, move } from "@/box/matrix";
import { facing } from "@/box/solid";
import type { Format } from "./page-box";

/** From where the folded box is seen. */
export const best = { yaw: 28, pitch: 15 };
export const turning = (fold: number): number => during(fold, 0.04, 0.62);

/**
 * Where the folded box stands: how many millimetres beside the place that its
 * front had on the page, and how large it is seen.
 */
export function standing(blank: Blank, format: Format, fold: number): { across: number; size: number } {
  // On a narrow page it stays where its front was, beside the words in the hole.
  if (format === "tall") return { across: 0, size: 1 - 0.13 * during(fold, 0.1, 0.7) };
  // On a wide one it moves to the middle of the hole, clear of the control above its front and of the words below. While its flaps stand out it is a little smaller.
  const front = blank.panels[0].face;
  const middle = (blank.bounds.x + front.x) / 2;
  return { across: (middle - front.x - front.w / 2) * during(fold, 0.03, 0.34), size: 1 - 0.17 * during(fold, 0.03, 0.2) + 0.17 * during(fold, 0.7, 1) };
}

/**
 * Where the eye stands over the page. At the start the blank lies exactly where
 * the page shows it, print and all. While it folds it turns around the middle of
 * the closed box and rises far enough that no part of it dips below the page.
 */
export function viewOver(blank: Blank, fold: number, pose: readonly Mat[], turned: { yaw: number; pitch: number }): Mat {
  const share = turning(fold);
  // What the visitor turned belongs to the closed box. A flat board lies as it lay.
  const own = during(fold, 0.5, 1);
  const face = (id: string) => (blank.panels.find((panel) => panel.id === id) ?? blank.panels[0]).face;
  const front = face("front");
  const deep = face("left").w;
  const { x, y, w, h } = blank.bounds;
  const middle = [front.x + front.w / 2 - x - w / 2, y + h / 2 - front.y - front.h / 2] as const;
  const turn = facing({ yaw: best.yaw * share + turned.yaw * own, pitch: best.pitch * share + turned.pitch * own });
  const around = join(move(0, 0, -deep / 2), join(turn, move(-middle[0], -middle[1], deep / 2)));
  const lowest = corners(blank, pose).reduce((low, point) => Math.min(low, apply(around, point)[2]), -blank.board / 2);
  // Lying flat, its print is level with the page, and the board is under it.
  return join(move(0, 0, 12 * share - lowest - blank.board), around);
}
