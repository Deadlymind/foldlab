// Where the eye stands. A flat blank is seen squarely from the front, exactly as
// it lies on the drawing; while it folds, the view swings round to where the
// closed box looks best. What the user turns is added to that.
import { type Blank, corners, during } from "@/box/blank";
import { join, type Mat, move } from "@/box/matrix";
import { centreOf, facing } from "@/box/solid";
import type { Camera } from "./stage";

export type Orbit = { yaw: number; pitch: number; zoom: number; x: number; y: number };
export const front: Orbit = { yaw: 0, pitch: 0, zoom: 1, x: 0, y: 0 };

/** The turn of the view at a moment of the folding. */
export const angleAt = (blank: Blank, t: number, orbit: Orbit) => {
  const share = during(t, 0.03, 0.6);
  return { yaw: blank.view.yaw * share + orbit.yaw, pitch: Math.max(-89, Math.min(89, blank.view.pitch * share + orbit.pitch)) };
};

const fits = new WeakMap<Blank, number[]>();
/** The radius of the ball around the box, for a row of moments. The view keeps it in the frame. */
export function reachAt(blank: Blank, t: number): number {
  let list = fits.get(blank);
  if (!list) {
    list = Array.from({ length: 21 }, (_, index) => {
      const points = corners(blank, blank.pose(index / 20));
      const middle = centreOf(points);
      return Math.max(...points.map((point) => Math.hypot(point[0] - middle[0], point[1] - middle[1], point[2] - middle[2])));
    });
    fits.set(blank, list);
  }
  const at = t * 20;
  const index = Math.min(19, Math.floor(at));
  return list[index] + (list[index + 1] - list[index]) * (at - index);
}

/** The part of the pane that a folded box may fill, and how far away the eye is, in multiples of the size of the box. */
const room = 0.86;
const roomier = 1.12;
export const farAway = 5.2;
/** The side of a square around the folded box, in millimetres, that fits the pane exactly as the camera below shows it. */
export const frameAt = (blank: Blank, t: number): number => (2 * reachAt(blank, t)) / (roomier * room);

export function cameraFor(blank: Blank, t: number, pose: readonly Mat[], orbit: Orbit, width: number, height: number): Camera {
  const middle = centreOf(corners(blank, pose));
  const reach = reachAt(blank, t);
  const flat = 1 - during(t, 0, 0.5);
  // Flat on the table it may fill the pane by its real width and height; a folded box needs its whole ball.
  const ball = Math.min(width, height) / (2 * reach);
  const sheet = Math.min(width / blank.bounds.w, height / blank.bounds.h);
  const scale = (ball * roomier * (1 - flat) + sheet * flat) * room * orbit.zoom;
  const view = join(facing(angleAt(blank, t, orbit)), move(-middle[0], -middle[1], -middle[2]));
  return { view, scale, centre: [width / 2 + orbit.x, height / 2 + orbit.y], distance: reach * farAway };
}
/** The height of the lowest point, for the table under the box. */
export const lowest = (blank: Blank, pose: readonly Mat[]): number => corners(blank, pose).reduce((low, point) => Math.min(low, point[1]), Number.POSITIVE_INFINITY);
