import { useMemo } from "react";
import type { Blank } from "@/box/blank";
import { overlap, type PaperId, pagesOf } from "@/box/pages";
import { Print } from "./marks";
import { pathsOf } from "./pattern";
import type { PrintOf } from "./use-type";

/** The pattern on the pages that really come out of the printer, a little apart so that the joins show. */
export function PagePicture({ blank, print, stock, paper, bleed, name, label }: { blank: Blank; print?: PrintOf; /** The colour of the board, or nothing if it is not printed. */ stock?: string; paper: PaperId; bleed: number; name: string; label?: string }) {
  const { width, height, rows, columns, pages } = useMemo(() => pagesOf(blank, paper, bleed), [blank, paper, bleed]);
  const { board, crease, cut } = pathsOf(blank);
  const gap = 14;
  return (
    <svg className="page-picture" viewBox={`0 0 ${columns * width + (columns - 1) * gap} ${rows * height + (rows - 1) * gap}`} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} data-user-content>
      {pages.map(({ row, column, part }) => {
        const x = (column - 1) * (width + gap);
        const y = (row - 1) * (height + gap);
        const edge = (width - part.w) / 2;
        const id = `${name}-${row}-${column}`;
        return (
          <g key={id} transform={`translate(${x} ${y})`}>
            <rect width={width} height={height} className="page-paper" />
            <clipPath id={id}>
              <rect x={part.x} y={part.y} width={part.w} height={part.h} />
            </clipPath>
            <g transform={`translate(${edge - part.x} ${edge - part.y})`}>
              <g clipPath={`url(#${id})`}>
                {stock && <path d={board} fill={stock} fillRule="evenodd" />}
                {print?.grounds.map(({ panel, d, colour }) => (
                  <path key={panel} d={d} fill={colour} fillRule="evenodd" />
                ))}
                {print && <Print layers={print.layers} name={`${id}-print`} />}
                <path d={crease} className="page-crease" />
                <path d={cut} className="page-cut" />
              </g>
              {column < columns && <path className="page-join" d={`M${part.x + part.w - overlap} ${part.y}v${part.h}`} />}
              {row < rows && <path className="page-join" d={`M${part.x} ${part.y + part.h - overlap}h${part.w}`} />}
              <rect x={part.x} y={part.y} width={part.w} height={part.h} className="page-frame" />
            </g>
            <path className="page-ruler" d={`M${edge} ${height - 12}h20m-20 -2v4m20 -4v4`} />
          </g>
        );
      })}
    </svg>
  );
}
