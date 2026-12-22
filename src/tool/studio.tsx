"use client";
import { useState, useRef, type ReactNode } from "react";
import { plural, rtl, t } from "@/i18n";
import { useLocale } from "@/use-locale";
import {
  Box,
  FileDown,
  ImageDown,
  RotateCcw,
  FileCode,
  Scan,
  ZoomIn,
  ZoomOut,
  Move3d,
  SlidersHorizontal,
} from "lucide-react";
import { clamp, download } from "./util";
import { net, project, tiles, savePrint, renderPNG, type Face } from "./paper";
import { useMeasurements } from "./presentation";

export function Studio({
  slug,
  title,
  tagline,
  label,
  faces,
  model,
  children,
  stageControls,
  note,
  loading,
  fonts,
}: {
  slug: string;
  title: string;
  tagline: string;
  label: string;
  faces: Face[];
  model: Face[];
  children: ReactNode;
  stageControls?: ReactNode;
  note?: string;
  loading: boolean;
  fonts: string;
}) {
  const lang = useLocale();
  const { dimensions, percent } = useMeasurements(lang);
  const [flat, setFlat] = useState(false),
    [yaw, setYaw] = useState(-32),
    [pitch, setPitch] = useState(23),
    [zoom, setZoom] = useState(1);
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [marks, setMarks] = useState(true),
    [artwork, setArtwork] = useState(true),
    [pan, setPan] = useState([0, 0]),
    [size, setSize] = useState("a4");
  const start = useRef<[number, number, number, number] | null>(null);
  const paper = net(faces, marks, artwork, {
    lang,
    fonts,
    title: t("Cut pattern"),
  });
  const { rows, cols } = tiles(paper.w, paper.h, size);
  const sheetCount = rows * cols;
  const patternSize = dimensions([paper.w, paper.h], "mm");
  const rendered = project(model, yaw, pitch, {
    lang,
    fonts,
    title: t("3D preview"),
  });
  const drawing = flat ? paper.svg : rendered;
  const canPan = flat && zoom > 1;
  const limit = Math.max(0, 43 * (zoom - 1));
  const panX = clamp(pan[0], -limit, limit),
    panY = clamp(pan[1], -limit, limit);
  function reset() {
    setPan([0, 0]);
    setPitch(23);
    setYaw(-32);
    setZoom(1);
  }
  async function run(format: string) {
    setBusy(true);
    setMessage("");
    try {
      if (format === "pdf") {
        await savePrint(paper, size, slug, {
          mark: dimensions([20], "mm"),
          scale: percent(100),
          rtl: rtl(),
        });
      } else if (format === "png") await renderPNG(rendered, slug);
      else download(paper.svg, slug + ".svg", "image/svg+xml");
    } catch {
      setMessage(
        "Couldn’t render this design. Try smaller dimensions or an image with fewer pixels.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className={slug}>
      <div className="intro">
        <div>
          <h1>{title}</h1>
          <p>{tagline}</p>
        </div>
        <div className="tools">
          <button
            type="button"
            className="btn"
            disabled={busy || loading}
            onClick={() => run("png")}
          >
            <ImageDown />
            Mockup PNG
          </button>
          <button
            type="button"
            className="btn"
            disabled={busy || loading}
            onClick={() => run("svg")}
          >
            <FileCode />
            SVG
          </button>
          <button
            type="button"
            className="btn primary"
            translate="no"
            disabled={busy || loading}
            onClick={() => run("pdf")}
          >
            <FileDown />
            {t(busy ? "Preparing…" : "Print PDF")}
          </button>
        </div>
      </div>
      {message && (
        <p role="alert" className="message" translate="no">
          {t(message)}
        </p>
      )}
      <div className="deck">
        <div className="work">
          <div className="card" id="preview">
            <div className="bar">
              <div className="panes">
                <button
                  type="button"
                  aria-pressed={!flat}
                  onClick={() => {
                    setFlat(false);
                    setPan([0, 0]);
                    setZoom(1);
                  }}
                >
                  <Box />
                  3D preview
                </button>
                <button
                  type="button"
                  aria-pressed={flat}
                  onClick={() => {
                    setFlat(true);
                    setPan([0, 0]);
                    setZoom(1);
                  }}
                >
                  <Scan />
                  Cut pattern
                </button>
              </div>
              <div className="tools">
                <button
                  type="button"
                  className="tool"
                  aria-label="Zoom out"
                  disabled={zoom <= 0.5}
                  onClick={() => {
                    const next = Math.max(0, limit - 10.75);
                    setPan([
                      clamp(panX, -next, next),
                      clamp(panY, -next, next),
                    ]);
                    setZoom((z) => Math.max(0.5, z - 0.25));
                  }}
                >
                  <ZoomOut />
                </button>
                <span className="code" translate="no">
                  {percent(zoom * 100)}
                </span>
                <button
                  type="button"
                  className="tool"
                  aria-label="Zoom in"
                  disabled={zoom >= 3}
                  onClick={() => setZoom((z) => Math.min(3, z + 0.25))}
                >
                  <ZoomIn />
                </button>
                <button
                  type="button"
                  className="tool"
                  aria-label="Reset camera"
                  onClick={reset}
                >
                  <RotateCcw />
                </button>
                <a
                  className="tool jump"
                  href="#structure"
                  aria-label="Structure"
                >
                  <SlidersHorizontal />
                </a>
              </div>
            </div>
            <div
              className={
                "stage " + (flat ? "plan" : "") + (canPan ? " pan-enabled" : "")
              }
            >
              <svg
                tabIndex={0}
                role="img"
                data-preview=""
                aria-label={t(
                  flat
                    ? canPan
                      ? "Drag or use arrows to pan"
                      : "Flattened printable pattern"
                    : "3D model. Drag or use arrows to rotate.",
                )}
                className="scene"
                onKeyDown={(e) => {
                  if ((flat && !canPan) || !e.key.startsWith("Arrow")) return;
                  e.preventDefault();
                  if (canPan) {
                    const x =
                      e.key === "ArrowRight"
                        ? -8
                        : e.key === "ArrowLeft"
                          ? 8
                          : 0;
                    const y =
                      e.key === "ArrowDown" ? -8 : e.key === "ArrowUp" ? 8 : 0;
                    setPan([
                      clamp(panX + x, -limit, limit),
                      clamp(panY + y, -limit, limit),
                    ]);
                    return;
                  }
                  if (["ArrowRight", "ArrowLeft"].includes(e.key))
                    setYaw((y) => y + (e.key === "ArrowRight" ? 10 : -10));
                  else
                    setPitch((p) =>
                      clamp(p + (e.key === "ArrowUp" ? 10 : -10), -89, 89),
                    );
                }}
                onPointerDown={(e) => {
                  if ((flat && !canPan) || !e.isPrimary || e.button !== 0)
                    return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  start.current = [
                    e.clientX,
                    e.clientY,
                    canPan ? panX : yaw,
                    canPan ? panY : pitch,
                  ];
                }}
                onPointerMove={(e) => {
                  if (
                    !start.current ||
                    !e.currentTarget.hasPointerCapture(e.pointerId)
                  )
                    return;
                  const [x, y, a, b] = start.current;
                  if (canPan) {
                    const { width, height } =
                      e.currentTarget.getBoundingClientRect();
                    setPan([
                      clamp(a + (100 * (e.clientX - x)) / width, -limit, limit),
                      clamp(
                        b + (100 * (e.clientY - y)) / height,
                        -limit,
                        limit,
                      ),
                    ]);
                    return;
                  }
                  setYaw(a + (e.clientX - x) * 0.55);
                  setPitch(clamp(b + (e.clientY - y) * 0.48, -89, 89));
                }}
                onLostPointerCapture={() => {
                  start.current = null;
                }}
              >
                <image
                  x={50 - 43 * zoom + (canPan ? panX : 0) + "%"}
                  y={50 - 43 * zoom + (canPan ? panY : 0) + "%"}
                  width={86 * zoom + "%"}
                  height={86 * zoom + "%"}
                  preserveAspectRatio="xMidYMid meet"
                  href={
                    "data:image/svg+xml;charset=utf-8," +
                    encodeURIComponent(drawing)
                  }
                />
              </svg>
              <span className="stage-label" translate="no">
                {label}
              </span>
              {!flat && (
                <span className="drag">
                  <Move3d size={16} /> Drag to rotate
                </span>
              )}
            </div>
            {flat ? (
              <div className={"bar legend" + (marks ? "" : " fold-hidden")}>
                <b>Cut along the solid lines</b>
                <span className="hint" translate="no">
                  {t(
                    marks
                      ? "Score along the dashed lines before folding"
                      : "Fold lines hidden",
                  )}
                </span>
                <span className="code" translate="no" dir="ltr">
                  {patternSize}
                </span>
              </div>
            ) : (
              stageControls
            )}
          </div>
          <div className="card printopts">
            <div className="bar">
              <div>
                <h2>Print setup</h2>
                <p className="hint" translate="no">
                  {plural(sheetCount, "{count} sheet", "{count} sheets")} ·{" "}
                  {t("{size} pattern", {
                    size: rtl() ? "\u2066" + patternSize + "\u2069" : patternSize,
                  })}
                </p>
              </div>
              <div className="tools">
                <label className="check">
                  <input
                    type="checkbox"
                    checked={marks}
                    onChange={(e) => setMarks(e.target.checked)}
                  />
                  Fold lines
                </label>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={artwork}
                    onChange={(e) => setArtwork(e.target.checked)}
                  />
                  Artwork
                </label>
              </div>
              <div className="panes">
                {[
                  ["a4", "A4"],
                  ["letter", "US Letter"],
                  ["custom", "Full size"],
                ].map(([v, l]) => (
                  <button
                    type="button"
                    key={v}
                    aria-pressed={size === v}
                    onClick={() => setSize(v)}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>
            <p className="hint" translate="no">
              {t("Print at 100% scale. Check that the reference line measures 20 mm.")}{" "}
              {sheetCount > 1 &&
                t(
                  "Trim each sheet along the grey border. Match the column and row numbers, then tape the sheets together.",
                ) + " "}
              {note && t(note)}
            </p>
          </div>
        </div>
        <div className="card controls">{children}</div>
      </div>
    </section>
  );
}
