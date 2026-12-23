// The board as triangles. Every piece reaches half a thickness to both sides of
// its middle layer. Folded about that layer, two pieces overlap inside of the
// crease and leave a gap outside of it, where the paper stretches over the
// corner. So a crease gets a strip on each side that belongs half to the one
// piece and half to the other.
import type { Blank } from "@/box/blank";
import { rimsOf, seamsOf } from "@/box/rims";
import { type Point, triangles } from "@/box/shapes";

export type Mesh = {
  /** For every corner of a triangle the piece that it moves with. */
  pieces: Uint16Array<ArrayBuffer>;
  /** Where it is and which way it faces before anything is folded: six numbers. */
  corners: Float32Array<ArrayBuffer>;
  /** Its place on the pattern, the side (0 print, 1 bare board, 2 cut edge) and the panel: four numbers. */
  board: Float32Array<ArrayBuffer>;
};

export function meshOf(blank: Blank): Mesh {
  const pieces: number[] = [];
  const corners: number[] = [];
  const board: number[] = [];
  const half = blank.board / 2;
  const put = (piece: number, [x, y]: Point, z: number, [nx, ny, nz]: readonly [number, number, number], side: 0 | 1 | 2) => {
    pieces.push(piece);
    corners.push(x, -y, z, nx, ny, nz);
    board.push(x, y, side, blank.facets[piece].panel);
  };
  rimsOf(blank).forEach((loops, piece) => {
    // Corners of the neighbours that lie on an edge are corners here too. Without them, light shines through between the pieces.
    const [outline, ...holes] = loops.map(({ points }) => points);
    const faces = triangles(outline, holes);
    for (let at = 0; at < faces.length; at += 3) {
      for (const point of faces.slice(at, at + 3)) put(piece, point, half, [0, 0, 1], 0);
      for (const point of faces.slice(at, at + 3)) put(piece, point, -half, [0, 0, -1], 1);
    }
    loops.forEach(({ points, edges }, loop) => {
      const way = turning(points) > 0 === (loop === 0) ? 1 : -1;
      points.forEach((a, at) => {
        if (edges[at] !== "cut") return;
        const b = points[(at + 1) % points.length];
        const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (long < 1e-6) return;
        const out = [(way * (b[1] - a[1])) / long, (way * (b[0] - a[0])) / long, 0] as const;
        for (const [point, z] of [[a, half], [b, half], [b, -half], [a, half], [b, -half], [a, -half]] as const) put(piece, point, z, out, 2);
      });
    });
  });
  for (const { one, two, from, to } of seamsOf(blank)) {
    for (const [z, side] of [[half, 0], [-half, 1]] as const) {
      for (const [piece, point] of [[one, from], [one, to], [two, to], [one, from], [two, to], [two, from]] as const) put(piece, point, z, [0, 0, Math.sign(z)], side);
    }
    // Both ends of the gap show the edge of the board.
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
    for (const [point, way] of [[from, -1], [to, 1]] as const) {
      const out = [(way * (to[0] - from[0])) / long, (-way * (to[1] - from[1])) / long, 0] as const;
      for (const [piece, z] of [[one, half], [one, -half], [two, -half], [one, half], [two, -half], [two, half]] as const) put(piece, point, z, out, 2);
    }
  }
  return { pieces: Uint16Array.from(pieces), corners: Float32Array.from(corners), board: Float32Array.from(board) };
}

/** Twice the area of a loop, with a sign for the way it runs. */
function turning(loop: readonly Point[]): number {
  return loop.reduce((sum, [x1, y1], index) => {
    const [x2, y2] = loop[(index + 1) % loop.length];
    return sum + x1 * y2 - x2 * y1;
  }, 0);
}
