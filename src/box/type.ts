// How wide words are, and how to make them fit. Archivo has a width axis, so a
// line can fill a panel by growing wider or narrower instead of larger.

/** The widths that a canvas can ask a font for, and what CSS calls them. */
export const stretches = { 62.5: "extra-condensed", 75: "condensed", 87.5: "semi-condensed", 100: "normal", 112.5: "semi-expanded", 125: "expanded" } as const;
export type Stretch = keyof typeof stretches;
export const widthsOf = Object.keys(stretches).map(Number).sort((a, b) => a - b) as Stretch[];
export type Weight = 400 | 600 | 800;

/** The width of a line for a font size of 1. */
export type Measure = (text: string, weight: Weight, stretch: Stretch) => number;

// Widths of the printable ASCII characters in thousandths, for the medium and the
// extra bold cut. The server has no font to ask, so the first picture uses these.
const medium = "205 282 407 582 524 958 710 227 356 356 407 630 288 333 288 296 574 547 571 575 566 573 575 559 575 574 315 315 630 630 630 595 1002 695 702 725 731 674 611 795 734 274 571 677 552 846 734 785 667 785 722 670 612 728 659 938 683 666 635 316 296 316 630 495 202 550 579 532 579 554 281 573 573 238 236 528 238 860 573 583 579 579 346 524 305 572 516 740 529 516 503 372 245 372 630".split(" ").map(Number);
const bold = "189 314 473 625 579 984 816 263 374 374 407 649 318 333 318 302 625 625 625 625 626 625 625 620 625 625 334 334 649 649 649 612 1005 746 745 752 755 699 641 815 787 329 630 770 623 914 787 810 698 810 750 697 675 783 729 979 736 732 682 366 302 366 649 534 262 616 633 612 633 619 340 632 629 288 286 610 288 937 629 635 633 633 407 579 385 629 574 859 612 574 535 391 265 391 649".split(" ").map(Number);
const squeeze: Record<Stretch, number> = { 62.5: 0.66, 75: 0.77, 87.5: 0.88, 100: 1, 112.5: 1.12, 125: 1.24 };
export const estimate: Measure = (text, weight, stretch) => {
  const table = weight === 800 ? bold : medium;
  let sum = 0;
  for (const letter of text) {
    const code = letter.codePointAt(0) ?? 32;
    // Outside ASCII: full width for Chinese and Japanese, an average letter for the rest.
    sum += code < 127 && code > 31 ? table[code - 32] * squeeze[stretch] : code > 0x2e80 ? 1000 : 560 * Math.max(0.85, squeeze[stretch]);
  }
  return sum / 1000;
};

/** Arabic and its neighbours run from right to left, whatever the page around them does. */
export const isRtl = (text: string): boolean => /^[^\p{L}]*[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(text);

export type Line = { text: string; size: number; stretch: Stretch; width: number };

/** A line that fills a width at a given size, by its width axis first and a hair of scaling after that. */
export function filled(text: string, size: number, weight: Weight, width: number, measure: Measure): Line {
  let best: Line = { text, size, stretch: 100, width: size * measure(text, weight, 100) };
  let least = Number.POSITIVE_INFINITY;
  for (const stretch of widthsOf) {
    const natural = size * measure(text, weight, stretch);
    if (natural <= 0) continue;
    const off = Math.abs(Math.log(width / natural));
    if (off < least) {
      least = off;
      best = { text, size, stretch, width: natural };
    }
  }
  const scale = width / best.width;
  if (scale < 0.86) {
    // Too long even in the narrowest cut: the line has to be smaller.
    return { ...best, size: (size * scale) / 0.86, width };
  }
  return { ...best, width: best.width * Math.min(scale, 1.16) };
}

/** Splits a sentence into a number of lines that are as equal in length as they can be. */
export function broken(text: string, lines: number, measure: Measure = estimate): string[] {
  const words = text.trim().split(/\s+/);
  // Without spaces, as in Chinese and Japanese, any place between two characters will do.
  const loose = words.length === 1 && /[\u2e80-\u9fff\uac00-\ud7af]/.test(text);
  const parts = loose ? [...text.trim()] : words;
  const glue = loose ? "" : " ";
  const count = Math.min(lines, parts.length);
  const widthOf = (from: number, to: number) => measure(parts.slice(from, to).join(glue), 800, 100);
  let best: string[] = [parts.join(glue)];
  let least = Number.POSITIVE_INFINITY;
  const tryFrom = (from: number, left: number, done: string[], widest: number) => {
    if (widest >= least) return;
    if (left === 1) {
      const all = Math.max(widest, widthOf(from, parts.length));
      if (all < least) {
        least = all;
        best = [...done, parts.slice(from).join(glue)];
      }
      return;
    }
    for (let to = from + 1; to <= parts.length - left + 1; to += 1) tryFrom(to, left - 1, [...done, parts.slice(from, to).join(glue)], Math.max(widest, widthOf(from, to)));
  };
  tryFrom(0, count, [], 0);
  return best;
}
