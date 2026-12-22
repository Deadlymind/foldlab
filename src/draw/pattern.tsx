import { memo, type ReactNode } from "react";
import type { Blank } from "@/box/blank";
import { linesOf, pathData, shapeData } from "@/box/lines";
import { glueHatch } from "@/box/svg";
import { Print } from "./marks";
import type { PrintOf } from "./use-type";

const known = new WeakMap<Blank, { cut: string; crease: string; board: string; glue: string }>();
/** The lines of a blank as SVG paths. Worked out once for every blank. */
export function pathsOf(blank: Blank) {
  let paths = known.get(blank);
  if (!paths) {
    const lines = linesOf(blank);
    paths = { cut: pathData(lines.cut), crease: pathData(lines.crease), board: blank.panels.map((panel) => shapeData(panel.outline, panel.holes)).join(""), glue: glueHatch(blank) };
    known.set(blank, paths);
  }
  return paths;
}
export const viewBoxOf = ({ bounds: { x, y, w, h } }: Blank): string => `${x} ${y} ${w} ${h}`;

/**
 * The blank as it lies on the table: board, print, glue area, creases and the
 * cut around it. `name` keeps the clip paths of several drawings apart.
 */
export const Pattern = memo(function Pattern({ blank, stock, print, name, label, children }: { blank: Blank; stock: string; print?: PrintOf; name: string; /** Says what it shows. Without it the drawing is decoration. */ label?: string; children?: ReactNode }) {
  const { cut, crease, board, glue } = pathsOf(blank);
  return (
    <svg className="pattern" viewBox={viewBoxOf(blank)} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} data-user-content>
      <path className="pattern-hole" d={cut} fillRule="evenodd" />
      <g className="pattern-board">
        <path className="pattern-stock" d={board} fill={stock} fillRule="evenodd" />
        {print && (
          <g className="pattern-print">
            {print.grounds.map(({ panel, d, colour }) => (
              <path key={panel} d={d} fill={colour} fillRule="evenodd" />
            ))}
            <Print layers={print.layers} name={name} />
          </g>
        )}
        <path className="pattern-glue" d={glue} />
        <path className="pattern-crease" d={crease} />
      </g>
      <path className="pattern-cut" d={cut} />
      {children}
    </svg>
  );
});
