// The box that the first screen of the site is printed on. It is an ordinary
// design: the button on the page opens this very one in the editor.
import { type Design, plainSheet, text } from "@/box/design";
import { structureOf } from "@/box/structures";
import { broken } from "@/box/type";

export type Format = "wide" | "tall";
const sizes = { wide: { w: 170, d: 36, h: 148, board: 0.5 }, tall: { w: 92, d: 32, h: 186, board: 0.5 } } as const;
type Say = (words: string) => string;

/** The headline as lines of print. English says where it breaks; other languages break where the lines come out even. */
const lines = (say: Say, format: Format): string => {
  const words = say(format === "wide" ? "This page folds\ninto a box" : "This page\nfolds into\na box");
  return words.includes("\n") ? words : broken(words, format === "wide" ? 2 : 3).join("\n");
};

export const isFormat = (value: unknown): value is Format => value === "wide" || value === "tall";
export function pageBox(format: Format, say: Say = (words) => words): Design {
  return {
    structure: "carton",
    ...sizes[format],
    weight: 350,
    inside: "#b98a5c",
    stock: "#cfa173",
    ink: "#2b1a0f",
    accent: "#ffffff",
    sheet: plainSheet,
    areas: {
      around: { items: [text("page-headline", lines(say, format), { fill: true, size: format === "wide" ? 0.187 : 0.262, stretch: 62.5 })] },
      lid: { fill: "accent", items: [text("page-lid", "FoldLab", { fill: true, size: format === "wide" ? 0.2 : 0.3, stretch: 62.5 })] },
      "lid-tab": { fill: "accent", items: [] },
      base: { fill: "accent", items: [text("page-base", say("This side down"), { fill: true, size: format === "wide" ? 0.17 : 0.24, stretch: 62.5 })] },
      "base-tab": { fill: "accent", items: [] },
    },
  };
}
export const pageBlanks = { wide: structureOf("carton").build(sizes.wide), tall: structureOf("carton").build(sizes.tall) };
