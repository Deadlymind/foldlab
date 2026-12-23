// Every file that leaves the app is made here, from the design and nothing else.
import { type Blank, during } from "@/box/blank";
import { fibresIn } from "@/box/colour";
import type { Design } from "@/box/design";
import { toDxf } from "@/box/dxf";
import { type Lines, linesOf } from "@/box/lines";
import { nest } from "@/box/nest";
import { checkLine } from "@/box/pages";
import { groundsOf, layersOf } from "@/box/print";
import { structureOf } from "@/box/structures";
import { patternSvg } from "@/box/svg";
import { titleOf } from "@/box/title";
import { sizeText, type Unit } from "@/draw/numbers";
import { t } from "@/i18n";
import { familyOf, loadPictures, loadType, measureWith } from "@/stage/paint";
import type { Options } from "./options";
import { packed } from "./packed";

async function ready(design: Design, blank: Blank) {
  const family = familyOf();
  const words = Object.values(design.areas).flatMap((area) => area.items.flatMap((item) => (item.kind === "text" ? [{ text: item.text, weight: item.weight, stretch: item.stretch }] : [])));
  await loadType(words, family);
  const layers = layersOf(blank, design, measureWith(family));
  return { family, layers, grounds: groundsOf(blank, design), images: await loadPictures(layers), words: words.map(({ text }) => text).join("") };
}
const build = (design: Design): { blank: Blank; lines: Lines } => {
  const blank = structureOf(design.structure).build(design);
  return { blank, lines: linesOf(blank) };
};

export async function pdfOf(design: Design, options: Options, unit: Unit, onProgress?: (done: number, all: number) => void): Promise<Blob> {
  const { blank, lines } = build(design);
  const { family, layers, grounds, images } = await ready(design, blank);
  const { makePdf } = await import("./pdf");
  const title = titleOf(design);
  const extra = options.guide ? [await (await import("./guide-page")).guidePage(blank, { title, size: t("{name}, {size}", { name: t(structureOf(design.structure).name), size: sizeText([design.w, design.d, design.h], unit) }), legend: { cut: t("Cut lines"), crease: t("Fold lines"), glue: t("Glue area") }, steps: blank.steps.map(({ text }) => t(text)) }, design, options.paper, family)] : [];
  const bytes = await makePdf({
    blank,
    lines,
    layers,
    grounds,
    images,
    family,
    paper: options.paper,
    print: options.print,
    ground: options.ground ? design.stock : undefined,
    bleed: options.bleed,
    marks: options.marks,
    text: {
      title,
      page: (number, of, page) => t("page {number} of {of} (row {row}, column {column})", { number, of, row: page.row, column: page.column }),
      trim: (page) => t("Cut along this line and lay the edge on the dashed line of page {page}", { page }),
      check: {
        long: checkLine[unit],
        says: unit === "in" ? t("This line is 1 inch long. If yours is not, print again at 100 % without fitting to the page.") : t("This line is 20 mm long. If yours is not, print again at 100 % without fitting to the page."),
      },
    },
    extra,
    onProgress,
  });
  return new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/pdf" });
}

export async function svgOf(design: Design, options: Pick<Options, "print" | "ground" | "bleed" | "marks">): Promise<Blob> {
  const { blank, lines } = build(design);
  const { family, layers, grounds, words } = await ready(design, blank);
  const fonts = options.print && words ? await (await import("./fonts")).fontsFor(words, family) : "";
  return new Blob([patternSvg(blank, lines, layers, grounds, { title: titleOf(design), family, fonts, print: options.print, ground: options.ground ? design.stock : undefined, bleed: options.print ? options.bleed : 0, marks: options.marks })], { type: "image/svg+xml" });
}

export function dxfOf(design: Design): Blob {
  const { blank, lines } = build(design);
  return new Blob([toDxf(blank, lines)], { type: "image/vnd.dxf" });
}
/** A full sheet with as many blanks as fit, ready for the cutting machine. */
export function sheetDxfOf(design: Design): Blob {
  const { blank, lines } = build(design);
  const { spots } = nest(blank, lines, design.sheet, design.weight);
  return new Blob([toDxf(blank, lines, { ...design.sheet, spots })], { type: "image/vnd.dxf" });
}

const tooLarge = "The picture is too large for this browser.";
/** The box as a picture, from any side and at any stage of the folding. */
export async function pictureOf(design: Design, fold: number, orbit: import("@/stage/camera").Orbit, { size = 2000, white = true, print = true } = {}): Promise<Blob> {
  const [{ Stage }, { cameraFor, lowest }, { paintPattern }, { fleckTile }] = await Promise.all([import("@/stage/stage"), import("@/stage/camera"), import("@/stage/paint"), import("@/stage/flecks")]);
  const { blank } = build(design);
  const { family, layers, grounds, images } = await ready(design, blank);
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const stage = new Stage(canvas, { keep: true });
  try {
    stage.setBlank(blank, { stock: design.stock, inside: design.inside, fibre: { x: 0, y: 0, size: 80, strength: fibresIn(design.stock) } });
    stage.setFlecks(await fleckTile());
    if (print) {
      const texture = document.createElement("canvas");
      paintPattern(texture, blank.bounds, Math.min(4096 / Math.max(blank.bounds.w, blank.bounds.h), 24), { blank, layers, grounds, family, images });
      stage.setPrint(texture, blank.bounds);
    }
    const pose = blank.pose(fold);
    stage.draw({ pose, camera: cameraFor(blank, fold, pose, { ...orbit, x: 0, y: 0 }, size, size), ground: { kind: "table", level: lowest(blank, pose) }, shadow: 0.4 * during(fold, 0.05, 0.5) });
    if (!white) return await packed(canvas, tooLarge);
    const picture = document.createElement("canvas");
    picture.width = size;
    picture.height = size;
    const context = picture.getContext("2d");
    if (!context) throw new Error("This browser cannot make the picture.");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, size, size);
    context.drawImage(canvas, 0, 0);
    return await packed(picture, tooLarge);
  } finally {
    stage.dispose();
    canvas.width = 1;
  }
}

