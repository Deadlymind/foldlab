"use client";
import type { Blank } from "@/box/blank";
import { type StructureId, structures } from "@/box/structures";
import { pathsOf, viewBoxOf } from "@/draw/pattern";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";

const samples = new Map<StructureId, Blank>();
const sampleOf = (id: StructureId): Blank => {
  let blank = samples.get(id);
  if (!blank) {
    const { build, sample } = structures.find((one) => one.id === id) ?? structures[0];
    blank = build({ ...sample, board: 0.5 });
    samples.set(id, blank);
  }
  return blank;
};

/** The outline of a structure, small. `scale` in pixels for one millimetre keeps several of them comparable. */
export function KindMark({ id, scale }: { id: StructureId; scale?: number }) {
  const blank = sampleOf(id);
  const { board, crease, cut } = pathsOf(blank);
  const { w, h } = blank.bounds;
  return (
    <svg className="kind-mark" viewBox={viewBoxOf(blank)} style={scale ? { width: w * scale, height: h * scale } : undefined} aria-hidden="true">
      <path className="kind-board" d={board} fillRule="evenodd" />
      <path className="kind-crease" d={crease} />
      <path className="kind-cut" d={cut} />
    </svg>
  );
}

/** All structures at one scale, to choose from. */
export function KindChoice({ now, onChoose }: { now: StructureId; onChoose: (id: StructureId) => void }) {
  useLocale();
  return (
    <ul className="kind-choice">
      {structures.map(({ id, name, does }) => (
        <li key={id}>
          <button type="button" aria-pressed={id === now} onClick={() => onChoose(id)}>
            <span className="kind-box">
              <KindMark id={id} scale={0.235} />
            </span>
            <strong>{t(name)}</strong>
            <span>{t(does)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
