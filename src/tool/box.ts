import { type Point, type Vec, type Face, vector, escapeXML } from "./paper";

export interface Pack {
  w: number;
  h: number;
  d: number;
  stock: string;
  ink: string;
  accent: string;
  title: string;
  detail: string;
  customBack: boolean;
  backTitle: string;
  backDetail: string;
  motif: boolean;
  logo: string;
  logoWidth: number;
  logoY: number;
  shape: "carton" | "sleeve" | "open";
}
export const base: Pack = {
  w: 62,
  h: 88,
  d: 34,
  stock: "#ff6939",
  ink: "#301825",
  accent: "#ffeac7",
  title: "MONO",
  detail: "BLOOD ORANGE",
  customBack: false,
  backTitle: "",
  backDetail: "",
  motif: true,
  logo: "",
  logoWidth: 60,
  logoY: 52,
  shape: "carton",
};
export type Unit = "mm" | "in";
export function displayLength(mm: number, unit: Unit) {
  return unit === "mm" ? mm : Number((mm / 25.4).toFixed(3));
}
export function readLength(value: string, unit: Unit, previous: number) {
  if (!value.trim() || !Number.isFinite(Number(value))) return previous;
  const hundredths = Number(value) * (unit === "in" ? 2540 : 100);
  return Math.max(20, Math.min(180, Math.round(hundredths + 1e-9) / 100));
}
// Keep the direction of each label independent of the editor language.
function textDirection(value: string) {
  const first = value.match(/\p{Letter}/u)?.[0] ?? "";
  return /[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(first) ? "rtl" : "ltr";
}
export function carton(p: Pack, amount = 100): Face[] {
  const { w, h, d, stock, ink, accent } = p;
  const angle = ((Math.PI / 2) * amount) / 100,
    s = Math.sin(angle),
    c = Math.cos(angle);
  const faces: Face[] = [];
  const labels = (
    x: number,
    y: number,
    width: number,
    height: number,
    id: string,
  ) => {
    const small = Math.min(width, height),
      cx = x + width / 2;
    const txt = (
      val: string,
      at: number,
      sz: number,
      weight = 700,
      span = width,
    ) =>
      !val
        ? ""
        : '<text x="' +
          cx +
          '" y="' +
          (y + height * at) +
          '" fill="' +
          ink +
          '" direction="' +
          textDirection(val) +
          '" font-family="Fold-arabic,Fold-bengali,Fold-devanagari,Arial,sans-serif" font-weight="' +
          weight +
          '" text-anchor="middle" font-size="' +
          Math.min(sz, (span * 0.89) / Math.max(1, [...val].length)) +
          '">' +
          escapeXML(val) +
          "</text>";
    const r = small * 0.29;
    let logo = "";
    if (p.logo) {
      const logoW = (width * p.logoWidth) / 100,
        logoH = height * 0.47;
      logo =
        '<image href="' +
        p.logo +
        '" x="' +
        (cx - logoW / 2) +
        '" y="' +
        (y + (height * p.logoY) / 100 - logoH / 2) +
        '" width="' +
        logoW +
        '" height="' +
        logoH +
        '"/>';
    } else if (p.motif) {
      logo =
        '<g transform="translate(' + cx + " " + (y + height * 0.51) + ')">';
      for (let i = 0; i < 13; i++)
        logo +=
          '<ellipse rx="' +
          r * 0.26 +
          '" ry="' +
          r * 0.78 +
          '" cy="' +
          -r * 0.22 +
          '" fill="' +
          accent +
          '" transform="rotate(' +
          (360 * i) / 13 +
          ')"/>';
      logo +=
        '<circle r="' +
        r * 0.37 +
        '" fill="' +
        stock +
        '"/><circle r="' +
        r * 0.22 +
        '" fill="' +
        ink +
        '"/></g>';
    }
    if (id === "back" && p.customBack)
      return (
        txt(p.backTitle, 0.44, small * 0.16, 900) +
        txt(p.backDetail, 0.64, small * 0.08)
      );
    if (id === "front" || id === "back")
      return (
        txt(p.title, 0.19, small * 0.19, 900) +
        logo +
        txt(p.detail, 0.9, small * 0.065)
      );
    if (id === "lid") return txt(p.title, 0.58, small * 0.21, 900);
    if (id === "right" || id === "left")
      return (
        '<g transform="rotate(-90 ' +
        cx +
        " " +
        (y + height / 2) +
        ')">' +
        txt(p.detail, 0.52, small * 0.13, 700, height) +
        "</g>"
      );
    return "";
  };
  const add = (
    id: string,
    x: number,
    y: number,
    width: number,
    height: number,
    origin: Vec,
    across: Vec,
    down: Vec,
    folds: number[],
    taper = 0,
  ) => {
    // The hinge keeps its entire width. Inset only the free edge so
    // adjacent wings and lids never send a cutter over the same line twice.
    const top = Math.max(0, -taper),
      bottom = Math.max(0, taper);
    const poly: Point[] = [
      [x + top, y],
      [x + width - top, y],
      [x + width - bottom, y + height],
      [x + bottom, y + height],
    ];
    const world = poly.map(([a, b]) =>
      vector(vector(origin, across, a - x), down, b - y),
    );
    faces.push({
      id,
      poly,
      world,
      folds,
      fill: stock,
      art: labels(x, y, width, height, id),
    });
  };
  const X: Vec = [1, 0, 0],
    Y: Vec = [0, 1, 0],
    left: Vec = [c, 0, s],
    right: Vec = [c, 0, -s];
  const l: Vec = [-c * d, 0, -s * d],
    r: Vec = [w, 0, 0],
    back: Vec = [w + c * d, 0, -s * d];
  const lap = Math.min(w * 0.28, 11);
  add("front", 0, 0, w, h, [0, 0, 0], X, Y, [
    1,
    3,
    ...(p.shape !== "sleeve" ? [2] : []),
    ...(p.shape === "carton" ? [0] : []),
  ]);
  add("left", -d, 0, d, h, l, left, Y, [
    1,
    3,
    ...(p.shape !== "sleeve" ? [2] : []),
    ...(p.shape === "carton" ? [0] : []),
  ]);
  add("right", w, 0, d, h, r, right, Y, [
    3,
    ...(p.shape !== "sleeve" ? [2] : []),
    ...(p.shape === "carton" ? [0] : []),
    1,
  ]);
  add(
    "back",
    w + d,
    0,
    w,
    h,
    back,
    [Math.cos(2 * angle), 0, -Math.sin(2 * angle)],
    Y,
    [3],
  );
  const gl: Vec = [Math.cos(2 * angle), 0, Math.sin(2 * angle)];
  add("glue", -d - lap, 0, lap, h, vector(l, gl, -lap), gl, Y, [1]);
  const flap = Math.min(w / 2 - 0.8, d * 0.74);
  for (const bottom of [false, true]) {
    if (p.shape === "sleeve" || (!bottom && p.shape === "open")) continue;
    const sign = bottom ? 1 : -1,
      level = bottom ? h : 0;
    const lidDown: Vec = [0, c, -s * sign];
    const at: Vec = [0, level, 0],
      edge = vector(at, lidDown, sign * d);
    add(
      bottom ? "base" : "lid",
      0,
      bottom ? h : -d,
      w,
      d,
      bottom ? at : edge,
      X,
      lidDown,
      [0, 2],
    );
    const tongue: Vec = [0, Math.cos(2 * angle), -Math.sin(2 * angle) * sign],
      length = Math.min(h * 0.25, 11);
    add(
      "tab",
      0,
      bottom ? h + d : -d - length,
      w,
      length,
      bottom ? edge : vector(edge, tongue, -length),
      X,
      tongue,
      bottom ? [0] : [2],
      sign * Math.min(3, length * 0.3),
    );
    for (const side of [-1, 1]) {
      const ydir: Vec = [-side * s * s * sign, c, -s * c * sign];
      const from = vector(side < 0 ? l : r, Y, level);
      add(
        "wing",
        side < 0 ? -d : w,
        bottom ? h : -flap,
        d,
        flap,
        bottom ? from : vector(from, ydir, -flap),
        side < 0 ? left : right,
        ydir,
        bottom ? [0] : [2],
        sign * Math.min(3, flap * 0.2),
      );
    }
  }
  // Hidden overlaps sit inside the shell when fully closed.
  return faces;
}
export function previewFaces(pack: Pack, amount: number) {
  return carton(pack, amount).filter(
    (f) =>
      amount < 99 ||
      (f.id !== "glue" &&
        f.id !== "tab" &&
        (f.id !== "wing" || pack.shape === "open")),
  );
}
