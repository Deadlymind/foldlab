import { download, svgImage, raster } from "./util";

export type Point = [number, number];
export type Vec = [number, number, number];
export type Face = {
  id: string;
  poly: Point[];
  world: Vec[];
  fill: string;
  art?: string;
  folds?: number[];
};
export function vector(a: Vec, b: Vec, t = 1): Vec {
  return [a[0] + b[0] * t, a[1] + b[1] * t, a[2] + b[2] * t];
}
export function scaled(v: Vec, t: number): Vec {
  return [v[0] * t, v[1] * t, v[2] * t];
}
export function cross(a: Vec, b: Vec): Vec {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}
export function rotate([x, y, z]: Vec, yaw: number, pitch: number): Vec {
  const a = (yaw * Math.PI) / 180,
    b = (pitch * Math.PI) / 180,
    r = x * Math.cos(a) + z * Math.sin(a),
    q = z * Math.cos(a) - x * Math.sin(a);
  return [
    r,
    y * Math.cos(b) + q * Math.sin(b),
    q * Math.cos(b) - y * Math.sin(b),
  ];
}
export function bounds(points: Point[]) {
  const xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1]),
    x = Math.min(...xs),
    y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}
export function lines(points: Point[]) {
  return points.map((p) => p.join(",")).join(" ");
}
export const escapeXML = (s: string) =>
  s
    .replace(/[<>&"']/g, (ch) => "&#" + ch.charCodeAt(0) + ";")
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ud800-\udfff\ufffe\uffff]/gu, "");
const precise = (n: number) => Number(n.toFixed(6));
type Presentation = { lang: string; title: string; fonts: string };
function svgStart(lang: string) {
  const code = escapeXML(lang);
  return `<svg xmlns="http://www.w3.org/2000/svg" lang="${code}" xml:lang="${code}"`;
}
function svgFonts(css?: string) {
  return css ? "<style>" + escapeXML(css) + "</style>" : "";
}
export function net(
  faces: Face[],
  foldMarks = true,
  artwork = true,
  presentation?: Presentation,
) {
  const box = bounds(faces.flatMap((f) => f.poly)),
    w = precise(box.w + 10),
    h = precise(box.h + 10),
    left = precise(box.x - 5),
    top = precise(box.y - 5);
  const edges = new Set<string>();
  let parts = artwork ? svgFonts(presentation?.fonts) : "",
    cuts = "",
    scores = "";
  for (const f of faces) {
    if (artwork)
      parts +=
        '<g data-panel="' +
        f.id +
        '"><polygon points="' +
        lines(f.poly) +
        '" fill="' +
        f.fill +
        '"/>' +
        (f.art || "") +
        "</g>";
    f.poly.forEach(([x, y], i) => {
      const [u, v] = f.poly[(i + 1) % f.poly.length];
      const a = precise(x) + " " + precise(y);
      const b = precise(u) + " " + precise(v);
      const key = [a, b].sort().join("|");
      if (edges.has(key)) return;
      edges.add(key);
      const path = "M" + a + "L" + b;
      if (f.folds?.includes(i)) {
        if (foldMarks) scores += path;
      } else cuts += path;
    });
  }
  // Light dashes remain visible on dark stock without a second score path.
  const stock = parseInt(faces[0].fill.slice(1), 16);
  const brightness =
    (stock >> 16) * 0.299 +
    ((stock >> 8) & 255) * 0.587 +
    (stock & 255) * 0.114;
  const scoreColour = artwork && brightness < 130 ? "#c8e2ff" : "#18418b";
  const marking =
    '<path id="cut" d="' +
    cuts +
    '" stroke="#1f2330" stroke-width="0.22" fill="none"/>' +
    (foldMarks
      ? '<path id="score" d="' +
        scores +
        '" stroke="' +
        scoreColour +
        '" stroke-width=".26" stroke-dasharray="1.4 1" fill="none"/>'
      : "");
  const lang = presentation?.lang ?? "en";
  const title = presentation?.title ?? "";
  const svg =
    svgStart(lang) +
    ' width="' +
    w +
    'mm" height="' +
    h +
    'mm" viewBox="' +
    left +
    " " +
    top +
    " " +
    w +
    " " +
    h +
    '">' +
    (title ? "<title>" + escapeXML(title) + "</title>" : "") +
    parts +
    marking +
    "</svg>";
  return { svg, w, h, left, top, parts, cuts, scores, lang, title };
}
export function project(
  faces: Face[],
  yaw: number,
  pitch: number,
  presentation?: Presentation,
) {
  const list = faces
    .map((f) => {
      const p = f.world.map((v) => rotate(v, yaw, pitch));
      const [s, t, u] = p,
        normal = cross(vector(t, s, -1), vector(u, s, -1));
      const light =
        (normal[0] * -0.48 + normal[1] * -0.7 + normal[2] * 0.4) /
        (Math.hypot(...normal) || 1);
      const depth = p.reduce((v, b) => v + b[2], 0) / p.length;
      const projected = p.map(([x, y]) => [x, y] as Point);
      const [[x, y], [xx, xy], [yx, yy]] = f.poly;
      const a = xx - x,
        b = xy - y,
        c = yx - x,
        d = yy - y,
        det = a * d - b * c;
      const ux = ((t[0] - s[0]) * d - (u[0] - s[0]) * b) / det,
        vx = ((u[0] - s[0]) * a - (t[0] - s[0]) * c) / det;
      const uy = ((t[1] - s[1]) * d - (u[1] - s[1]) * b) / det,
        vy = ((u[1] - s[1]) * a - (t[1] - s[1]) * c) / det;
      const transform =
        "matrix(" +
        [ux, uy, vx, vy, s[0] - ux * x - vx * y, s[1] - uy * x - vy * y].join(
          " ",
        ) +
        ")";
      const face =
        '<g transform="' +
        transform +
        '"><polygon fill="' +
        f.fill +
        '" points="' +
        lines(f.poly) +
        '"/>' +
        (normal[2] > 0 ? f.art || "" : "") +
        '<polygon points="' +
        lines(f.poly) +
        '" fill="#120c22" opacity="' +
        (normal[2] > 0 ? 0.18 - 0.17 * light : 0.23) +
        '" stroke="#1114" stroke-width=".3"/></g>';
      return { depth, face, projected };
    })
    .sort((a, b) => a.depth - b.depth);
  const box = bounds(list.flatMap((f) => f.projected)),
    m = Math.max(box.w, box.h) * 0.05;
  return (
    svgStart(presentation?.lang ?? "en") +
    ' viewBox="' +
    [box.x - m, box.y - m, box.w + 2 * m, box.h + 2 * m].join(" ") +
    '" width="1500" height="1500">' +
    (presentation
      ? "<title>" + escapeXML(presentation.title) + "</title>"
      : "") +
    svgFonts(presentation?.fonts) +
    list.map((f) => f.face).join("") +
    "</svg>"
  );
}
export function tiles(w: number, h: number, size: string) {
  const [a, b] =
    size === "a4"
      ? [210, 297]
      : size === "letter"
        ? [215.9, 279.4]
        : [w + 14, h + 20];
  const plan = (width: number, height: number) => {
    const dx = precise(width - 14),
      dy = precise(height - 20);
    return {
      width,
      height,
      dx,
      dy,
      cols: Math.ceil(precise(w / dx)),
      rows: Math.ceil(precise(h / dy)),
    };
  };
  const x = plan(a, b),
    y = plan(b, a);
  return x.rows * x.cols <= y.rows * y.cols ? x : y;
}
type PrintLabels = { mark: string; scale: string; rtl: boolean };

// PDF's standard fonts cannot encode all scripts. Let the browser shape
// these captions, keeping the calibration line and all cut paths vector.
async function footerImage(width: number, caption: string, labels: PrintLabels) {
  const canvas = document.createElement("canvas");
  const px = 18;
  canvas.width = Math.ceil(width * px);
  canvas.height = 5 * px;
  const ctx = canvas.getContext("2d")!;
  const family = '"Loadout Script", Arial, sans-serif';
  await document.fonts
    .load("38px " + family, caption + labels.mark)
    .catch(() => []);
  ctx.direction = "ltr";
  ctx.font = "44px " + family;
  ctx.fillText(caption, 0, 4 * px, (width - 25) * px);
  ctx.direction = labels.rtl ? "rtl" : "ltr";
  ctx.font = "38px " + family;
  ctx.textAlign = "center";
  ctx.fillText(labels.mark, (width - 12) * px, 3 * px, 20 * px);
  return (await raster(canvas)).arrayBuffer();
}
export async function savePrint(
  result: ReturnType<typeof net>,
  size: string,
  name: string,
  labels: PrintLabels,
) {
  const { w, h, parts, cuts, scores, left, top, lang, title } = result;
  const {
    PDFDocument,
    rgb,
    pushGraphicsState,
    popGraphicsState,
    rectangle,
    clip,
    endPath,
  } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  pdf.setLanguage(lang);
  pdf.setTitle("FoldLab — " + title);
  const { width, height, cols, rows } = tiles(w, h, size);
  const mm = 72 / 25.4;
  for (let row = 0; row < rows; row++)
    for (let col = 0; col < cols; col++) {
      const page = pdf.addPage([width * mm, height * mm]);
      const cw = w / cols,
        ch = h / rows;
      const originX = left + col * cw,
        originY = top + row * ch;
      const x = 7 * mm,
        y = (height - 7 - ch) * mm;
      // Render only the active tile, preserving the physical position of
      // every edge even when the bitmap must use rounded pixel dimensions.
      if (parts) {
        const canvas = document.createElement("canvas");
        const factor = Math.min(300 / 25.4, Math.sqrt(12_000_000 / (cw * ch)));
        canvas.width = Math.ceil(cw * factor);
        canvas.height = Math.ceil(ch * factor);
        const tile =
          svgStart(lang) +
          ' width="' +
          canvas.width +
          '" height="' +
          canvas.height +
          '" preserveAspectRatio="none" viewBox="' +
          [originX, originY, cw, ch].join(" ") +
          '">' +
          parts +
          "</svg>";
        const ctx = canvas.getContext("2d")!;
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(await svgImage(tile), 0, 0);
        const png = await pdf.embedPng(
          await (await raster(canvas)).arrayBuffer(),
        );
        canvas.width = canvas.height = 0;
        page.drawImage(png, { x, y, width: cw * mm, height: ch * mm });
      }
      if (cols * rows > 1)
        page.drawRectangle({
          x,
          y,
          width: cw * mm,
          height: ch * mm,
          borderWidth: 0.4,
          borderColor: rgb(0.77, 0.78, 0.8),
        });
      page.pushOperators(
        pushGraphicsState(),
        rectangle(x, y, cw * mm, ch * mm),
        clip(),
        endPath(),
      );
      const position = {
        x: x - originX * mm,
        y: y + (ch + originY) * mm,
        scale: mm,
      };
      page.drawSvgPath(cuts, {
        ...position,
        borderColor: rgb(0.12, 0.14, 0.19),
        borderWidth: 0.22,
      });
      if (scores) {
        page.drawSvgPath(scores, {
          ...position,
          borderColor: rgb(1, 1, 1),
          borderWidth: 0.35,
        });
        page.drawSvgPath(scores, {
          ...position,
          borderColor: rgb(0.21, 0.35, 0.67),
          borderWidth: 0.26,
          borderDashArray: [1.4, 1],
        });
      }
      page.pushOperators(popGraphicsState());
      const start = (width - 29) * mm;
      const caption =
        name + "   /   " + (col + 1) + "," + (row + 1) + "   /   " + labels.scale;
      if (/^[ -~]+$/.test(caption + labels.mark)) {
        page.drawText(caption, { x, y: 7 * mm, size: 7 });
        page.drawText(labels.mark, { x: start, y: 8 * mm, size: 6 });
      } else {
        const footer = await pdf.embedPng(
          await footerImage(width - 14, caption, labels),
        );
        page.drawImage(footer, {
          x,
          y: 6 * mm,
          width: (width - 14) * mm,
          height: 5 * mm,
        });
      }
      page.drawLine({
        start: { x: start, y: 7 * mm },
        end: { x: start + 20 * mm, y: 7 * mm },
        thickness: 1,
      });
    }
  const bytes = await pdf.save();
  download(
    new Blob([new Uint8Array(bytes)], { type: "application/pdf" }),
    name + ".pdf",
  );
}
export async function renderPNG(svg: string, name: string) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1800;
  canvas.getContext("2d")!.drawImage(await svgImage(svg), 0, 0, 1800, 1800);
  download(await raster(canvas), name + ".png");
}
