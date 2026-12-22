// Two trays from two pieces of board: one holds, the other is its lid.
import { assemble, type Blank, during, type Measures, type Part } from "../blank";
import { join, type Mat, move, radians, turn } from "../matrix";
import { clamp, type Point, rounded } from "../shapes";
import { box } from "./walls";

const mirror = (shape: readonly Point[], x: number): Point[] => shape.map(([a, b]): Point => [2 * x - a, b]).reverse();

/** Four walls around a floor at (x, y). The corner tabs hang on the side walls and are glued behind the front and back. */
function piece(prefix: "" | "lid-", names: readonly [floor: string, front: string, back: string], x: number, y: number, w: number, d: number, h: number, board: number, upsideDown: boolean, stand: (t: number) => Mat): Part[] {
  const tab = clamp(Math.min(w * 0.24, h * 1.1), 5, 22);
  const id = (name: string) => prefix + name;
  const corner = (t: number) => 90 * during(t, 0.02, 0.18);
  const sides = (t: number) => 90 * during(t, 0.1, 0.32);
  const ends = (t: number) => 90 * during(t, 0.26, 0.46);
  const chamfer = Math.min(tab * 0.35, h * 0.2);
  // Hung on the left wall, above its upper end.
  const above = rounded(
    [
      [x - h, y + board],
      [x, y + board],
      [x - chamfer, y + board - tab],
      [x - h + chamfer * 0.4, y + board - tab],
    ],
    [0, 0, chamfer * 0.6, chamfer * 0.6],
  );
  const below = above.map(([a, b]): Point => [a, 2 * y + d - b]).reverse();
  const left = box(x - h, x, y + board, y + d - board);
  const middle = x + w / 2;
  // On the lid the front hangs below the floor of the pattern, on the tray above it: print then reads upright on both.
  const [near, far] = upsideDown ? [names[2], names[1]] : [names[1], names[2]];
  const [nearId, farId] = upsideDown ? ["back", "front"] : ["front", "back"];
  const parts: Part[] = [
    { id: id(prefix ? "top" : "base"), name: names[0], outline: box(x, x + w, y, y + d), stand },
    { id: id("left"), name: prefix ? "Left side of the lid" : "Left side", on: id(prefix ? "top" : "base"), hinge: [[x, y + board], [x, y + d - board]], outline: left, fold: sides },
    { id: id("right"), name: prefix ? "Right side of the lid" : "Right side", on: id(prefix ? "top" : "base"), hinge: [[x + w, y + board], [x + w, y + d - board]], outline: mirror(left, middle), fold: sides },
    { id: id(nearId), name: near, on: id(prefix ? "top" : "base"), hinge: [[x, y], [x + w, y]], outline: box(x, x + w, y - h, y), fold: ends },
    { id: id(farId), name: far, on: id(prefix ? "top" : "base"), hinge: [[x, y + d], [x + w, y + d]], outline: box(x, x + w, y + d, y + d + h), fold: ends },
  ];
  for (const [name, shape, level] of [
    ["above", above, y + board],
    ["below", below, y + d - board],
  ] as const) {
    parts.push(
      { id: id(`tab-left-${name}`), name: "Glue tab", kind: "glue", on: id("left"), hinge: [[x - h, level], [x, level]], outline: shape, fold: corner },
      { id: id(`tab-right-${name}`), name: "Glue tab", kind: "glue", on: id("right"), hinge: [[x + w, level], [x + w + h, level]], outline: mirror(shape, middle), fold: corner },
    );
  }
  return parts;
}

export function tray(measures: Measures): Blank {
  const { w, d, h, board } = measures;
  // The lid goes over the tray with a little air around it. Its corner tabs are glued behind its front and back, and need room there.
  const more = 2 * (board + 0.4 + board * 0.15);
  const lidW = w + more;
  const lidD = d + more + 2 * board;
  const lidH = clamp(h * 0.42, Math.min(12, h), Math.min(60, h));
  const gap = 8;
  // Two pieces side by side or one above the other, whichever is closer to a square.
  const lean = (a: number, b: number): number => Math.max(a, b) / Math.min(a, b);
  const beside = lean(w + 2 * h + gap + lidW + 2 * lidH, Math.max(d + 2 * h, lidD + 2 * lidH));
  const above = lean(Math.max(w + 2 * h, lidW + 2 * lidH), d + 2 * h + gap + lidD + 2 * lidH);
  const stacked = above < beside;
  const lidX = stacked ? (w - lidW) / 2 : w + h + gap + lidH;
  const lidY = stacked ? -h - gap - lidH - lidD : (d - lidD) / 2;
  const x0 = Math.min(-h, lidX - lidH);
  const x1 = Math.max(w + h, lidX + lidW + lidH);
  const y0 = Math.min(-h, lidY - lidH);
  const y1 = Math.max(d + h, lidY + lidD + lidH);
  const centre: Point = [(x0 + x1) / 2, (y0 + y1) / 2];

  /**
   * From its place on the sheet to its place in the box. The middle of the piece
   * is the pivot; it goes up or down first and sideways after that, if asked to.
   */
  const travel =
    (middle: Point, angle: number, how: (t: number) => { turned: number; sideways: number; upright: number; level: number }) =>
    (t: number): Mat => {
      const { turned, sideways, upright, level } = how(t);
      const [x, y] = [middle[0], -middle[1]];
      const at = move(x + (centre[0] - x) * sideways, y + (level - centre[1] - y) * upright, 0);
      return join(at, join(turn([1, 0, 0], radians(angle * turned)), move(-x, -y, 0)));
    };
  const top = h / 2 + board;
  // High enough for the tray to turn underneath, if the lid starts right above it.
  const hover = Math.max(top + lidH + Math.max(8, h * 0.25), stacked ? Math.hypot(d / 2, h) - h / 2 + Math.hypot(lidD / 2, lidH) + 4 : 0);
  const aside = (t: number) => during(t, 0.66, 0.83);
  return assemble(
    [
      ...piece("", ["Base", "Front", "Back"], 0, 0, w, d, h, board, false, travel([w / 2, d / 2], 90, (t) => {
        const turned = during(t, 0.5, 0.68);
        return { turned, upright: turned, sideways: aside(t), level: -h / 2 };
      })),
      ...piece("lid-", ["Lid", "Front of the lid", "Back of the lid"], lidX, lidY, lidW, lidD, lidH, board, true, travel([lidX + lidW / 2, lidY + lidD / 2], -90, (t) => {
        return { turned: during(t, 0.5, 0.68), upright: during(t, 0.42, 0.58), sideways: aside(t), level: hover + (top - hover) * during(t, 0.81, 1) };
      })),
    ],
    {
      steps: [
        { until: 0.02, text: "Score the blue lines, then cut along the red ones." },
        { until: 0.44, text: "Turn in the corner tabs, raise the walls and glue the tabs behind the front and back." },
        { until: 1, text: "Set the lid over the tray." },
      ],
      rulers: [
        { measure: "w", from: [0, d + h], to: [w, d + h], side: "bottom" },
        { measure: "d", from: [-h, 0], to: [-h, d], side: "left" },
        { measure: "h", from: [0, d], to: [0, d + h], side: "left", clear: h },
      ],
      view: { yaw: 34, pitch: 30 },
    },
  );
}
