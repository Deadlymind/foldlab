// Parts that several boxes share: the four walls that wrap around, and an end
// with its tuck-in tab and the two small flaps under it.
import { during, type Measures, overbend, type Part, tuck } from "../blank";
import { clamp, flipped, type Point, rounded } from "../shapes";

export const lapOf = ({ w }: Pick<Measures, "w">): number => Math.min(clamp(7 + w * 0.05, 6, 22), w * 0.3);

export const box = (x0: number, x1: number, y0: number, y1: number): Point[] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];

/** Where the walls stand in the row. The front is at the right end, from 0 to its width. */
export function places({ w, d, board }: Measures, even = false) {
  const right = even ? d : d - board;
  return { back: -d - w, right: -d - w - right, deep: right };
}

type Tube = {
  /** The side walls stop short of the edge where small flaps are hung on them. */
  top?: boolean;
  bottom?: boolean;
  /** Both side walls equally deep. The glue flap is then pushed in instead. */
  even?: boolean;
  /** The moments between which the walls go round. */
  from?: number;
  to?: number;
};

/**
 * Glue flap, right side, back, left side and front in one row. The lid hangs on
 * the back and tucks in behind the front, so the front shows no cut edge. The
 * right side is one thickness narrower: its glue flap ends up inside the front.
 */
export function tube(measures: Measures, { top = false, bottom = false, even = false, from = 0, to = 0.4 }: Tube): Part[] {
  const { w, d, h, board } = measures;
  const lap = lapOf(measures);
  const at = places(measures, even);
  const span = to - from;
  const fold = (a: number, b: number) => (t: number) => 90 * during(t, from + span * a, from + span * b);
  const y0 = top ? board : 0;
  const y1 = bottom ? h - board : h;
  const slope = Math.min(lap * 0.5, h * 0.08);
  return [
    { id: "front", name: "Front", outline: box(0, w, 0, h) },
    { id: "left", name: "Left side", on: "front", hinge: [[0, y0], [0, y1]], outline: box(-d, 0, y0, y1), fold: fold(0.24, 1) },
    { id: "back", name: "Back", on: "left", hinge: [[-d, y0], [-d, y1]], outline: box(at.back, -d, 0, h), fold: fold(0.08, 0.8) },
    { id: "right", name: "Right side", on: "back", hinge: [[at.back, y0], [at.back, y1]], outline: box(at.right, at.back, y0, y1), fold: fold(0, 0.66) },
    {
      id: "glue",
      name: "Glue flap",
      kind: "glue",
      on: "right",
      hinge: [[at.right, y0], [at.right, y1]],
      outline: [
        [at.right, y0],
        [at.right, y1],
        [at.right - lap, y1 - slope],
        [at.right - lap, y0 + slope],
      ],
      fold: fold(0, 0.5),
      sink: even ? board : 0,
    },
  ];
}

/** How long the small flaps under a cover are. */
export const flapOf = ({ w, d }: Pick<Measures, "w" | "d">): number => Math.min(w / 2 - 1, d * 0.8);

/** A tuck-in end: small flaps on the side walls, a cover on the back with a tab that goes in behind the front. */
export function end(measures: Measures, which: "top" | "bottom", from: number, to: number, even = false): Part[] {
  const { w, d, h, board } = measures;
  const at = places(measures, even);
  const deep = d - board;
  const narrow = Math.min(0.5, w * 0.01);
  const slit = Math.min(1.2, w * 0.03);
  const tab = clamp(Math.min(d * 0.42, h * 0.3), 4, 18);
  const over = overbend(tab, deep);
  const long = flapOf(measures);
  const span = to - from;
  const small = (t: number) => 90 * during(t, from, from + span * 0.42);
  const lid = (t: number) => 90 * during(t, from + span * 0.24, to);
  const [x0, x1] = [at.back, -d];

  const cover: Point[] = [
    [x0, 0],
    [x1, 0],
    [x1 - narrow, -deep],
    [x0 + narrow, -deep],
  ];
  const round = Math.min(tab * 0.85, w * 0.24);
  const tongue = rounded(box(x0 + narrow + slit, x1 - narrow - slit, -deep - tab, -deep), [round, round, 0, 0]);
  /**
   * How much room the tab needs behind the front while it slides in, at a
   * distance along the small flap. The tab has round corners, so it is little
   * at first; it stands furthest off when its lower edge arrives.
   */
  const room = (along: number): number => {
    const u = clamp(along - slit, 0, round);
    const reach = tab - round + Math.sqrt(round * round - (round - u) ** 2);
    return d - Math.sqrt(deep * deep - Math.min(reach, deep * 0.9) ** 2) + 0.6;
  };
  /** The edge next to the cover stays nearly straight, the one next to the front makes room for the tab. */
  const wing = (near: number, far: number): Point[] => {
    const way = Math.sign(far - near);
    const wide = Math.abs(far - near);
    const steps = [0.8 * slit, slit + round * 0.16, slit + round * 0.42, slit + round].filter((along) => along < long * 0.9);
    const back = Math.min(room(long), wide * 0.5);
    const big = Math.min(long * 0.3, wide * 0.34);
    return rounded(
      [
        [near, board],
        [far, board],
        ...steps.map((along): Point => [far - way * Math.min(room(along), back), board - along]),
        [far - way * back, board - long],
        [near + way * Math.min(wide * 0.06, 2.5), board - long],
      ],
      [0, 0, ...steps.map(() => 0), big, big * 0.5],
    );
  };

  const down = which === "bottom";
  const put = (shape: readonly Point[]): Point[] => (down ? flipped(shape, h / 2) : [...shape]);
  const level = (y: number): number => (down ? h - y : y);
  const name = down ? "bottom" : "top";
  const cap = down ? "base" : "lid";
  return [
    { id: `${name}-left`, name: "Small flap", kind: "flap", on: "left", hinge: [[-d, level(board)], [0, level(board)]], outline: put(wing(-d, 0)), fold: small },
    { id: `${name}-right`, name: "Small flap", kind: "flap", on: "right", hinge: [[at.right, level(board)], [at.back, level(board)]], outline: put(wing(at.back, at.right)), fold: small },
    { id: cap, name: down ? "Base" : "Lid", on: "back", hinge: [[x0, level(0)], [x1, level(0)]], outline: put(cover), fold: lid },
    { id: `${cap}-tab`, name: "Tuck-in tab", kind: "flap", on: cap, hinge: [[x0 + narrow + slit, level(-deep)], [x1 - narrow - slit, level(-deep)]], outline: put(tongue), fold: (t) => tuck(lid(t), over) },
  ];
}
