// The pattern for cutting machines: DXF in the plainest dialect there is (R12,
// text), because every cutter and every drawing program still reads it. Units
// are millimetres, y points up, and each kind of line has a layer of its own.
import type { Blank } from "./blank";
import type { Lines, Path } from "./lines";
import { distance, hatches, type Point, type Shape } from "./shapes";

const layers = [
  { name: "CUT", colour: 1, line: "CONTINUOUS" },
  { name: "CREASE", colour: 5, line: "DASHED" },
  { name: "GLUE", colour: 8, line: "CONTINUOUS" },
] as const;
type LayerName = (typeof layers)[number]["name"];

/** Where one copy of the blank lies: a turn by quarters and the corner of its bounds. */
export type Spot = { x: number; y: number; turn: 0 | 90 | 180 | 270 };

/** Moves a point of the blank to a place on a sheet. */
export function onSheet(blank: Blank, { x, y, turn }: Spot): (point: Point) => Point {
  const { x: x0, y: y0, w, h } = blank.bounds;
  return ([px, py]) => {
    const a = px - x0;
    const b = py - y0;
    if (turn === 90) return [x + h - b, y + a];
    if (turn === 180) return [x + w - a, y + h - b];
    if (turn === 270) return [x + b, y + w - a];
    return [x + a, y + b];
  };
}

/**
 * The way that glue takes over a flap: to and fro in one line, a millimetre
 * inside of the edge. Drawn around the flap instead, it would lie on a crease
 * and on cuts, and a machine that takes every layer would cut there twice.
 */
export function gluePath(outline: Shape): Point[] {
  const lines = hatches(outline, 4);
  const longest = Math.max(...lines.map(([a, b]) => distance(a, b)));
  // Beside a tuck-in tab a flap is only a narrow strip, which takes no glue.
  return lines
    .filter(([a, b]) => distance(a, b) > longest * 0.8)
    .flatMap(([a, b], index) => {
      const share = Math.min(0.3, Math.SQRT2 / distance(a, b));
      const [from, to] = [share, 1 - share].map((at): Point => [a[0] + (b[0] - a[0]) * at, a[1] + (b[1] - a[1]) * at]);
      return index % 2 ? [to, from] : [from, to];
    });
}

export function toDxf(blank: Blank, lines: Lines, sheet?: { width: number; height: number; spots: readonly Spot[] }): string {
  const spots = sheet?.spots ?? [{ x: 0, y: 0, turn: 0 as const }];
  const height = sheet?.height ?? blank.bounds.h;
  const width = sheet?.width ?? blank.bounds.w;
  const out: string[] = [];
  const put = (...pairs: (string | number)[]) => {
    for (let index = 0; index < pairs.length; index += 2) out.push(String(pairs[index]), String(pairs[index + 1]));
  };
  const round = (value: number): string => (Math.round(value * 1e4) / 1e4).toFixed(4);

  put(0, "SECTION", 2, "HEADER", 9, "$ACADVER", 1, "AC1009", 9, "$INSUNITS", 70, 4, 9, "$MEASUREMENT", 70, 1);
  put(9, "$EXTMIN", 10, round(0), 20, round(0), 30, round(0), 9, "$EXTMAX", 10, round(width), 20, round(height), 30, round(0), 0, "ENDSEC");
  put(0, "SECTION", 2, "TABLES");
  put(0, "TABLE", 2, "LTYPE", 70, 2);
  put(0, "LTYPE", 2, "CONTINUOUS", 70, 0, 3, "Solid line", 72, 65, 73, 0, 40, "0.0");
  put(0, "LTYPE", 2, "DASHED", 70, 0, 3, "__ __ __", 72, 65, 73, 2, 40, "4.5", 49, "3.0", 49, "-1.5");
  put(0, "ENDTAB", 0, "TABLE", 2, "LAYER", 70, layers.length);
  for (const { name, colour, line } of layers) put(0, "LAYER", 2, name, 70, 0, 62, colour, 6, line);
  put(0, "ENDTAB", 0, "ENDSEC", 0, "SECTION", 2, "BLOCKS", 0, "ENDSEC", 0, "SECTION", 2, "ENTITIES");

  for (const spot of spots) {
    const at = onSheet(blank, spot);
    const polyline = (points: Shape, closed: boolean, layer: LayerName) => {
      put(0, "POLYLINE", 8, layer, 66, 1, 10, "0.0", 20, "0.0", 30, "0.0", 70, closed ? 1 : 0);
      for (const point of points) {
        const [x, y] = at(point);
        put(0, "VERTEX", 8, layer, 10, round(x), 20, round(height - y), 30, "0.0");
      }
      put(0, "SEQEND", 8, layer);
    };
    const all = (paths: readonly Path[], layer: LayerName) => {
      for (const { points, closed } of paths) polyline(points, closed, layer);
    };
    // Creases first: a sheet that is cut loose can no longer be scored.
    all(lines.crease, "CREASE");
    for (const panel of blank.panels) if (panel.kind === "glue") polyline(gluePath(panel.outline), false, "GLUE");
    all(lines.cut, "CUT");
  }
  put(0, "ENDSEC", 0, "EOF");
  return `${out.join("\r\n")}\r\n`;
}
