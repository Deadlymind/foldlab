// Pictures from outside become plain pixels of a sensible size. Drawings are
// drawn once here, so nothing inside them can run or reach for the network.
import { t } from "@/i18n";

/** Sharp enough for a panel of 170 mm at 300 dots per inch. */
const longest = 2048;
export type Raster = { src: string; ratio: number; pixels: number; name: string };

const isDrawing = ({ name, type }: File): boolean => type === "image/svg+xml" || /\.svg$/i.test(name);

/** Browsers disagree about drawings without a size, so this one gets a size from its view box. */
async function drawingOf(file: File): Promise<Blob> {
  const page = new DOMParser().parseFromString(await file.text(), "image/svg+xml");
  const root = page.documentElement;
  if (root.nodeName.toLowerCase() !== "svg" || page.querySelector("parsererror")) throw new Error(t("This drawing is damaged."));
  const [, , w, h] = (root.getAttribute("viewBox") ?? "").split(/[\s,]+/).map(Number);
  const inPixels = (name: string): number => {
    const value = root.getAttribute(name) ?? "";
    return value.includes("%") ? Number.NaN : Number.parseFloat(value);
  };
  const width = w > 0 && h > 0 ? w : inPixels("width");
  const height = w > 0 && h > 0 ? h : inPixels("height");
  if (width > 0 && height > 0) {
    const scale = longest / Math.max(width, height);
    if (!(w > 0 && h > 0)) root.setAttribute("viewBox", `0 0 ${width} ${height}`);
    root.setAttribute("width", String(Math.max(1, Math.round(width * scale))));
    root.setAttribute("height", String(Math.max(1, Math.round(height * scale))));
  }
  return new Blob([new XMLSerializer().serializeToString(root)], { type: "image/svg+xml" });
}

async function decoded(blob: Blob): Promise<HTMLImageElement> {
  const address = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = address;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(address);
  }
}

/** Whether any part of a picture can be seen through. */
function isOpen(context: CanvasRenderingContext2D, width: number, height: number): boolean {
  const { data } = context.getImageData(0, 0, width, height);
  for (let at = 3; at < data.length; at += 4) if (data[at] < 250) return true;
  return false;
}

export async function rasterOf(file: File): Promise<Raster> {
  let image: HTMLImageElement;
  try {
    image = await decoded(isDrawing(file) ? await drawingOf(file) : file);
  } catch {
    throw new Error(t("{name} could not be read. It may be damaged, or this browser does not know the format.", { name: file.name }));
  }
  const { naturalWidth, naturalHeight } = image;
  if (!naturalWidth || !naturalHeight) throw new Error(t("{name} is empty.", { name: file.name }));
  const scale = Math.min(1, longest / Math.max(naturalWidth, naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(naturalHeight * scale));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error(t("This browser cannot open pictures."));
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const src = isOpen(context, canvas.width, canvas.height) || isDrawing(file) ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", 0.9);
  const { width, height } = canvas;
  canvas.width = 0;
  return { src, ratio: Math.min(50, Math.max(0.02, width / height)), pixels: width, name: file.name.replace(/\.[^.]+$/, "").slice(0, 120) };
}
