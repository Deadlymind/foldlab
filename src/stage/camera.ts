// Where the eye stands. A flat blank is seen squarely from the front, exactly as
// it lies on the drawing; while it folds, the view swings round to where the
// closed box looks best. What the user turns is added to that.
import { type Blank, corners, during } from "@/box/blank";
import { applyTurn, join, type Mat, minus, move } from "@/box/matrix";
import { centreOf, facing } from "@/box/solid";
import type { Camera } from "./stage";

export type Orbit = { yaw: number; pitch: number; zoom: number; x: number; y: number };
export const front: Orbit = { yaw: 0, pitch: 0, zoom: 1, x: 0, y: 0 };

/** The turn of the view at a moment of the folding. */
export const angleAt = (blank: Blank, t: number, orbit: Orbit) => {
  const share = during(t, 0.03, 0.6);
  return { yaw: blank.view.yaw * share + orbit.yaw, pitch: Math.max(-89, Math.min(89, blank.view.pitch * share + orbit.pitch)) };
};

/** The part of the pane that the box fills as long as nobody has turned it, and how far away the eye is, in multiples of the size of the box. */
const room = 0.86;
export const farAway = 5.2;

type Frame = { /** The radius of the ball around the box. */ reach: number; /** The width and height of what the pane has to show. */ across: number; tall: number };
const frames = new WeakMap<Blank, Frame[]>();
function measure(blank: Blank, t: number): Frame {
  const points = corners(blank, blank.pose(t));
  const middle = centreOf(points);
  const out = points.map((point) => minus(point, middle));
  const reach = Math.max(...out.map((point) => Math.hypot(...point)));
  const turn = facing(angleAt(blank, t, front));
  const eye = reach * farAway;
  let across = 0;
  let tall = 2.04 * reach;
  for (const point of out) {
    const [x, y, z] = applyTurn(turn, point);
    // As it stands it keeps a margin. However it is turned, it stays in the pane.
    across = Math.max(across, (2 * Math.abs(x)) / (1 - z / eye) / room, (2 * Math.hypot(point[0], point[2])) / (1 - Math.abs(point[1]) / eye));
    tall = Math.max(tall, (2 * Math.abs(y)) / (1 - z / eye) / room);
  }
  return { reach, across, tall };
}
/** What the pane has to hold at a moment of the folding, in millimetres. */
export function frameAt(blank: Blank, t: number): Frame {
  const list = frames.get(blank) ?? Array.from({ length: 21 }, (_, index) => measure(blank, index / 20));
  frames.set(blank, list);
  const at = t * 20;
  const index = Math.min(19, Math.floor(at));
  const between = (key: keyof Frame) => list[index][key] + (list[index + 1][key] - list[index][key]) * (at - index);
  return { reach: between("reach"), across: between("across"), tall: between("tall") };
}

export function cameraFor(blank: Blank, t: number, pose: readonly Mat[], orbit: Orbit, width: number, height: number): Camera {
  const middle = centreOf(corners(blank, pose));
  const { reach, across, tall } = frameAt(blank, t);
  const flat = 1 - during(t, 0, 0.5);
  // Flat on the table nobody turns it, so only its width and height count.
  const sheet = Math.min(width / blank.bounds.w, height / blank.bounds.h) * room;
  const scale = (Math.min(width / across, height / tall) * (1 - flat) + sheet * flat) * orbit.zoom;
  const view = join(facing(angleAt(blank, t, orbit)), move(-middle[0], -middle[1], -middle[2]));
  return { view, scale, centre: [width / 2 + orbit.x, height / 2 + orbit.y], distance: reach * farAway };
}
/** The height of the lowest point, for the table under the box. */
export const lowest = (blank: Blank, pose: readonly Mat[]): number => corners(blank, pose).reduce((low, point) => Math.min(low, point[1]), Number.POSITIVE_INFINITY);
