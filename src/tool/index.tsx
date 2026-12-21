"use client";
import { useState, useRef, useEffect } from "react";
import { Upload, RotateCcw, Play, Pause } from "lucide-react";
import { carton, base, previewFaces, type Pack } from "./box";
import { Studio } from "./studio";
import { clamp } from "./util";
import "./studio.css";

const palettes = [
  ["Mandarin", "#ff6939", "#301825", "#ffeac7"],
  ["Moss", "#173e33", "#f8e9c1", "#b2d284"],
  ["Iris", "#c9b9ff", "#2d1647", "#f45333"],
  ["Pool", "#1437a6", "#f3ecba", "#99d9ff"],
  ["Kraft", "#d5af83", "#2b211e", "#f5ebd6"],
];
function Dimension({
  label,
  n,
  change,
}: {
  label: string;
  n: number;
  change: (v: number) => void;
}) {
  const [edit, setEdit] = useState<string | null>(null);
  function commit() {
    if (edit !== null) change(clamp(Math.round(Number(edit) || n), 20, 180));
    setEdit(null);
  }
  return (
    <label>
      {label}
      <input
        className="field"
        type="number"
        min="20"
        max="180"
        value={edit ?? n}
        onChange={(e) => {
          setEdit(e.target.value);
          const v = Number(e.target.value);
          if (v >= 20 && v <= 180) change(Math.round(v));
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        onBlur={commit}
      />
    </label>
  );
}
export default function FoldLab() {
  const [p, set] = useState<Pack>(base),
    [amount, setAmount] = useState(100),
    [playing, play] = useState(false),
    [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const patch = (props: Partial<Pack>) => set((old) => ({ ...old, ...props }));
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const start = performance.now();
    function step(now: number) {
      const t = clamp((now - start) / 2200, 0, 1);
      setAmount(Math.round(50 * (1 - Math.cos(t * Math.PI))));
      if (t === 1) play(false);
      else frame = requestAnimationFrame(step);
    }
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [playing]);
  async function artwork(file: File) {
    setError("");
    try {
      if (file.size > 12000000 || !/^image\/(jpeg|png|webp)$/.test(file.type))
        throw Error();
      const bmp = await createImageBitmap(file);
      const canvas = document.createElement("canvas"),
        scale = Math.min(1, 768 / Math.max(bmp.width, bmp.height));
      canvas.width = Math.max(1, Math.round(bmp.width * scale));
      canvas.height = Math.max(1, Math.round(bmp.height * scale));
      canvas
        .getContext("2d")!
        .drawImage(bmp, 0, 0, canvas.width, canvas.height);
      bmp.close();
      patch({ logo: canvas.toDataURL() });
    } catch {
      setError("Use a PNG, JPG or WebP smaller than 12 MB.");
    }
  }
  return (
    <Studio
      slug="foldlab"
      title="Packaging studio"
      tagline="Design a custom box and print its cut pattern to scale."
      label={p.w + " × " + p.d + " × " + p.h + " mm"}
      faces={carton(p, 0)}
      model={previewFaces(p, amount)}
      note="Glue the narrow seam inside the back. Fold the small side flaps inward first, then tuck the lid tabs behind the back. For paper mockups, allow extra space for thick stock."
      stageControls={
        <div className="bar">
          <button
            type="button"
            className="tool"
            aria-label={playing ? "Pause folding" : "Play fold animation"}
            onClick={() => play(!playing)}
          >
            {playing ? <Pause /> : <Play />}
          </button>
          <label htmlFor="foldAmount">Fold</label>
          <input
            id="foldAmount"
            style={{ flex: "1 1 90px" }}
            type="range"
            value={amount}
            onChange={(e) => {
              play(false);
              setAmount(+e.target.value);
            }}
          />
          <span className="code">{amount}%</span>
        </div>
      }
    >
      <div className="part">
        <div className="tools end">
          <h2>Structure</h2>
          <button
            type="button"
            className="tool"
            aria-label="Reset design"
            onClick={() => {
              set(base);
              play(false);
              setAmount(100);
              setError("");
            }}
          >
            <RotateCcw />
          </button>
        </div>
        <div className="panes">
          {(["carton", "open", "sleeve"] as const).map((v, i) => (
            <button
              type="button"
              key={v}
              aria-pressed={p.shape === v}
              onClick={() => patch({ shape: v })}
            >
              {["Carton", "Open top", "Sleeve"][i]}
            </button>
          ))}
        </div>
        <div className="thirds">
          {(["w", "d", "h"] as const).map((f, i) => (
            <Dimension
              key={f}
              label={["Width", "Depth", "Height"][i]}
              n={p[f]}
              change={(v) => patch({ [f]: v })}
            />
          ))}
        </div>
        <p className="hint">Finished dimensions in millimetres · 20–180 mm</p>
      </div>
      <div className="part">
        <h2>Colour story</h2>
        <div className="swatches">
          {palettes.map(([name, stock, ink, accent]) => (
            <button
              type="button"
              key={name}
              title={name}
              aria-label={name}
              aria-pressed={p.stock === stock}
              style={{
                background:
                  "linear-gradient(122deg," +
                  stock +
                  " 58%," +
                  accent +
                  " 58%)",
              }}
              onClick={() => patch({ stock, ink, accent })}
            />
          ))}
        </div>
        <div className="thirds">
          {(["stock", "ink", "accent"] as const).map((f, i) => (
            <label key={f}>
              {["Paper", "Ink", "Motif"][i]}
              <input
                style={{ width: "100%" }}
                type="color"
                value={p[f]}
                onChange={(e) => patch({ [f]: e.target.value })}
              />
            </label>
          ))}
        </div>
      </div>
      <div className="part">
        <h2>Artwork</h2>
        <label>
          Brand
          <input
            className="field"
            maxLength={24}
            value={p.title}
            onChange={(e) => patch({ title: e.target.value })}
          />
        </label>
        <label>
          Product line
          <input
            className="field"
            maxLength={40}
            value={p.detail}
            onChange={(e) => patch({ detail: e.target.value })}
          />
        </label>
        <input
          hidden
          type="file"
          accept="image/png,image/jpeg,image/webp"
          ref={input}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) artwork(file);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          className="btn"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (e.dataTransfer.files[0]) artwork(e.dataTransfer.files[0]);
          }}
          onClick={() => input.current?.click()}
        >
          <Upload />
          {p.logo ? "Replace artwork" : "Choose or drop a logo"}
        </button>
        {error && <p role="alert">{error}</p>}
        {p.logo ? (
          <>
            <label>
              Logo width · {p.logoWidth}%
              <input
                type="range"
                min={12}
                max={95}
                value={p.logoWidth}
                onChange={(e) => patch({ logoWidth: +e.target.value })}
              />
            </label>
            <label>
              Vertical position · {p.logoY}%
              <input
                type="range"
                min={25}
                max={75}
                value={p.logoY}
                onChange={(e) => patch({ logoY: +e.target.value })}
              />
            </label>
            <button
              type="button"
              className="btn"
              onClick={() => patch({ logo: "" })}
            >
              Remove logo
            </button>
          </>
        ) : (
          <label className="check">
            <input
              type="checkbox"
              checked={p.motif}
              onChange={(e) => patch({ motif: e.target.checked })}
            />
            Flower motif
          </label>
        )}
      </div>
    </Studio>
  );
}
