"use client";
import { useState, useRef, useEffect } from "react";
import { Upload, RotateCcw, Play, Pause, Box } from "lucide-react";
import { t } from "@/i18n";
import {
  carton,
  previewFaces,
  displayLength,
  readLength,
  type Unit,
  type Pack,
} from "./box";
import { useDesign, useMeasurements } from "./presentation";
import { useArtworkFonts } from "./use-artwork-fonts";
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
  unit,
  change,
}: {
  label: string;
  n: number;
  unit: Unit;
  change: (v: number) => void;
}) {
  const [edit, setEdit] = useState<string | null>(null);
  function commit() {
    if (edit !== null) change(readLength(edit, unit, n));
    setEdit(null);
  }
  return (
    <label>
      {label}
      <input
        className="field"
        type="number"
        inputMode="decimal"
        min={displayLength(20, unit)}
        max={displayLength(180, unit)}
        step={unit === "mm" ? 0.01 : 0.001}
        value={edit ?? displayLength(n, unit)}
        onChange={(e) => {
          setEdit(e.target.value);
          const v = Number(e.target.value);
          if (v >= displayLength(20, unit) && v <= displayLength(180, unit))
            change(readLength(e.target.value, unit, n));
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
  const [edits, set] = useState<Partial<Pack>>({}),
    [unit, setUnit] = useState<Unit>("mm"),
    [loading, setLoading] = useState(false),
    [amount, setAmount] = useState(100),
    [playing, play] = useState(false),
    [error, setError] = useState("");
  const { lang, pack: p } = useDesign(edits);
  const { dimensions, percent, range } = useMeasurements(lang);
  const fonts = useArtworkFonts(p);
  const input = useRef<HTMLInputElement>(null);
  const request = useRef(0);
  const from = useRef(0);
  function cancelLogo() {
    request.current++;
    setLoading(false);
    setError("");
  }
  const patch = (props: Partial<Pack>) => set((old) => ({ ...old, ...props }));
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const start = performance.now();
    function step(now: number) {
      const t = clamp((now - start) / 2200, 0, 1);
      const fraction = from.current + (1 - from.current) * t;
      setAmount(Math.round(50 * (1 - Math.cos(fraction * Math.PI))));
      if (t === 1) play(false);
      else frame = requestAnimationFrame(step);
    }
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [playing]);
  async function artwork(file: File) {
    const job = ++request.current;
    setLoading(true);
    setError("");
    let bmp: ImageBitmap | undefined;
    try {
      if (file.size > 12000000 || !/^image\/(jpeg|png|webp)$/.test(file.type))
        throw Error();
      bmp = await createImageBitmap(file);
      if (job !== request.current) return;
      const canvas = document.createElement("canvas"),
        scale = Math.min(1, 768 / Math.max(bmp.width, bmp.height));
      canvas.width = Math.max(1, Math.round(bmp.width * scale));
      canvas.height = Math.max(1, Math.round(bmp.height * scale));
      canvas
        .getContext("2d")!
        .drawImage(bmp, 0, 0, canvas.width, canvas.height);
      patch({ logo: canvas.toDataURL() });
    } catch {
      if (job === request.current)
        setError("Choose a PNG, JPG or WebP file up to 12 MB.");
    } finally {
      bmp?.close();
      if (job === request.current) setLoading(false);
    }
  }
  return (
    <Studio
      slug="foldlab"
      title="Packaging studio"
      tagline="Design a custom box and print its cut pattern to scale."
      loading={loading || fonts === null}
      fonts={fonts ?? ""}
      label={dimensions([p.w, p.d, p.h], unit)}
      faces={carton(p, 0)}
      model={previewFaces(p, amount)}
      note={
        p.shape === "carton"
          ? "Glue the narrow tab to the inside of the back panel. Fold the small side flaps in, then tuck the lid and base tabs between the flaps and the back panel. Allow extra room for thick paper."
          : p.shape === "open"
            ? "Glue the narrow tab to the inside of the back panel. Fold the side flaps in, then tuck the base tab between the flaps and the back panel."
            : "Glue the narrow tab to the inside of the back panel. Leave both ends open."
      }
      stageControls={
        <div className="bar">
          <button
            type="button"
            className="tool"
            translate="no"
            aria-label={t(playing ? "Pause folding" : "Play fold animation")}
            onClick={() => {
              if (!playing)
                from.current =
                  amount === 100 ? 0 : Math.acos(1 - amount / 50) / Math.PI;
              play(!playing);
            }}
          >
            {playing ? <Pause /> : <Play />}
          </button>
          <label htmlFor="foldAmount">Fold</label>
          <input
            id="foldAmount"
            style={{ flex: "1 1 90px" }}
            type="range"
            value={amount}
            aria-valuetext={percent(amount)}
            onChange={(e) => {
              play(false);
              setAmount(+e.target.value);
            }}
          />
          <span className="code" translate="no">
            {percent(amount)}
          </span>
        </div>
      }
    >
      <div className="part" id="structure">
        <div className="tools end">
          <h2>Structure</h2>
          <div className="tools">
            <div className="panes" translate="no">
              {(["mm", "in"] as const).map((u) => (
                <button
                  type="button"
                  key={u}
                  aria-pressed={unit === u}
                  onClick={() => setUnit(u)}
                >
                  {t(u)}
                </button>
              ))}
            </div>
            <a className="tool jump" href="#preview" aria-label="3D preview">
              <Box />
            </a>
            <button
              type="button"
              className="tool"
              aria-label="Reset design"
              onClick={() => {
                set({});
                setUnit("mm");
                play(false);
                setAmount(100);
                cancelLogo();
              }}
            >
              <RotateCcw />
            </button>
          </div>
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
              unit={unit}
              label={["Width", "Depth", "Height"][i]}
              n={p[f]}
              change={(v) => patch({ [f]: v })}
            />
          ))}
        </div>
        <p className="hint" translate="no">
          {unit === "mm" ? (
            t("Finished dimensions in millimetres · 20–180 mm")
          ) : (
            <>
              <bdi dir="ltr">{range("in")}</bdi> ·{" "}
              <bdi dir="ltr">{range("mm")}</bdi>
            </>
          )}
        </p>
      </div>
      <div className="part">
        <h2>Colour palette</h2>
        <div className="swatches">
          {palettes.map(([name, stock, ink, accent]) => (
            <button
              type="button"
              key={name}
              title={name}
              aria-label={name}
              aria-pressed={
                p.stock === stock && p.ink === ink && p.accent === accent
              }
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
            dir="auto"
            value={p.title}
            onChange={(e) => patch({ title: e.target.value })}
          />
        </label>
        <label>
          Product line
          <input
            className="field"
            maxLength={40}
            dir="auto"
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
          translate="no"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (e.dataTransfer.files[0]) artwork(e.dataTransfer.files[0]);
          }}
          onClick={() => input.current?.click()}
        >
          <Upload />
          {t(
            loading
              ? "Preparing…"
              : p.logo
                ? "Replace artwork"
                : "Choose or drop a logo",
          )}
        </button>
        {error && (
          <p role="alert" translate="no">
            {t(error)}
          </p>
        )}
        {p.logo ? (
          <>
            <label translate="no">
              {t("Logo width ·")} {percent(p.logoWidth)}
              <input
                type="range"
                min={12}
                max={95}
                value={p.logoWidth}
                aria-valuetext={percent(p.logoWidth)}
                onChange={(e) => patch({ logoWidth: +e.target.value })}
              />
            </label>
            <label translate="no">
              {t("Vertical position ·")} {percent(p.logoY)}
              <input
                type="range"
                min={25}
                max={75}
                value={p.logoY}
                aria-valuetext={percent(p.logoY)}
                onChange={(e) => patch({ logoY: +e.target.value })}
              />
            </label>
            <button
              type="button"
              className="btn"
              onClick={() => {
                cancelLogo();
                patch({ logo: "" });
              }}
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
        <label className="check">
          <input
            type="checkbox"
            checked={p.customBack}
            onChange={(e) => patch({ customBack: e.target.checked })}
          />
          Custom back
        </label>
        {p.customBack && (
          <>
            <label>
              Back heading
              <input
                className="field"
                maxLength={24}
                dir="auto"
                value={p.backTitle}
                onChange={(e) => patch({ backTitle: e.target.value })}
              />
            </label>
            <label>
              Back detail
              <input
                className="field"
                maxLength={48}
                dir="auto"
                value={p.backDetail}
                onChange={(e) => patch({ backDetail: e.target.value })}
              />
            </label>
          </>
        )}
      </div>
    </Studio>
  );
}
