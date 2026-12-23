"use client";
import { useMemo, useState } from "react";
import { type Blank, flat } from "@/box/blank";
import { add, apply, type Vec } from "@/box/matrix";
import { solid } from "@/box/solid";
import { type StructureId, structureOf, structures } from "@/box/structures";
import { Pattern } from "@/draw/pattern";
import { SolidPicture, solidShapes } from "@/draw/solid-picture";
import { t } from "@/i18n";
import { moments } from "@/output/moments";
import { useLocale } from "@/use-locale";

const colours = { stock: "#cfa173", inside: "#b98a5c" };
const white = { stock: "#f7f3ec", inside: "#d8c4a8" };
const carton = structureOf("carton").build({ ...structureOf("carton").sample, board: 0.5 });

/** The size of the words beside the box, in millimetres of the drawing. */
const letters = 6.6;
/** About as wide as a word is in bold letters, rather more than less. Japanese, Chinese and Korean letters are square. */
const breadth = (word: string) => [...word].reduce((sum, letter) => sum + (letter > "\u2e80" ? 1 : 0.66), 0) * letters;

/** The closed box with its three measurements beside it. */
export function SizedBox() {
  useLocale();
  const pose = carton.pose(1);
  const drawing = solid(carton, pose, { yaw: 34, pitch: 18 });
  const { box, at } = drawing;
  const place = (id: string, corner: "tl" | "tr" | "bl" | "br", away: Vec) => {
    const index = carton.panels.findIndex((panel) => panel.id === id);
    const { x, y, w, h } = carton.panels[index].face;
    const point = apply(pose[index], flat([corner.endsWith("l") ? x : x + w, corner.startsWith("t") ? y : y + h]));
    return { on: at(point), out: at(add(point, away)), end: at(add(point, away, 1.18)) };
  };
  const down: Vec = [0, -11, 0];
  const right: Vec = [11, 0, 0];
  const lines = [
    { name: t("Width"), from: place("front", "bl", down), to: place("front", "br", down) },
    { name: t("Depth"), from: place("left", "bl", down), to: place("left", "br", down) },
    { name: t("Height"), from: place("front", "tr", right), to: place("front", "br", right) },
  ];
  const pad = 26;
  const middles = lines.map(({ from, to }) => [(from.out[0] + to.out[0]) / 2, (from.out[1] + to.out[1]) / 2]);
  // Beside the box there is room for the longest word: "Profundidade" needs more of it than "Depth".
  const start = Math.min(box.x - pad, middles[1][0] - 5 - breadth(lines[1].name));
  const end = Math.max(box.x + box.w + pad + 14, middles[2][0] + 6 + breadth(lines[2].name));
  return (
    <figure>
      <svg className="sized" viewBox={`${start} ${box.y - 6} ${end - start} ${box.h + pad + 10}`} role="img" aria-label={t("A closed box with its width, depth and height marked")}>
        {solidShapes(drawing, colours, { x: 0, y: 0 }, 1).map(({ d, colour, cuts, creases }, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: the pieces are in drawing order and have no other name
          <g key={index}>
            <path d={d} fill={colour} stroke={colour} strokeWidth=".3" fillRule="evenodd" />
            <path d={creases} className="solid-crease" />
            <path d={cuts} className="solid-cut" />
          </g>
        ))}
        {lines.map(({ name, from, to }, index) => {
          const [x, y] = middles[index];
          return (
            <g key={name}>
              <path className="size-line" vectorEffect="non-scaling-stroke" d={`M${from.on}L${from.end}M${to.on}L${to.end}M${from.out}L${to.out}`} />
              <text x={index === 2 ? x + 4 : x + (index ? -3 : 3)} y={index === 2 ? y + 2 : y + 8.5} fontSize={letters} textAnchor={index === 2 ? "start" : index ? "end" : "middle"}>
                {name}
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

/** The flat pattern with the names of its panels, and the glue area hatched. */
export function NamedPattern() {
  useLocale();
  return (
    <figure className="named">
      <Pattern blank={carton} stock="#cfa173" name="named" label={t("The flat pattern of a carton with the names of its panels")}>
        {carton.panels.map(({ id, name, kind, face: { x, y, w, h } }) => {
          if (kind !== "wall") return null;
          const middle = `${x + w / 2} ${y + h / 2}`;
          return (
            <text key={id} x={x + w / 2} y={y + h / 2} fontSize="6.4" textAnchor="middle" dominantBaseline="central" transform={h > w * 1.6 ? `rotate(-90 ${middle})` : undefined}>
              {t(name)}
            </text>
          );
        })}
      </Pattern>
    </figure>
  );
}

/** Every stage of the folding, drawn by the model that folds the box in the editor. */
export function FoldingOrder() {
  useLocale();
  const [id, setId] = useState<StructureId>("carton");
  const structure = structureOf(id);
  const blank: Blank = useMemo(() => structure.build({ ...structure.sample, board: 0.5 }), [structure]);
  const times = moments(blank.steps);
  return (
    <section className="folding on-paper" aria-labelledby="folding-title">
      <h2 id="folding-title">Fold it in this order</h2>
      <fieldset className="folding-choice">
        <legend className="unseen">Structure</legend>
        {structures.map((one) => (
          <label key={one.id}>
            <input type="radio" name="structure" value={one.id} checked={one.id === id} onChange={() => setId(one.id)} />
            {one.name}
          </label>
        ))}
      </fieldset>
      <ol>
        {blank.steps.map(({ text }, index) => {
          const share = Math.min(1, times[index] * 1.7);
          return (
            <li key={text}>
              <SolidPicture blank={blank} t={times[index]} view={{ yaw: blank.view.yaw * share, pitch: blank.view.pitch * share }} colours={white} />
              <p>{t(text)}</p>
            </li>
          );
        })}
      </ol>
      <a className="button ink" href={`/editor/?box=${id}`}>
        {t("Open this structure in the editor")}
      </a>
    </section>
  );
}
