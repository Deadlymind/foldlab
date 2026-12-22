import type { Blank } from "@/box/blank";
import { shade } from "@/box/colour";
import { type Drawing, solid, type View } from "@/box/solid";

const path = (loops: readonly (readonly (readonly [number, number])[])[], x: number, y: number, scale: number): string => loops.map((loop) => `M${loop.map(([a, b]) => `${((a - x) * scale).toFixed(1)} ${((b - y) * scale).toFixed(1)}`).join("L")}Z`).join("");
const lines = (list: Drawing["pieces"][number]["cuts"], x: number, y: number, scale: number): string => list.map(([[a, b], [c, d]]) => `M${((a - x) * scale).toFixed(1)} ${((b - y) * scale).toFixed(1)}L${((c - x) * scale).toFixed(1)} ${((d - y) * scale).toFixed(1)}`).join("");

export type SolidColours = { stock: string; inside: string; /** Colours of single panels. */ panels?: ReadonlyMap<number, string> };

/** A folded blank as plain shapes. Small pictures, the first paint and browsers without WebGL use it. */
export function solidShapes(drawing: Drawing, { stock, inside, panels }: SolidColours, { x, y }: { x: number; y: number }, scale: number) {
  return drawing.pieces.map((piece) => {
    const colour = shade(piece.print ? (panels?.get(piece.panel) ?? stock) : inside, piece.light);
    return { panel: piece.panel, print: piece.print, light: piece.light, d: path(piece.loops, x, y, scale), colour, cuts: lines(piece.cuts, x, y, scale), creases: lines(piece.creases, x, y, scale) };
  });
}

export function SolidPicture({ blank, t, view, colours, className, label }: { blank: Blank; t: number; view: View; colours: SolidColours; className?: string; label?: string }) {
  const drawing = solid(blank, blank.pose(t), view);
  const { x, y, w, h } = drawing.box;
  const scale = 200 / Math.max(w, h);
  const pad = 3;
  const shapes = solidShapes(drawing, colours, { x, y }, scale);
  return (
    <svg viewBox={`${-pad} ${-pad} ${(w * scale + 2 * pad).toFixed(1)} ${(h * scale + 2 * pad).toFixed(1)}`} className={className} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {shapes.map(({ d, colour, cuts, creases }, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: the pieces are in drawing order and have no other name
        <g key={index}>
          <path d={d} fill={colour} stroke={colour} strokeWidth=".5" fillRule="evenodd" />
          {creases && <path d={creases} className="solid-crease" />}
          {cuts && <path d={cuts} className="solid-cut" />}
        </g>
      ))}
    </svg>
  );
}
