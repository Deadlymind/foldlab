// The pattern as an SVG document at actual size, with one layer for each step
// of the work: print, cut, crease and glue. Cutting programs read the layers.
import type { Blank } from "./blank";
import { type Lines, pathData, shapeData } from "./lines";
import type { Flat, Layer, Mark } from "./print";
import { isRtl } from "./type";

// biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are what this removes
export const escaped = (words: string): string => words.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/[&<>"']/g, (sign) => `&#${sign.charCodeAt(0)};`);
const short = (value: number): string => String(Math.round(value * 1000) / 1000);
export const matrix = (at: Flat): string => `matrix(${at.map((value) => String(Math.round(value * 1e6) / 1e6)).join(" ")})`;

export function markToSvg(mark: Mark, family: string): string {
  const at = ` transform="${matrix(mark.at)}"`;
  if (mark.kind === "path") return `<path d="${mark.d}" fill="${mark.colour}" fill-rule="evenodd"${at}/>`;
  if (mark.kind === "picture") return `<image href="${escaped(mark.src)}" x="${short(-mark.w / 2)}" y="${short(-mark.h / 2)}" width="${short(mark.w)}" height="${short(mark.h)}" preserveAspectRatio="none"${at}/>`;
  const fit = mark.width ? ` textLength="${short(mark.width)}" lengthAdjust="spacingAndGlyphs"` : "";
  // The anchor counts from where a line of writing begins, which is the right end in Arabic.
  const rtl = isRtl(mark.text);
  const anchor = rtl && mark.anchor !== "middle" ? (mark.anchor === "start" ? "end" : "start") : mark.anchor;
  return `<text${rtl ? ' direction="rtl"' : ""} font-family="${escaped(family)}" font-size="${short(mark.size)}" font-weight="${mark.weight}" style="font-stretch:${mark.stretch}%" text-anchor="${anchor}" fill="${mark.colour}"${fit}${at}>${escaped(mark.text)}</text>`;
}

/** Slanted lines over a glue flap, 3 mm apart. They end at its edge without a clip path, which cutting programs often ignore. */
export function hatch(outline: readonly (readonly [number, number])[], step = 3): string {
  const sums = outline.map(([x, y]) => x + y);
  const low = Math.min(...sums);
  const high = Math.max(...sums);
  let d = "";
  for (let sum = low + step / 2; sum < high; sum += step) {
    const hits: [number, number][] = [];
    outline.forEach(([x1, y1], index) => {
      const [x2, y2] = outline[(index + 1) % outline.length];
      const a = x1 + y1 - sum;
      const b = x2 + y2 - sum;
      if (a > 0 === b > 0) return;
      const at = a / (a - b);
      hits.push([x1 + (x2 - x1) * at, y1 + (y2 - y1) * at]);
    });
    hits.sort((a, b) => a[0] - b[0]);
    for (let index = 0; index + 1 < hits.length; index += 2) d += `M${short(hits[index][0])} ${short(hits[index][1])}L${short(hits[index + 1][0])} ${short(hits[index + 1][1])}`;
  }
  return d;
}
export const glueHatch = (blank: Blank): string => blank.panels.map((panel) => (panel.kind === "glue" ? hatch(panel.outline) : "")).join("");

export type SvgOptions = {
  title: string;
  /** A font family for text, and the rules that bring the fonts along. */
  family: string;
  fonts?: string;
  print: boolean;
  /** The colour of the board, printed under everything, or nothing for board that has its colour already. */
  ground?: string;
  bleed: number;
  marks: boolean;
};

export function patternSvg(blank: Blank, lines: Lines, layers: readonly Layer[], grounds: readonly { panel: number; d: string; colour: string }[], { title, family, fonts = "", print, ground, bleed, marks }: SvgOptions): string {
  const { x, y, w, h } = blank.bounds;
  const edge = Math.max(2, bleed + 1);
  const layer = (id: string, label: string, content: string, attributes = "") => (content ? `<g id="${id}" inkscape:groupmode="layer" inkscape:label="${label}"${attributes}>${content}</g>` : "");
  const plain = ground ? blank.panels.flatMap((panel) => (panel.kind === "glue" ? [] : [{ d: shapeData(panel.outline, panel.holes), colour: ground }])) : [];
  const filled = [...plain, ...grounds];
  // Colour runs past the cut, so that a cut that is a little off leaves no pale edge.
  const spread = bleed > 0 ? filled.map(({ d, colour }) => `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${short(bleed * 2)}" stroke-linejoin="round"/>`).join("") : "";
  const art = print
    ? spread +
      filled.map(({ d, colour }) => `<path d="${d}" fill="${colour}" fill-rule="evenodd"/>`).join("") +
      layers.map(({ surface, placed }, index) => `<clipPath id="on-${index}"><path d="${surface.clip}"/></clipPath><g clip-path="url(#on-${index})">${placed.flatMap(({ marks: list }) => list.map((mark) => markToSvg(mark, family))).join("")}</g>`).join("")
    : "";
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="${short(w + 2 * edge)}mm" height="${short(h + 2 * edge)}mm" viewBox="${short(x - edge)} ${short(y - edge)} ${short(w + 2 * edge)} ${short(h + 2 * edge)}">
<title>${escaped(title)}</title>${fonts ? `<style>${fonts}</style>` : ""}
${layer("print", "Print", art)}
${marks ? layer("glue", "Glue", glueHatch(blank) && `<path d="${glueHatch(blank)}"/>`, ' fill="none" stroke="#1c5bb8" stroke-width="0.2"') : ""}
${layer("crease", "Crease", `<path d="${pathData(lines.crease)}"/>`, ' fill="none" stroke="#1c5bb8" stroke-width="0.25" stroke-dasharray="3 1.5"')}
${layer("cut", "Cut", `<path d="${pathData(lines.cut)}"/>`, ' fill="none" stroke="#c81e1e" stroke-width="0.25" stroke-linejoin="round"')}
</svg>
`;
}
