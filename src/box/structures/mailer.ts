// A mailing box from one piece, without glue: the side walls roll over the ears
// of the front and back walls and lock in the base with small tabs.
import { assemble, type Blank, during, type Measures, overbend, type Part, tuck } from "../blank";
import { radians, turnAbout } from "../matrix";
import { clamp, mirrored, type Point, rounded } from "../shapes";
import { box } from "./walls";

/** What the two rolled edges take away from the width inside. */
export const rolled = (board: number): number => 2 * (3 * board + 0.3 + board * 0.1) + 1;

export function mailer(measures: Measures): Blank {
  const { w, d, h, board } = measures;
  const play = 0.3 + board * 0.1;
  // From outside in: the side wall, an ear, the wall that rolled over.
  const roll = 3 * board + play;
  const inset = board + play / 2;
  const side = h - board;
  const inner = side - board - play;
  const deep = d - board - play;
  const ear = Math.min(d / 2 - board - 1, h * 1.15, 80);
  const margin = board + play;
  const tabWide = clamp(d * 0.16, 6, 30);
  const tabs = [d * 0.29, d * 0.71];
  const slots = tabs.map((y) => box(roll - board - play / 2, roll + play / 2, y - tabWide / 2 - play / 2, y + tabWide / 2 + play / 2));

  const ears = (t: number) => 90 * during(t, 0.02, 0.15);
  const walls = (t: number) => 90 * during(t, 0.08, 0.27);
  const sides = (t: number) => 90 * during(t, 0.24, 0.41);
  // One side after the other: a high wall needs the whole width while it comes over.
  const over = (later: number) => (t: number) => 90 * during(t, 0.36 + later, 0.46 + later);
  const down = (later: number) => (t: number) => 90 * during(t, 0.4 + later, 0.51 + later);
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

  const innerWall: Point[] = [[-side - roll, margin], [-side - roll - inner, margin]];
  for (const y of tabs) {
    innerWall.push([-side - roll - inner, y - tabWide / 2], [-side - roll - inner - margin, y - tabWide / 2 + Math.min(1, tabWide * 0.1)], [-side - roll - inner - margin, y + tabWide / 2 - Math.min(1, tabWide * 0.1)], [-side - roll - inner, y + tabWide / 2]);
  }
  innerWall.push([-side - roll - inner, d - margin], [-side - roll, d - margin]);

  const lidTop = d + h;
  const front = lidTop + deep;
  const gap = roll + 2 * play;
  const flap = Math.min(h - 2 * board - 2 * play, deep * 0.7);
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
    { id: "front", name: "Front", on: "base", hinge: [[inset, 0], [w - inset, 0]], outline: box(inset, w - inset, -h, 0), fold: walls },
    { id: "back", name: "Back", on: "base", hinge: [[inset, d], [w - inset, d]], outline: box(inset, w - inset, d, d + h), fold: walls },
    ...both({ id: "front-ear-left", name: "Ear", kind: "flap", on: "front", hinge: [[inset, -margin], [inset, -(h - 2 * board - play)]], outline: earShape(inset, -margin, -(h - 2 * board - play), ear), fold: ears }).map((part) => ({ ...part, on: "front" })),
    ...both({ id: "back-ear-left", name: "Ear", kind: "flap", on: "back", hinge: [[inset, d + margin], [inset, d + h - 2 * board - play]], outline: earShape(inset, d + margin, d + h - 2 * board - play, ear), fold: ears }).map((part) => ({ ...part, on: "back" })),
    ...both({ id: "left-side", name: "Left side", on: "base", hinge: [[0, 0], [0, d]], outline: box(-side, 0, 0, d), fold: sides }).map((part) => ({ ...part, on: "base" })),
    ...both({ id: "left-roll", name: "Rolled edge", kind: "flap", on: "left-side", hinge: [[-side, margin], [-side, d - margin]], outline: box(-side - roll, -side, margin, d - margin), fold: over(0) }).map((part, index) => ({ ...part, fold: over(index * 0.12) })),
    ...both({ id: "left-inner", name: "Inner side", kind: "flap", on: "left-roll", hinge: [[-side - roll, margin], [-side - roll, d - margin]], outline: innerWall, fold: down(0) }).map((part, index) => ({ ...part, fold: down(index * 0.12) })),
    { id: "lid", name: "Lid", on: "back", hinge: [[inset, lidTop], [w - inset, lidTop]], outline: box(0, w, lidTop, front), fold: lid },
    { id: "lid-tab", name: "Tuck-in tab", kind: "flap", on: "lid", hinge: [[gap, front], [w - gap, front]], outline: rounded(box(gap, w - gap, front, front + flap), [0, 0, 1, 1]), fold: (t) => tuck(lid(t), beyond) },
    ...both({ id: "lock-left", name: "Lock", kind: "flap", on: "lid-tab", hinge: [[gap, front + margin], [gap, front + flap - play]], outline: lockShape, fold: locks }).map((part) => ({ ...part, on: "lid-tab" })),
  ];
  return assemble(parts, {
    steps: [
      { until: 0.02, text: "Score the blue lines, then cut along the red ones." },
      { until: 0.27, text: "Turn in the four ears and raise the front and back walls." },
      { until: 0.63, text: "Raise the sides, roll them over the ears and press the tabs into the slots of the base." },
      { until: 1, text: "Turn in the locks of the lid and tuck its tab in behind the front." },
    ],
    rulers: [
      { measure: "w", from: [0, front], to: [w, front], side: "bottom", clear: flap },
      { measure: "d", from: [w, lidTop], to: [w, front], side: "right" },
      { measure: "h", from: [w - inset, -h], to: [w - inset, 0], side: "right", clear: ear },
    ],
    view: { yaw: 34, pitch: 34 },
  });
}
