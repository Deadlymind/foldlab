import { useMemo } from "react";
import type { Blank } from "@/box/blank";
import { inkData, inked } from "@/box/ink";
import { pathData } from "@/box/lines";
import { checkLine, checkRise, edge, joinsOf, type PaperId, pagesOf } from "@/box/pages";
import { Print } from "./marks";
import type { Unit } from "./numbers";
import { pathsOf } from "./pattern";
import type { PrintOf } from "./use-type";

type Props = {
  blank: Blank;
  print?: PrintOf;
  /** The colour of the board, or nothing if it is not printed. */
  stock?: string;
  paper: PaperId;
  bleed: number;
  /** Hatches on the glue flap. */
  marks: boolean;
  unit: Unit;
  name: string;
  label?: string;
};

/** The pattern on the pages that really come out of the printer, a little apart so that the joins show. */
export function PagePicture({ blank, print, stock, paper, bleed, marks, unit, name, label }: Props) {
  const all = useMemo(() => pagesOf(blank, paper, bleed), [blank, paper, bleed]);
  const { width, height, rows, columns, pages } = all;
  const { crease, cut, glue } = pathsOf(blank);
  const gap = 14;
  return (
    <svg className="page-picture" viewBox={`0 0 ${columns * width + (columns - 1) * gap} ${rows * height + (rows - 1) * gap}`} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} data-user-content>
      <defs>
        {/* Drawn once, however many pages show a part of it. */}
        <g id={name}>
          {stock && <path d={inkData(blank, inked(blank), bleed)} fill={stock} />}
          {print?.grounds.map(({ panel, colour }) => (
            <path key={panel} d={inkData(blank, [panel], bleed)} fill={colour} />
          ))}
          {print && <Print layers={print.layers} name={`${name}-print`} area={({ panels }) => inkData(blank, panels, bleed)} />}
          {marks && <path d={glue} className="page-glue" />}
          <path d={crease} className="page-crease" />
          <path d={cut} className="page-cut" />
        </g>
      </defs>
      {pages.map((page) => {
        const { row, column, part } = page;
        const { lines, marks: halves } = joinsOf(all, page);
        const id = `${name}-${row}-${column}`;
        return (
          <g key={id} transform={`translate(${(column - 1) * (width + gap)} ${(row - 1) * (height + gap)})`}>
            <rect width={width} height={height} className="page-paper" />
            <clipPath id={id}>
              <rect x={edge} y={edge} width={part.w} height={part.h} />
            </clipPath>
            <g clipPath={`url(#${id})`}>
              <use href={`#${name}`} x={edge - part.x} y={edge - part.y} />
            </g>
            <path className="page-join" d={pathData(lines.map((points) => ({ points, closed: false })))} />
            <path className="page-mark" d={pathData(halves.map((points) => ({ points, closed: true })))} />
            <rect x={edge} y={edge} width={part.w} height={part.h} className="page-frame" />
            <path className="page-ruler" d={`M${edge} ${height - checkRise}h${checkLine[unit]}m${-checkLine[unit]} -2v4m${checkLine[unit]} -4v4`} />
          </g>
        );
      })}
    </svg>
  );
}
