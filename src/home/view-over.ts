import { type Blank, corners, during } from "@/box/blank";
import { apply, join, type Mat, move } from "@/box/matrix";
import { facing } from "@/box/solid";

/** The closed box is seen from a little further away, so that it does not crowd the words around it. */
export const shrink = (fold: number): number => 1 - 0.13 * during(fold, 0.1, 0.7);

/**
 * Where the eye stands over the page. At the start the blank lies exactly where
 * the page shows it. While it folds it turns around the middle of the closed
 * box and rises far enough that no part of it dips below the page.
 */
export function viewOver(blank: Blank, fold: number, pose: readonly Mat[], turned: { yaw: number; pitch: number }): Mat {
  const share = during(fold, 0.04, 0.62);
  const face = (id: string) => (blank.panels.find((panel) => panel.id === id) ?? blank.panels[0]).face;
  const front = face("front");
  const deep = face("left").w;
  const { x, y, w, h } = blank.bounds;
  const middle = [front.x + front.w / 2 - x - w / 2, y + h / 2 - front.y - front.h / 2] as const;
  const turn = facing({ yaw: 28 * share + turned.yaw, pitch: 15 * share + turned.pitch });
  const around = join(move(0, 0, -deep / 2), join(turn, move(-middle[0], -middle[1], deep / 2)));
  const lowest = corners(blank, pose).reduce((low, point) => Math.min(low, apply(around, point)[2]), 0);
  return join(move(0, 0, 12 * share - lowest), around);
}
