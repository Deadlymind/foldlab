import type { Blank } from "@/box/blank";
import type { Sheet } from "@/box/design";
import type { Spot } from "@/box/dxf";
import { pathsOf } from "./pattern";

const turnOf = ({ x, y, turn }: Spot, { x: x0, y: y0, w, h }: Blank["bounds"]): string => {
  const corner = turn === 90 ? [x + h, y] : turn === 180 ? [x + w, y + h] : turn === 270 ? [x, y + w] : [x, y];
  return `translate(${corner[0].toFixed(2)} ${corner[1].toFixed(2)}) rotate(${turn}) translate(${-x0} ${-y0})`;
};

/** A sheet of board with the blanks that come out of it. What is left between them is waste. */
export function SheetPicture({ blank, sheet, spots, stock, name, label }: { blank: Blank; sheet: Sheet; spots: readonly Spot[]; stock: string; name: string; label: string }) {
  const { board, crease, cut } = pathsOf(blank);
  const line = Math.max(sheet.width, sheet.height) / 560;
  return (
    <svg className="sheet-picture" viewBox={`0 0 ${sheet.width} ${sheet.height}`} role="img" aria-label={label} data-user-content>
      <defs>
        <pattern id={`${name}-waste`} width={line * 7} height={line * 7} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <path d={`M0 0V${line * 7}`} className="waste-line" strokeWidth={line * 2} />
        </pattern>
        <g id={`${name}-blank`}>
          <path d={board} fill={stock} fillRule="evenodd" />
          <path d={crease} className="sheet-crease" strokeWidth={line * 0.8} strokeDasharray={`${line * 5} ${line * 3}`} />
          <path d={cut} className="sheet-cut" strokeWidth={line * 1.3} />
        </g>
      </defs>
      <rect className="sheet-ground" width={sheet.width} height={sheet.height} fill={stock} />
      <rect width={sheet.width} height={sheet.height} fill={`url(#${name}-waste)`} />
      {spots.map((spot) => (
        <use key={`${spot.x} ${spot.y}`} href={`#${name}-blank`} transform={turnOf(spot, blank.bounds)} />
      ))}
    </svg>
  );
}
