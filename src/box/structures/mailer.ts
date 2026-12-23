// A mailing box from one piece, without glue: the side walls roll over the ears
// of the front and back walls and lock in the base with small tabs.
import { assemble, type Blank, during, type Measures, overbend, type Part, tuck } from "../blank";
import { radians, turnAbout } from "../matrix";
import { clamp, mirrored, type Point, rounded } from "../shapes";
import { box, spans } from "./walls";

/** The air around everything that slides here. A little more than elsewhere: three layers have to go past each other. */
const looseness = (board: number): number => 0.3 + board * 0.1;
/** What the two rolled edges take away from the width: the side wall, an ear and the wall that came over, on both sides. */
export const rolled = (board: number): number => 2 * (3 * board + looseness(board)) + 1;
/** The locks of the lid stand beside the rolled edges, each with air on both sides. So much is gone from the width in the end. */
export const locked = (board: number): number => 2 * (4 * board + 3 * looseness(board));

export function mailer(measures: Measures): Blank {
  const { h, board } = measures;
  const { w, d, h: up } = spans(measures);
  const half = board / 2;
  const play = looseness(board);
  // From the middle of the side wall to the middle of the wall that rolled over. An ear stands between them.
  const roll = 2 * board + play;
  const inset = board + play / 2;
  // The rolled edge lies right under the lid, and the inner wall ends just above the base.
  const side = up - board;
  const inner = side - half - play;
  const deep = d - board - play;
  const ear = Math.min(d / 2 - 1, h * 1.15, 80);
  /** Parts that stand on the base or beside a wall stay clear of it. */
  const margin = half + play;
  const tabs = [d * 0.29, d * 0.71];
  // In a very narrow box two tabs of the usual width would run into each other.
  const tabWide = Math.min(clamp(d * 0.16, 6, 30), d * 0.42 - 2 - play);
  // Through the base, until they are level with its outside.
  const tabLong = board + play;
  const slots = tabs.map((y) => box(roll - half - play / 2, roll + half + play / 2, y - tabWide / 2 - play / 2, y + tabWide / 2 + play / 2));

  const ears = (t: number) => 90 * during(t, 0.02, 0.15);
  const walls = (t: number) => 90 * during(t, 0.08, 0.27);
  const sides = (t: number) => 90 * during(t, 0.24, 0.41);
  // One side after the other: a high wall needs the whole width while it comes over.
  // The rolled edge stops a little early. The inner wall then hangs straight down
  // with its tabs right above the slots, and both are pressed into place.
  const lift = (Math.asin(Math.min(0.7, (board + 0.3) / roll)) * 180) / Math.PI;
  const over = (later: number) => (t: number) => (90 - lift) * during(t, 0.36 + later, 0.45 + later) + lift * during(t, 0.49 + later, 0.53 + later);
  const down = (later: number) => (t: number) => Math.min((90 + lift) * during(t, 0.4 + later, 0.49 + later), 180 - over(later)(t));
  const lid = (t: number) => 90 * during(t, 0.64, 1);
  const locks = (t: number) => 90 * during(t, 0.57, 0.7);

  /** An ear on the left end of a wall that begins at `y` and runs away from the base in the direction `way`. */
  const earShape = (x: number, near: number, far: number, long: number): Point[] => {
    const slope = (far - near) * 0.1;
    const round = Math.min(Math.abs(far - near), long) * 0.3;
    return rounded(
      [
        [x, near],
        [x, far],
        [x - long, far - slope],
        [x - long, near + slope],
      ],
      [0, 0, round, round],
    );
  };
  const both = (part: Omit<Part, "id" | "hinge" | "outline"> & { id: string; hinge: readonly [Point, Point]; outline: readonly Point[] }): Part[] => {
    const other = (id: string | undefined) => (id === "left-side" ? "right-side" : id?.replace("left", "right"));
    const mirror = ([x, y]: Point): Point => [w - x, y];
    return [part, { ...part, id: part.id.replace("left", "right"), on: other(part.on), name: part.name.replace("Left", "Right"), hinge: [mirror(part.hinge[0]), mirror(part.hinge[1])], outline: mirrored(part.outline, w / 2) }];
  };

  const [rim, brink] = [-side - roll, -side - roll - inner];
  const innerWall: Point[] = [[rim, margin], [brink, margin]];
  for (const y of tabs) {
    const slim = Math.min(1, tabWide * 0.1);
    innerWall.push([brink, y - tabWide / 2], [brink - tabLong, y - tabWide / 2 + slim], [brink - tabLong, y + tabWide / 2 - slim], [brink, y + tabWide / 2]);
  }
  innerWall.push([brink, d - margin], [rim, d - margin]);

  const lidTop = d + up;
  const front = lidTop + deep;
  // The locks stand beside the inner walls.
  const gap = 3 * (board + play);
  const flap = Math.min(up - half - 2 * play, deep * 0.7);
  const lock = Math.min(d * 0.24, h * 0.8, 30);
  const beyond = overbend(flap, deep);
  // While the lid comes down, the tab leans in further than a right angle. The
  // locks are cut slanted, so that they stay clear of the lid then.
  const slant = lock * Math.tan(radians(beyond));
  const lockShape = rounded(
    [
      [gap, front + margin],
      [gap, front + flap - play],
      [gap - lock, front + flap - play - flap * 0.08],
      [gap - lock, front + margin + slant],
    ],
    [0, 0, Math.min(flap, lock) * 0.25, Math.min(flap, lock) * 0.16],
  );

  const parts: Part[] = [
    { id: "base", name: "Base", outline: box(0, w, 0, d), holes: [...slots, ...slots.map((slot) => mirrored(slot, w / 2))], stand: (t) => turnAbout([w / 2, -d / 2, 0], [1, 0, 0], radians(90 * during(t, 0, 0.5))) },
    // The lid closes behind the front wall, so that one ends level with the outside of the lid.
    { id: "front", name: "Front", on: "base", hinge: [[inset, 0], [w - inset, 0]], outline: box(inset, w - inset, half - h, 0), fold: walls },
    { id: "back", name: "Back", on: "base", hinge: [[inset, d], [w - inset, d]], outline: box(inset, w - inset, d, lidTop), fold: walls },
    ...both({ id: "front-ear-left", name: "Ear", kind: "flap", on: "front", hinge: [[inset, -margin], [inset, -inner]], outline: earShape(inset, -margin, -inner, ear), fold: ears }).map((part) => ({ ...part, on: "front" })),
    ...both({ id: "back-ear-left", name: "Ear", kind: "flap", on: "back", hinge: [[inset, d + margin], [inset, d + inner]], outline: earShape(inset, d + margin, d + inner, ear), fold: ears }).map((part) => ({ ...part, on: "back" })),
    ...both({ id: "left-side", name: "Left side", on: "base", hinge: [[0, 0], [0, d]], outline: box(-side, 0, 0, d), fold: sides }).map((part) => ({ ...part, on: "base" })),
    ...both({ id: "left-roll", name: "Rolled edge", kind: "flap", on: "left-side", hinge: [[-side, margin], [-side, d - margin]], outline: box(rim, -side, margin, d - margin), fold: over(0) }).map((part, index) => ({ ...part, fold: over(index * 0.1) })),
    ...both({ id: "left-inner", name: "Inner side", kind: "flap", on: "left-roll", hinge: [[rim, margin], [rim, d - margin]], outline: innerWall, fold: down(0) }).map((part, index) => ({ ...part, fold: down(index * 0.1) })),
    // The lid covers the side walls, over their whole thickness.
    { id: "lid", name: "Lid", on: "back", hinge: [[inset, lidTop], [w - inset, lidTop]], outline: box(-half, w + half, lidTop, front), fold: lid },
    { id: "lid-tab", name: "Tuck-in tab", kind: "flap", on: "lid", hinge: [[gap, front], [w - gap, front]], outline: rounded(box(gap, w - gap, front, front + flap), [0, 0, 1, 1]), fold: (t) => tuck(lid(t), beyond) },
    ...both({ id: "lock-left", name: "Lock", kind: "flap", on: "lid-tab", hinge: [[gap, front + margin], [gap, front + flap - play]], outline: lockShape, fold: locks }).map((part) => ({ ...part, on: "lid-tab" })),
  ];
  return assemble(parts, {
    board,
    steps: [
      { until: 0.02, text: "Score the blue lines, then cut along the red ones." },
      { until: 0.27, text: "Turn in the four ears and raise the front and back walls." },
      { until: 0.63, text: "Raise the sides, roll them over the ears and press the tabs into the slots of the base." },
      { until: 1, text: "Turn in the locks of the lid and tuck its tab in behind the front." },
    ],
    rulers: [
      { measure: "w", from: [-half, front], to: [w + half, front], side: "bottom", clear: flap },
      // From the outside of the back to the outside of the front, which stands before the lid.
      { measure: "d", from: [w + half, lidTop - half], to: [w + half, lidTop + d + half], side: "right" },
      { measure: "h", from: [w - inset, half - h], to: [w - inset, half], side: "right", clear: ear },
    ],
    view: { yaw: 34, pitch: 34 },
  });
}
