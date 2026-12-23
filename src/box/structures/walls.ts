// Parts that several boxes share: the four walls that wrap around, and an end
// with its tuck-in tab and the two small flaps under it.
import { air, during, type Measures, overbend, type Part, tuck } from "../blank";
import { clamp, flipped, type Point, rounded } from "../shapes";

/**
 * How far the creases of opposite walls are apart. The outside of a wall is
 * half a thickness beyond its crease, so this is what was typed less one thickness.
 */
export const spans = ({ w, d, h, board }: Measures) => ({ w: w - board, d: d - board, h: h - board });

export const lapOf = ({ w }: Pick<Measures, "w">): number => Math.min(clamp(7 + w * 0.05, 6, 22), w * 0.3);

export const box = (x0: number, x1: number, y0: number, y1: number): Point[] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];

/**
 * Where the walls stand in the row. The front is at the right end; its crease
 * is at 0. The right side is one thickness narrower than the left one, because
 * its glue flap ends up inside the front.
 */
export function places(measures: Measures) {
  const { w, d } = spans(measures);
  return { back: -d - w, right: -d - w - (d - measures.board) };
}

/** The tab that a cover tucks in behind the front, seen from its crease. */
function tongueOf({ w, d, h, board }: Measures) {
  const narrow = Math.min(0.5, w * 0.01);
  const long = clamp(Math.min(d * 0.42, h * 0.3), 4, 18);
  // It goes in between the side walls. Half of their thickness stands on this side of their creases.
  const inset = board / 2 + narrow + Math.min(1.2, w * 0.03);
  const round = Math.min(long * 0.85, (w - board - 2 * inset) * 0.4);
  /** How far it reaches down at a distance from its side. */
  const reach = (from: number): number => {
    const u = clamp(from, 0, round);
    return long - round + Math.sqrt(Math.max(0, round * round - (round - u) ** 2));
  };
  return { narrow, inset, long, round, reach };
}

type Tube = {
  /** The side walls stop short of the edge where small flaps are hung on them. */
  top?: boolean;
  bottom?: boolean;
  /** The moments between which the walls go round. */
  from?: number;
  to?: number;
};

/**
 * Glue flap, right side, back, left side and front in one row. The covers hang
 * on the back and tuck in behind the front, so the front shows no cut edge. It
 * is as high as the closed box; the covers lie between it and the back.
 */
export function tube(measures: Measures, { top = false, bottom = false, from = 0, to = 0.4 }: Tube): Part[] {
  const { h, board } = measures;
  const { w, d } = spans(measures);
  const half = board / 2;
  const at = places(measures);
  const span = to - from;
  const fold = (a: number, b: number) => (t: number) => 90 * during(t, from + span * a, from + span * b);
  // From outside in: the cover hangs on the back, and under it lie the small flaps of the sides.
  const [y0, y1] = [top ? half : 0, bottom ? h - half : h];
  const [s0, s1] = [top ? 3 * half : 0, bottom ? h - 3 * half : h];
  const lap = lapOf(measures);
  const glue = [...gluingEdge(measures, top, lap), ...gluingEdge(measures, bottom, lap).map(([along, y]): Point => [along, h - y]).reverse()];
  const x = at.right;
  return [
    { id: "front", name: "Front", outline: box(0, w + half, 0, h) },
    { id: "left", name: "Left side", on: "front", hinge: [[0, s0], [0, s1]], outline: box(-d, 0, s0, s1), fold: fold(0.24, 1) },
    { id: "back", name: "Back", on: "left", hinge: [[-d, s0], [-d, s1]], outline: box(at.back, -d, y0, y1), fold: fold(0.08, 0.8) },
    { id: "right", name: "Right side", on: "back", hinge: [[at.back, s0], [at.back, s1]], outline: box(x, at.back, s0, s1), fold: fold(0, 0.66) },
    { id: "glue", name: "Glue flap", kind: "glue", on: "right", hinge: [[x, glue[0][1]], [x, glue[glue.length - 1][1]]], outline: glue.map(([along, y]): Point => [x - along, y]), fold: fold(0, 0.5) },
  ];
}

/**
 * One end of the glue flap, from its crease to its free edge. It lies behind the
 * front, where the tab of a cover goes in as well. So it stays below the small
 * flap at first and then goes around the round corner of that tab.
 */
function gluingEdge(measures: Measures, covered: boolean, lap: number): Point[] {
  const { h, board } = measures;
  if (!covered) return [[0, 0], [lap, Math.min(lap * 0.5, h * 0.08)]];
  const { inset, round, reach } = tongueOf(measures);
  const clear = air(board) + 0.4;
  const under = 2 * board + 0.3;
  const begins = inset - clear;
  const level = (along: number): number => Math.max(under, along < begins ? 0 : board / 2 + reach(along - begins) + clear);
  if (begins >= lap) return [[0, under], [lap, under]];
  const steps = 10;
  const curve = Array.from({ length: steps + 1 }, (_, step) => begins + round * (1 - Math.cos((step / steps) * (Math.PI / 2)))).filter((along) => along < lap - 0.05);
  const edge: Point[] = [[0, under], [begins, under], ...curve.map((along): Point => [along, level(along)]), [lap, level(lap)]];
  // Where it starts level there is no corner.
  return edge.filter((point, index) => !index || Math.hypot(point[0] - edge[index - 1][0], point[1] - edge[index - 1][1]) > 1e-6);
}

/** How long the small flaps under a cover are, from the crease of their wall. Two of them never meet. */
export const flapOf = (measures: Measures): number => {
  const { w, d } = spans(measures);
  return Math.min(w / 2 - 1, d * 0.8);
};

/** A tuck-in end: small flaps on the side walls, a cover on the back with a tab that goes in behind the front. */
export function end(measures: Measures, which: "top" | "bottom", from: number, to: number): Part[] {
  const { h, board } = measures;
  const { d } = spans(measures);
  const half = board / 2;
  const at = places(measures);
  const { narrow, inset, long: tab, round, reach } = tongueOf(measures);
  // The cover ends where its tab goes down behind the front.
  const deep = d - board - air(board);
  const over = overbend(tab, deep);
  const long = flapOf(measures);
  const span = to - from;
  const small = (t: number) => 90 * during(t, from, from + span * 0.42);
  const lid = (t: number) => 90 * during(t, from + span * 0.24, to);
  const [x0, x1] = [at.back, -d];

  const cover: Point[] = [
    [x0, half],
    [x1, half],
    [x1 - narrow, half - deep],
    [x0 + narrow, half - deep],
  ];
  const tongue = rounded(box(x0 + inset, x1 - inset, half - deep - tab, half - deep), [round, round, 0, 0]);
  /**
   * How far the small flap stays away from the middle of the front, at a
   * distance along the flap. The tab has round corners, so it needs little room
   * at first; it stands furthest off when its lower edge arrives.
   */
  const room = (along: number): number => d - Math.sqrt(deep * deep - Math.min(reach(along - inset), deep * 0.9) ** 2) + half + 0.6;
  /**
   * The edge next to the back only clears that wall, the one next to the front
   * makes room for the tab. `short` is how much earlier the wall ends.
   */
  const wing = (near: number, far: number, short: number): { hinge: [Point, Point]; outline: Point[] } => {
    const way = Math.sign(far - near);
    const wide = Math.abs(far - near);
    const start = 3 * half;
    const clear = half + 0.3;
    const back = Math.min(room(long) - short, wide * 0.5);
    const kept = (from: number): number => Math.max(0, Math.min(from - short, back));
    // The tab begins a little beside the side wall, and there its whole thickness is in the way.
    const begins = inset - 0.3;
    const steps = [[begins, clear], ...[0, 0.05, 0.16, 0.42, 1].map((share) => [begins + (round + 0.3) * share, room(inset + round * share)])].filter(([along]) => along < long * 0.9);
    const big = Math.min(long * 0.3, wide * 0.34);
    const first: Point = [near + way * clear, start];
    const last: Point = [far - way * kept(clear), start];
    return {
      hinge: [first, last],
      outline: rounded(
        [
          first,
          last,
          ...steps.map(([along, from]): Point => [far - way * kept(from), start - along]),
          [far - way * back, start - long],
          [near + way * (clear + Math.min(wide * 0.06, 2.5)), start - long],
        ],
        [0, 0, ...steps.map(() => 0), big, big * 0.5],
      ),
    };
  };

  const down = which === "bottom";
  const level = ([x, y]: Point): Point => [x, down ? h - y : y];
  const put = ({ hinge: [a, b], outline }: { hinge: [Point, Point]; outline: readonly Point[] }): Pick<Part, "hinge" | "outline"> => ({ hinge: [level(a), level(b)], outline: down ? flipped(outline, h / 2) : outline });
  const name = down ? "bottom" : "top";
  const cap = down ? "base" : "lid";
  return [
    { id: `${name}-left`, name: "Small flap", kind: "flap", on: "left", ...put(wing(-d, 0, 0)), fold: small },
    { id: `${name}-right`, name: "Small flap", kind: "flap", on: "right", ...put(wing(at.back, at.right, board)), fold: small },
    { id: cap, name: down ? "Base" : "Lid", on: "back", ...put({ hinge: [cover[0], cover[1]], outline: cover }), fold: lid },
    { id: `${cap}-tab`, name: "Tuck-in tab", kind: "flap", on: cap, ...put({ hinge: [[x0 + inset, half - deep], [x1 - inset, half - deep]], outline: tongue }), fold: (t) => tuck(lid(t), over) },
  ];
}
