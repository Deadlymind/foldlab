// One more page for the PDF: the box at every stage of the folding, drawn from
// the same model that folds it on the screen, with what to do in between.
import type { Blank } from "@/box/blank";
import { shade } from "@/box/colour";
import { type PaperId, papers } from "@/box/pages";
import { solid } from "@/box/solid";
import { rtl } from "@/i18n";
import { moments } from "./moments";

export type GuideText = { title: string; size: string; legend: { cut: string; crease: string; glue: string }; steps: readonly string[] };

export async function guidePage(blank: Blank, { title, size, legend, steps }: GuideText, colours: { stock: string; inside: string }, paper: PaperId, family: string): Promise<{ picture: Uint8Array; width: number; height: number }> {
  const { width, height } = papers[paper === "full" || paper === "a3" ? "a4" : paper];
  const scale = 200 / 25.4;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot draw the folding guide.");
  context.scale(scale, scale);
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  const edge = 14;
  // Languages that run from right to left begin on the right, and so do the columns.
  const mirrored = rtl();
  context.direction = mirrored ? "rtl" : "ltr";
  const across = (from: number): number => (mirrored ? width - from : from);
  context.fillStyle = "#2b1a0f";
  context.font = `800 extra-condensed 17px ${family}`;
  context.fillText(title, across(edge), edge + 13, width - 2 * edge);
  context.font = `400 4px ${family}`;
  context.fillText(size, across(edge), edge + 21, width - 2 * edge);
  let x = edge;
  for (const [label, colour, dash] of [[legend.cut, "#c81e1e", []], [legend.crease, "#1c5bb8", [2.4, 1.3]], [legend.glue, "#7ea3d6", [0.5, 0.7]]] as const) {
    context.strokeStyle = colour;
    context.lineWidth = 0.6;
    context.setLineDash([...dash]);
    context.beginPath();
    context.moveTo(across(x), edge + 27.7);
    context.lineTo(across(x + 10), edge + 27.7);
    context.stroke();
    context.setLineDash([]);
    context.fillText(label, across(x + 12), edge + 29);
    x += 20 + context.measureText(label).width;
  }

  const columns = 2;
  const rows = Math.ceil(steps.length / columns);
  const top = edge + 38;
  const cellWidth = (width - 2 * edge - 8) / columns;
  const cellHeight = Math.min(104, (height - top - edge) / rows);
  const times = moments(blank.steps);
  steps.forEach((step, index) => {
    const left = edge + (index % columns) * (cellWidth + 8);
    const y = top + Math.floor(index / columns) * cellHeight;
    const lines = wrapped(context, step, cellWidth, `400 4px ${family}`);
    const room = cellHeight - 10 - lines.length * 5.4;
    const t = times[index];
    const share = Math.min(1, t * 1.7);
    const drawing = solid(blank, blank.pose(t), { yaw: blank.view.yaw * share, pitch: blank.view.pitch * share });
    const zoom = Math.min(cellWidth / drawing.box.w, room / drawing.box.h) * 0.94;
    const start = mirrored ? width - left - drawing.box.w * zoom : left;
    const at = ([a, b]: readonly [number, number]) => [start + (a - drawing.box.x) * zoom, y + room - (drawing.box.y + drawing.box.h - b) * zoom] as const;
    context.lineJoin = "round";
    for (const piece of drawing.pieces) {
      const fill = shade(piece.print ? colours.stock : colours.inside, piece.light);
      context.beginPath();
      for (const loop of piece.loops) {
        loop.forEach((point, corner) => (corner ? context.lineTo(...at(point)) : context.moveTo(...at(point))));
        context.closePath();
      }
      context.fillStyle = fill;
      context.strokeStyle = fill;
      context.lineWidth = 0.12;
      context.fill("evenodd");
      context.stroke();
      for (const [list, colour] of [[piece.creases, "#1c5bb8"], [piece.cuts, "#2b1a0f"]] as const) {
        context.beginPath();
        for (const [a, b] of list) {
          context.moveTo(...at(a));
          context.lineTo(...at(b));
        }
        context.strokeStyle = colour;
        context.lineWidth = 0.28;
        context.stroke();
      }
    }
    context.fillStyle = "#2b1a0f";
    context.font = `400 4px ${family}`;
    lines.forEach((line, row) => context.fillText(line, across(left), y + room + 8 + row * 5.4, cellWidth));
  });
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("This browser cannot draw the folding guide.");
  return { picture: new Uint8Array(await blob.arrayBuffer()), width, height };
}

/** Breaks a sentence into lines. Scripts without spaces break between any two characters. */
function wrapped(context: CanvasRenderingContext2D, text: string, width: number, font: string): string[] {
  context.font = font;
  const loose = /[\u2e80-\u9fff\u0e00-\u0e7f]/.test(text);
  const parts = loose ? [...text] : text.split(" ");
  const lines: string[] = [];
  let line = "";
  for (const part of parts) {
    const next = line ? line + (loose ? "" : " ") + part : part;
    if (line && context.measureText(next).width > width) {
      lines.push(line);
      line = part;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}
