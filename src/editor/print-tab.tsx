"use client";
import { ArrowDown, ArrowUp, ChevronLeft, Copy, Image, Shapes, Trash2, Type, TriangleAlert } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import type { Finding } from "@/box/checks";
import { type Item, longestText, type MotifItem, type PictureItem, type TextItem } from "@/box/design";
import { type MotifId, motifs } from "@/box/motifs";
import { type Surface, unitOf } from "@/box/print";
import { type Weight, widthsOf } from "@/box/type";
import { sizeText } from "@/draw/numbers";
import { plural, t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { useBench } from "./bench";
import { across, areaOf, clear, copyTo, duplicate, fill, mostItems, patch, remove, reorder } from "./changes";
import { Check, Choice, ColourField, Slider } from "./fields";
import { PanelList } from "./panel-list";
import { nameOfItem } from "./pattern-pane";
import { effective } from "./use-grips";

const point = 72 / 25.4;

function Back({ to, onClick }: { to: string; onClick: () => void }) {
  return (
    <button type="button" className="back" onClick={onClick}>
      <ChevronLeft size={18} aria-hidden="true" />
      {to}
    </button>
  );
}

const iconOf = (item: Item): ReactNode =>
  item.kind === "text" ? (
    <Type size={18} aria-hidden="true" />
  ) : item.kind === "picture" ? (
    <img src={item.src} alt="" />
  ) : (
    <svg viewBox="-50 -50 100 100" aria-hidden="true">
      <path d={motifs[item.motif].d} fillRule="evenodd" fill="currentColor" />
    </svg>
  );

/** What a check found, in a sentence. */
export const saysOf = ({ kind, value }: Finding): string => (kind === "small" ? t("{size} pt is hard to read.", { size: value }) : kind === "coarse" ? t("Prints at {dots} dots per inch and will look soft.", { dots: value }) : t("Hardly stands out from its panel."));

function AddRow({ surface }: { surface?: Surface }) {
  const { design, addText, addMark, pickPicture } = useBench();
  const full = surface !== undefined && areaOf(design, surface.id).items.length >= mostItems;
  const buttons = [
    { name: t("Text"), label: t("Add text"), icon: Type, run: addText },
    { name: t("Picture"), label: t("Add a picture"), icon: Image, run: pickPicture },
    { name: t("Mark"), label: t("Add a mark"), icon: Shapes, run: addMark },
  ];
  return (
    <>
      <div className="add-row">
        {buttons.map(({ name, label, icon: Icon, run }) => (
          <button key={label} type="button" aria-label={label} disabled={full} onClick={run}>
            <Icon size={20} aria-hidden="true" />
            {name}
          </button>
        ))}
      </div>
      {full && <p className="note">{t("This panel is full. Delete something to add more.")}</p>}
    </>
  );
}

function PanelSettings({ surface }: { surface: Surface }) {
  const { design, change, select, surfaces, unit, findings } = useBench();
  const area = areaOf(design, surface.id);
  const other = across(surfaces, surface.id);
  return (
    <>
      <Back to={t("All panels")} onClick={() => select(undefined)} />
      <header className="settings-head">
        <h2>{t(surface.name)}</h2>
        <p>{sizeText([surface.w, surface.h], unit)}</p>
      </header>
      {surface.id !== "around" && <ColourField label={t("Colour of this panel")} design={design} value={area.fill ?? "stock"} onChange={(colour) => change((now) => fill(now, surface.id, colour), `fill-${surface.id}`)} />}
      <div className="field">
        <h3>{t("Printed on it")}</h3>
        {area.items.length ? (
          <ul className="item-list">
            {[...area.items].reverse().map((item) => (
              <li key={item.id}>
                <button type="button" data-user-content onClick={() => select({ area: surface.id, item: item.id })}>
                  {iconOf(item)}
                  <span>{nameOfItem(item)}</span>
                  {findings.some((one) => one.item === item.id) && <TriangleAlert size={16} aria-label={t("Check this before printing")} />}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="note">{t("Nothing yet. Add something, or drop a picture on the panel.")}</p>
        )}
        <AddRow surface={surface} />
      </div>
      {(area.items.length > 0 || area.fill) && (
        <div className="quiet-row">
          {other && (
            <button type="button" className="quiet-button" onClick={() => change((now) => copyTo(now, surface.id, other.id))}>
              <Copy size={16} aria-hidden="true" />
              {t("Copy to: {panel}", { panel: t(other.name) })}
            </button>
          )}
          <button type="button" className="quiet-button" onClick={() => change((now) => clear(now, surface.id))}>
            <Trash2 size={16} aria-hidden="true" />
            {t("Clear this panel")}
          </button>
        </div>
      )}
    </>
  );
}

const weights: { value: Weight; name: string }[] = [
  { value: 400, name: "Regular" },
  { value: 600, name: "Semibold" },
  { value: 800, name: "Extra bold" },
];
const aligns = [
  { value: "start", name: "Left" },
  { value: "middle", name: "Centred" },
  { value: "end", name: "Right" },
] as const;

/** Asks for the field of the words, once. */
export type Writing = { wanted: boolean; done: () => void };

function TextSettings({ item, surface, writing }: { item: TextItem; surface: Surface; writing: Writing }) {
  const bench = useBench();
  const { change } = bench;
  const field = useRef<HTMLTextAreaElement>(null);
  const { wanted, done } = writing;
  useEffect(() => {
    if (!wanted) return;
    field.current?.focus({ preventScroll: true });
    field.current?.select();
    done();
  }, [wanted, done]);
  const set = (next: Partial<TextItem>, label: string) => change((now) => patch<TextItem>(now, surface.id, item.id, next), `${label}-${item.id}`);
  const unitSize = unitOf(surface) * point;
  const range = [3, Math.max(4, Math.round(unitSize * 1.2))] as const;
  const lines = item.text.split("\n").length;
  return (
    <>
      <div className="field">
        <label htmlFor="words">{t("Words")}</label>
        <textarea id="words" ref={field} data-user-content rows={Math.min(6, Math.max(2, lines))} maxLength={longestText} value={item.text} onChange={(event) => set({ text: event.currentTarget.value }, "text")} />
      </div>
      <Check label={t("Fill the width of the panel")} checked={item.fill} onChange={(on) => set({ fill: on }, "fill")}>
        {t("Every line gets wider or narrower until it fits.")}
      </Check>
      <Slider label={t("Size")} suffix="pt" value={Math.round(item.size * unitSize * 10) / 10} range={range} curved onChange={(size) => set({ size: Math.round(effective({ ...item, size: size / unitSize }, surface, bench) * 10_000) / 10_000 }, "size")} />
      <Choice label={t("Weight")} value={item.weight} options={weights.map(({ value, name }) => ({ value, name: t(name) }))} onChange={(weight) => set({ weight }, "weight")} />
      {!item.fill && <Slider label={t("Letter width")} suffix="%" value={item.stretch} range={[62.5, 125]} step={12.5} onChange={(value) => set({ stretch: widthsOf.reduce((best, one) => (Math.abs(one - value) < Math.abs(best - value) ? one : best)) }, "stretch")} />}
      {lines > 1 && !item.fill && <Choice label={t("Lines")} value={item.align} options={aligns.map(({ value, name }) => ({ value, name: t(name) }))} onChange={(align) => set({ align }, "align")} />}
    </>
  );
}

function MarkSettings({ item, surface }: { item: MotifItem; surface: Surface }) {
  const { change } = useBench();
  return (
    <Choice
      label={t("Mark")}
      value={item.motif}
      options={(Object.keys(motifs) as MotifId[]).map((id) => ({
        value: id,
        name: t(motifs[id].name),
        face: (
          <svg viewBox="-54 -54 108 108" aria-hidden="true">
            <path d={motifs[id].d} fillRule="evenodd" fill="currentColor" />
          </svg>
        ),
      }))}
      onChange={(motif) => change((now) => patch<MotifItem>(now, surface.id, item.id, { motif }))}
    />
  );
}

function PictureSettings({ item, surface }: { item: PictureItem; surface: Surface }) {
  const { unit } = useBench();
  const w = item.size * unitOf(surface);
  return (
    <figure className="picture-info">
      <img src={item.src} alt="" />
      <figcaption>
        <strong data-user-content>{item.name || t("Picture")}</strong>
        <small>{sizeText([w, w / item.ratio], unit)}</small>
        <small>{t("{dots} dots per inch", { dots: Math.round(item.pixels / (w / 25.4)) })}</small>
      </figcaption>
    </figure>
  );
}

function ItemSettings({ item, surface, writing }: { item: Item; surface: Surface; writing: Writing }) {
  const { design, change, select, unit, findings } = useBench();
  const { items } = areaOf(design, surface.id);
  const place = items.findIndex(({ id }) => id === item.id);
  const set = (next: Partial<Item>, label: string) => change((now) => patch<Item>(now, surface.id, item.id, next), `${label}-${item.id}`);
  const side = unitOf(surface);
  const found = findings.filter((one) => one.item === item.id);
  const title = item.kind === "text" ? t("Text") : item.kind === "motif" ? t("Mark") : t("Picture");
  const inUnit = (value: number) => Math.round(value * 100) / 100;
  const actions = [
    { name: t("Duplicate"), icon: Copy, run: () => { const next = duplicate(design, surface.id, item.id); change(next.design); select({ area: surface.id, item: next.id }); }, off: items.length >= mostItems },
    { name: t("Bring forward"), icon: ArrowUp, run: () => change((now) => reorder(now, surface.id, item.id, 1)), off: place === items.length - 1 },
    { name: t("Send back"), icon: ArrowDown, run: () => change((now) => reorder(now, surface.id, item.id, -1)), off: place === 0 },
    { name: t("Delete"), icon: Trash2, run: () => { change((now) => remove(now, surface.id, item.id)); select({ area: surface.id }); }, off: false },
  ];
  return (
    <>
      <Back to={t(surface.name)} onClick={() => select({ area: surface.id })} />
      <header className="settings-head">
        <h2>{title}</h2>
        <div className="item-actions">
          {actions.map(({ name, icon: Icon, run, off }) => (
            <button key={name} type="button" className="icon-button" aria-label={name} title={name} disabled={off} onClick={run}>
              <Icon size={19} aria-hidden="true" />
            </button>
          ))}
        </div>
      </header>
      {found.map((one) => (
        <p key={one.kind} className="warning">
          <TriangleAlert size={18} aria-hidden="true" />
          {saysOf(one)}
        </p>
      ))}
      {item.kind === "text" && <TextSettings item={item} surface={surface} writing={writing} />}
      {item.kind === "motif" && <MarkSettings item={item} surface={surface} />}
      {item.kind === "picture" && <PictureSettings item={item} surface={surface} />}
      {item.kind !== "text" && <Slider label={t("Width")} unit={unit} value={inUnit(item.size * side)} range={[inUnit(side * 0.02), inUnit(side * 3)]} slide={[inUnit(side * 0.02), Math.max(surface.w * 1.2, inUnit(item.size * side))]} step={0.5} onChange={(size) => set({ size: size / side }, "size")} />}
      {item.kind !== "picture" && <ColourField label={t("Colour")} design={design} value={item.colour} onChange={(colour) => set({ colour }, "colour")} />}
      <Slider label={t("Turn")} suffix="°" value={item.turn} range={[-180, 180]} onChange={(turn) => set({ turn }, "turn")} />
      <div className="quiet-row">
        <button type="button" className="quiet-button" disabled={item.x === 0.5} onClick={() => set({ x: 0.5 }, "centre")}>
          {t("Centre across")}
        </button>
        <button type="button" className="quiet-button" disabled={item.y === 0.5} onClick={() => set({ y: 0.5 }, "centre")}>
          {t("Centre up and down")}
        </button>
      </div>
    </>
  );
}

export function PrintTab({ writing }: { writing: Writing }) {
  useLocale();
  const { selection, surface, item, select, blank, findings, surfaces } = useBench();
  if (surface && item) return <ItemSettings key={item.id} item={item} surface={surface} writing={writing} />;
  if (surface) return <PanelSettings surface={surface} />;
  const glue = blank.panels.find((panel) => panel.id === selection?.area && panel.kind === "glue");
  if (glue) {
    return (
      <>
        <Back to={t("All panels")} onClick={() => select(undefined)} />
        <header className="settings-head">
          <h2>{t(glue.name)}</h2>
        </header>
        <p>{t("Glue goes here, so it stays without print and without varnish: glue does not hold on ink.")}</p>
        <p>{t("The hatching marks it on paper, and it ends up inside the box. You can leave the hatching out when you download.")}</p>
      </>
    );
  }
  return (
    <>
      <header className="settings-head">
        <h2>{t("What goes where")}</h2>
      </header>
      <AddRow />
      {findings.length > 0 && (
        <details className="findings">
          <summary>
            <TriangleAlert size={18} aria-hidden="true" />
            {plural(findings.length, "{count} thing to check before printing", "{count} things to check before printing")}
          </summary>
          <ul>
            {findings.map((one) => (
              <li key={`${one.kind}-${one.item}`}>
                <button type="button" onClick={() => select({ area: one.area, item: one.item })}>
                  <strong>{t(surfaces.find(({ id }) => id === one.area)?.name ?? "")}</strong> {saysOf(one)}
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
      <PanelList />
    </>
  );
}
