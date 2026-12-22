// A box with a pointed roof and a handle. The roof closes by pushing a triangle
// inwards on both sides, the way a milk carton does.
import { assemble, type Blank, during, flat, type Measures, type Part } from "../blank";
import { apply, carry, join, type Mat, move, radians } from "../matrix";
import { clamp, type Point, rounded } from "../shapes";
import { box, end, flapOf, lapOf, places, tube } from "./walls";

/** How far the roof leans in when it is closed. */
const lean = radians(48);
const walls = 0.36;
/** What the handles keep between them, in millimetres. */
const play = 0.1;

export function gable(measures: Measures): Blank {
  const { w, d, h, board } = measures;
  // The two handles stand back to back, so each half of the roof ends one thickness before the middle.
  const roof = (d - 2 * board - play) / 2 / Math.sin(lean);
  const lap = lapOf(measures);
  const high = clamp(w * 0.3, 14, 46);
  const inset = w * 0.13;
  const { back: b, right: r } = places(measures, true);

  // The roof, the triangle on the side and the two slanted pieces between them
  // form a closed chain. For a triangle of height `roof` pushed in by the angle
  // `s`, the roof has to lean by `r`: d·sin r + 2·roof·cos s·cos r = 2·roof.
  const pushed = Math.acos(clamp((2 * roof - d * Math.sin(lean)) / (2 * roof * Math.cos(lean)), -1, 1));
  const push = (t: number): number => pushed * during(t, 0.62, 0.98);
  const leaning = (t: number): number => {
    const a = 2 * roof * Math.cos(push(t));
    return Math.atan2(d, a) - Math.acos(Math.min(1, (2 * roof) / Math.hypot(a, d)));
  };
  const degrees = (angle: number): number => (angle * 180) / Math.PI;
  const closed = (t: number): number => push(t) / pushed;

  const handle = (x0: number): Pick<Part, "outline" | "holes"> => {
    const wide = w - 2 * inset;
    const slot = { w: Math.min(wide * 0.62, 84), h: Math.min(high * 0.44, 26) };
    const cx = x0 + w / 2;
    const cy = -roof - high * 0.54;
    return {
      outline: rounded(box(cx - wide / 2, cx + wide / 2, -roof - high, -roof), [high * 0.42, high * 0.42, 0, 0]),
      holes: [rounded(box(cx - slot.w / 2, cx + slot.w / 2, cy - slot.h / 2, cy + slot.h / 2), [slot.h / 2, slot.h / 2, slot.h / 2, slot.h / 2])],
    };
  };

  /** One slanted piece: it always spans a corner of the walls, the tip of the pushed triangle and an end of the ridge. */
  const slant = (corner: Point, tip: Point, ridge: Point, middle: string, wall: string, cover: string, glued?: { ridge: Point }) => (t: number, placed: (id: string) => Mat): Mat => {
    if (t < walls) return placed(wall);
    const at = carry([flat(corner), flat(tip), flat(ridge)], [apply(placed(wall), flat(corner)), apply(placed(middle), flat(tip)), apply(placed(cover), flat(glued?.ridge ?? ridge))]);
    // It ends up flat against the underside of the roof, unprinted side to unprinted side. In one corner the glue flap lies between them.
    return join(at, move(0, 0, (glued ? 3 : 2) * board * closed(t)));
  };

  const parts: Part[] = [
    ...tube(measures, { bottom: true, even: true, to: walls }),
    ...end(measures, "bottom", 0.34, 0.63, true),
    { id: "roof-front", name: "Front of the roof", on: "front", hinge: [[0, 0], [w, 0]], outline: box(0, w, -roof, 0), fold: (t) => degrees(leaning(t)) },
    { id: "handle-front", name: "Handle", kind: "flap", on: "roof-front", hinge: [[inset, -roof], [w - inset, -roof]], ...handle(0), fold: (t) => -degrees(leaning(t)) },
    { id: "roof-back", name: "Back of the roof", on: "back", hinge: [[b, 0], [b + w, 0]], outline: box(b, b + w, -roof, 0), fold: (t) => degrees(leaning(t)) },
    { id: "handle-back", name: "Handle", kind: "flap", on: "roof-back", hinge: [[b + inset, -roof], [b + w - inset, -roof]], ...handle(b), fold: (t) => -degrees(leaning(t)) },
    { id: "gusset-left", name: "Side of the roof", kind: "flap", on: "left", hinge: [[-d, 0], [0, 0]], outline: [[-d, 0], [-d / 2, -roof], [0, 0]], fold: (t) => degrees(push(t)) },
    { id: "slant-left-front", name: "Side of the roof", kind: "flap", on: "gusset-left", outline: [[0, 0], [-d / 2, -roof], [0, -roof]], place: slant([0, 0], [-d / 2, -roof], [0, -roof], "gusset-left", "left", "roof-front") },
    { id: "slant-left-back", name: "Side of the roof", kind: "flap", on: "gusset-left", outline: [[-d, 0], [-d, -roof], [-d / 2, -roof]], place: slant([-d, 0], [-d / 2, -roof], [-d, -roof], "gusset-left", "left", "roof-back") },
    { id: "gusset-right", name: "Side of the roof", kind: "flap", on: "right", hinge: [[r, 0], [b, 0]], outline: [[r, 0], [r + d / 2, -roof], [b, 0]], fold: (t) => degrees(push(t)) },
    { id: "slant-right-back", name: "Side of the roof", kind: "flap", on: "gusset-right", outline: [[b, 0], [r + d / 2, -roof], [b, -roof]], place: slant([b, 0], [r + d / 2, -roof], [b, -roof], "gusset-right", "right", "roof-back") },
    { id: "slant-right-front", name: "Side of the roof", kind: "flap", on: "gusset-right", outline: [[r, 0], [r, -roof], [r + d / 2, -roof]], place: slant([r, 0], [r + d / 2, -roof], [r, -roof], "gusset-right", "right", "roof-front", { ridge: [w, -roof] }) },
    {
      id: "glue-roof",
      name: "Glue flap",
      kind: "glue",
      on: "slant-right-front",
      outline: [
        [r, -roof * 0.08],
        [r, -roof],
        [r - lap, -roof + roof * 0.16],
        [r - lap, -roof * 0.24],
      ],
      // Once the walls are glued, this flap belongs to the front of the roof.
      place: (t, placed) => (t < walls ? placed("glue") : join(placed("roof-front"), move(2 * (w + d), 0, -board))),
    },
  ];
  return assemble(parts, {
    around: ["right", "back", "left", "front"],
    also: [
      ["roof-front", "slant-left-front"],
      ["roof-back", "slant-left-back"],
      ["roof-back", "slant-right-back"],
    ],
    steps: [
      { until: 0.02, text: "Score the blue lines, then cut along the red ones." },
      { until: walls, text: "Fold the walls and glue the narrow flaps inside the front." },
      { until: 0.63, text: "Turn in the two small flaps, close the base and tuck its tab in behind the front." },
      { until: 1, text: "Push in the triangle on each side and bring the two handles together." },
    ],
    rulers: [
      { measure: "w", from: [0, h], to: [w, h], side: "bottom" },
      { measure: "d", from: [-d, h], to: [0, h], side: "bottom", clear: flapOf(measures) },
      { measure: "h", from: [w, 0], to: [w, h], side: "right" },
    ],
    view: { yaw: 34, pitch: 18 },
  });
}
