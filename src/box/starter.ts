// The box that lies ready when nobody has made one yet: tea for people without
// time. The same print is set out for every structure, by the shape of its panels.
import { type Area, bare, type Design, motif, text } from "./design";
import { type Surface, surfacesOf } from "./print";
import { type StructureId, structureOf } from "./structures";
import { broken } from "./type";

export type Say = (words: string) => string;

/** Which panel carries what. The name goes on the main panel. The lid of the tray covers the upper part of its walls, so their print stands `low`. */
const places: Record<StructureId, { words: string; side?: string; top?: string; low?: number }> = {
  carton: { words: "back", side: "left", top: "lid" },
  mailer: { words: "front", side: "left-side" },
  tray: { words: "front", side: "left", low: 0.73 },
  pillow: { words: "back" },
  gable: { words: "back", side: "left", top: "roof-front" },
  open: { words: "back", side: "left" },
  sleeve: { words: "back", side: "left" },
};

/** Every sentence on a line of its own, whatever a language puts at its end. */
const sentences = (words: string): string => words.replace(/([.!?\u06d4\u061f\u0964\u3002\uff0e\uff01\uff1f])\s*(?=\S)/g, "$1\n");

export function starter(say: Say = (words) => words, id: StructureId = "carton"): Design {
  const structure = structureOf(id);
  const design: Design = { ...bare, structure: id, ...structure.sample };
  const surfaces = new Map(surfacesOf(structure.build(design)).map((surface) => [surface.id, surface]));
  const areas: Record<string, Area> = {};
  const on = (panel: string | undefined, print: (tall: number, surface: Surface) => Area["items"]) => {
    const surface = panel === undefined ? undefined : surfaces.get(panel);
    if (panel && surface) areas[panel] = { items: print(surface.h / surface.w, surface) };
  };
  const { words, side, top, low } = places[id];

  on(structure.main, (tall) =>
    tall > 1.15
      ? [
          motif("front-sun", "sun", { y: 0.27, size: 0.58 }),
          text("front-name", say("Spare time"), { y: 0.67, size: 0.36, fill: true }),
          text("front-line", say("About 30 minutes"), { y: 0.9, size: 0.094, weight: 600, stretch: 87.5 }),
        ]
      : [
          motif("front-sun", "sun", { y: 0.27, size: 0.42 }),
          text("front-name", say("Spare time"), { y: 0.68, size: 0.3, fill: true }),
          text("front-line", say("About 30 minutes"), { y: 0.9, size: 0.078, weight: 600, stretch: 87.5 }),
        ],
  );
  on(words, (tall) => {
    const title = say("Contents: nothing");
    const lines = sentences(say("Open. Sit down. Leave it at that."));
    if (tall < 0.55) return [text("back-name", title, { y: low ?? 0.5, size: low ? 0.29 : 0.34, stretch: 75 })];
    if (tall < 1.15) return [text("back-name", title, { y: 0.27, size: 0.14, stretch: 75 }), text("back-line", lines, { y: 0.66, size: 0.11, weight: 600, stretch: 87.5 })];
    return [text("back-name", title, { y: 0.2, size: 0.14, stretch: 75 }), text("back-line", lines, { y: 0.5, size: 0.12, weight: 600, stretch: 87.5 }), motif("back-up", "up", { y: 0.83, size: 0.2, colour: "ink" })];
  });
  on(side, (tall) => {
    const sentence = say("Use at once. Cannot be saved for later.");
    // Along a narrow side it runs upwards in one line; on a wide one it stands in two or three.
    return tall > 1.3 ? [text("left-line", sentence, { size: 0.36, turn: -90, weight: 600, stretch: 62.5 })] : [text("left-line", broken(sentence, tall < 0.6 ? 2 : 3).join("\n"), { y: low ?? 0.5, size: low ? 0.16 : tall < 0.6 ? 0.2 : 0.13, weight: 600, stretch: 75 })];
  });
  on(top, () => [motif("lid-sun", "sun", { size: 0.58 })]);
  return { ...design, areas };
}
