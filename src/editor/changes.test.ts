import { describe, expect, it } from "vitest";
import { checksOf } from "@/box/checks";
import { type Area, bare, type Design, mostItems, motif, type PictureItem, readDesign, text } from "@/box/design";
import { back, itemAt, panelAt, shareOn } from "@/box/hits";
import { layersOf, surfacesOf, through } from "@/box/print";
import { type Say, starter } from "@/box/starter";
import { structureOf, structures } from "@/box/structures";
import { estimate } from "@/box/type";
import { across, add, areaOf, carry, clear, copyTo, duplicate, fill, itemOf, measured, onBoard, patch, remove, reorder, restructured } from "./changes";

/** Everything written on one panel: "Spare time, About 30 minutes". */
const wordsOn = (area: Area): string => area.items.flatMap((item) => (item.kind === "text" ? [item.text.replace(/\s+/g, " ")] : [])).join(", ");
/** Whether nobody has changed anything about the box that lay ready. */
const isSample = (design: Design, words: Say): boolean => JSON.stringify(design) === JSON.stringify(starter(words, design.structure));
const say = (words: string) => words;
const blankOf = (design: Design) => structureOf(design.structure).build(design);
const surfaceOf = (design: Design, id: string) => {
  const found = surfacesOf(blankOf(design)).find((surface) => surface.id === id);
  if (!found) throw new Error(`no ${id}`);
  return found;
};

describe("print on a panel", () => {
  const design = { ...bare, areas: { front: { items: [text("a", "One"), motif("b", "sun")] } } } satisfies Design;
  it("adds, changes, orders and removes items without touching the old design", () => {
    const more = add(design, "back", text("c", "Two"));
    expect(areaOf(more, "back").items).toHaveLength(1);
    expect(areaOf(design, "back").items).toHaveLength(0);
    expect(itemOf(patch(design, "front", "a", { size: 0.3 }), "front", "a")?.size).toBe(0.3);
    expect(reorder(design, "front", "a", 1).areas.front.items.map(({ id }) => id)).toEqual(["b", "a"]);
    expect(remove(design, "front", "a").areas.front.items.map(({ id }) => id)).toEqual(["b"]);
  });
  it("returns the same design when nothing changes, so that nothing lands in the history", () => {
    expect(patch(design, "front", "a", { size: design.areas.front.items[0].size })).toBe(design);
    expect(patch(design, "front", "nobody", { size: 2 })).toBe(design);
    expect(reorder(design, "front", "a", -1)).toBe(design);
    expect(reorder(design, "front", "b", 1)).toBe(design);
  });
  it("gives copies names of their own", () => {
    const { design: next, id } = duplicate(design, "front", "a");
    expect(id).not.toBe("a");
    expect(new Set(next.areas.front.items.map((item) => item.id)).size).toBe(3);
    const both = copyTo(next, "front", "back");
    const ids = Object.values(both.areas).flatMap((area) => area.items.map((item) => item.id));
    expect(new Set(ids).size).toBe(6);
  });
  it("stops at the number of items that a file keeps", () => {
    let full: Design = bare;
    for (let index = 0; index < mostItems + 5; index += 1) full = add(full, "front", text(`t${index}`, "x"));
    expect(areaOf(full, "front").items).toHaveLength(mostItems);
    expect(duplicate(full, "front", "t0").design).toBe(full);
    expect(readDesign(JSON.parse(JSON.stringify(full)))).toEqual(full);
    const [front, back] = [surfaceOf(full, "front"), surfaceOf(full, "back")];
    const both = add(full, "back", text("one more", "x"));
    expect(carry(both, back, "one more", front, { x: 0.5, y: 0.5 })).toBe(both);
  });
  it("gives pieces of one name in a file names of their own", () => {
    const twice = { ...design, areas: { front: { items: [text("a", "one"), text("a", "two"), text("", "three")] }, back: { items: [text("a", "four")] } } };
    const items = Object.values(readDesign(JSON.parse(JSON.stringify(twice)))?.areas ?? {}).flatMap((area) => area.items);
    expect(items.map((item) => item.kind === "text" && item.text)).toEqual(["one", "two", "three", "four"]);
    expect(new Set(items.map(({ id }) => id)).size).toBe(4);
    expect(items[0].id).toBe("a");
  });
  it("carries an item to another panel at the same size in millimetres", () => {
    const [front, lid] = [surfaceOf(design, "front"), surfaceOf(design, "lid")];
    const next = carry(design, front, "b", lid, { x: 0.3, y: 0.4 });
    expect(itemOf(next, "front", "b")).toBeUndefined();
    const [before] = layersOf(blankOf(design), design, estimate).flatMap(({ placed }) => placed.filter(({ item }) => item.id === "b"));
    const [after] = layersOf(blankOf(next), next, estimate).flatMap(({ placed }) => placed.filter(({ item }) => item.id === "b"));
    expect(after.w).toBeCloseTo(before.w, 6);
  });
  it("forgets a colour that is the colour of the board", () => {
    expect(fill(fill(design, "front", "ink"), "front", "stock").areas.front).toEqual(design.areas.front);
    expect(clear(fill(design, "front", "ink"), "front").areas.front).toEqual({ items: [] });
  });
  it("knows the words on a panel", () => {
    expect(wordsOn(areaOf(starter(), "back"))).toBe("Contents: nothing, Open. Sit down. Leave it at that.");
  });
  it("sets the sentences of the sample on lines of their own in any script", () => {
    const linesIn = (foreign: string) => {
      const design = starter((words) => (words.startsWith("Open.") ? foreign : words));
      const item = itemOf(design, "back", "back-line");
      return item?.kind === "text" ? item.text.split("\n") : [];
    };
    expect(linesIn("Öffnen. Hinsetzen. Dabei belassen.")).toEqual(["Öffnen.", "Hinsetzen.", "Dabei belassen."]);
    expect(linesIn("\u5f00\u3002\u5750\u3002\u505c\u3002")).toEqual(["\u5f00\u3002", "\u5750\u3002", "\u505c\u3002"]);
    expect(linesIn("\u0916\u094b\u0932\u0947\u0902\u0964 \u092c\u0948\u0920\u0947\u0902\u0964")).toHaveLength(2);
  });
});

describe("the other side", () => {
  it("is found for walls, lids and roofs, and goes both ways", () => {
    for (const { id, build, sample } of structures) {
      const surfaces = surfacesOf(build({ ...sample, board: 0.5 }));
      for (const surface of surfaces) {
        const other = across(surfaces, surface.id);
        if (other) expect(across(surfaces, other.id)?.id, `${id} ${surface.id}`).toBe(surface.id);
      }
    }
    const carton = surfacesOf(blankOf(bare));
    expect(across(carton, "front")?.id).toBe("back");
    expect(across(carton, "left")?.id).toBe("right");
    expect(across(carton, "lid-tab")?.id).toBe("base-tab");
    expect(across(carton, "around")).toBeUndefined();
  });
});

describe("another structure", () => {
  it("brings its own sample as long as nothing was changed", () => {
    for (const { id } of structures) {
      const next = restructured(starter(say), id, say);
      expect(isSample(next, say), id).toBe(true);
    }
  });
  it("keeps the colours and the board that were chosen", () => {
    const own = onBoard({ ...starter(say), ink: "#112233" }, { board: 1.5, weight: 420, inside: "#c0946a" });
    const next = restructured(own, "mailer", say);
    expect(next).toMatchObject({ ink: "#112233", board: 1.5, weight: 420, w: 150, d: 100, h: 42 });
    expect(wordsOn(areaOf(next, "lid"))).toContain("Spare time");
  });
  it("puts the main print on the new main panel, and back again", () => {
    const own = patch(starter(say), "front", "front-name", { text: "Buttons" });
    const mailer = restructured(own, "mailer", say);
    expect(wordsOn(areaOf(mailer, "lid"))).toContain("Buttons");
    expect(restructured(mailer, "carton", say).areas).toEqual({ ...own.areas });
  });
  it("finds a place for print that ran around the walls", () => {
    const own: Design = { ...bare, areas: { around: { items: [text("a", "Round and round")] } } };
    expect(wordsOn(areaOf(restructured(own, "mailer", say), "lid"))).toBe("Round and round");
    expect(areaOf(restructured(own, "gable", say), "front").items).toHaveLength(0);
  });
  it("always ends in measures that can be built", () => {
    for (const { id: from } of structures) {
      for (const { id: to } of structures) {
        for (const [w, d, h] of [[15, 15, 15], [600, 600, 600], [600, 15, 15], [15, 600, 40], [80, 60, 600]]) {
          const start = measured(measured(measured({ ...bare, structure: from }, "w", w), "d", d), "h", h);
          const next = restructured(patch(start, "x", "x", {}), to, say);
          for (const measure of ["w", "d", "h"] as const) {
            const [low, high] = structureOf(to).range(measure, next);
            expect(next[measure], `${from} ${to} ${measure}`).toBeGreaterThanOrEqual(low - 0.01);
            expect(next[measure], `${from} ${to} ${measure}`).toBeLessThanOrEqual(high + 0.01);
          }
        }
      }
    }
  });
});

describe("pointing at the pattern", () => {
  it("finds the panel and the topmost item", () => {
    const design = starter();
    const blank = blankOf(design);
    const layers = layersOf(blank, design, estimate);
    for (const { surface, placed } of layers) {
      for (const one of placed) {
        const middle = [one.at[4], one.at[5]] as const;
        expect(blank.panels[panelAt(blank, middle) ?? -1]?.id).toBe(surface.id);
        expect(itemAt(layers, middle)?.placed.item.id).toBe(one.item.id);
        const share = shareOn(surface, middle);
        expect(share.x).toBeCloseTo(one.item.x, 6);
        expect(share.y).toBeCloseTo(one.item.y, 6);
      }
    }
    expect(panelAt(blank, [blank.bounds.x - 1, blank.bounds.y - 1])).toBeUndefined();
  });
  it("goes back through a motion", () => {
    const at = [0.6, 0.8, -0.8, 0.6, 12, -7] as const;
    const [x, y] = back(at, through(at, [3, 4]));
    expect(x).toBeCloseTo(3, 9);
    expect(y).toBeCloseTo(4, 9);
  });
});

describe("before printing", () => {
  const picture: PictureItem = { id: "p", kind: "picture", src: "data:image/png;base64,", name: "logo", ratio: 1, pixels: 100, x: 0.5, y: 0.5, turn: 0, size: 1, colour: "ink" };
  const findings = (design: Design) => checksOf(blankOf(design), design, layersOf(blankOf(design), design, estimate));
  it("has nothing to say about the samples", () => {
    for (const { id } of structures) expect(findings(starter(say, id)), id).toEqual([]);
  });
  it("finds small type, coarse pictures and words without contrast", () => {
    const design: Design = { ...bare, areas: { front: { items: [text("a", "tiny", { size: 0.02 }), picture, text("c", "ghost", { colour: "stock" })] } } };
    expect(findings(design).map(({ kind, item }) => `${kind} ${item}`)).toEqual(["small a", "coarse p", "faint c"]);
    expect(findings(design)[1].value).toBe(Math.round(100 / (62 / 25.4)));
  });
  it("judges words by the colour of their own panel", () => {
    const dark: Design = { ...bare, areas: { front: { fill: "ink", items: [text("a", "Hello")] }, around: { items: [text("b", "Hello", { x: 0.02 })] } } };
    expect(findings(dark).map(({ item }) => item)).toEqual(["a"]);
  });
});
