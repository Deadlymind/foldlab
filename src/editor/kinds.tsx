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

/** The outline of a structure, as large as its place allows. */
export function KindMark({ id, start = false }: { id: StructureId; /** Stands at the left of its place, in line with the words below, instead of in the middle. */ start?: boolean }) {
  const blank = sampleOf(id);
  const { board, crease, cut } = pathsOf(blank);
  return (
    <svg className="kind-mark" viewBox={viewBoxOf(blank)} preserveAspectRatio={start ? "xMinYMax meet" : undefined} aria-hidden="true">
      <path className="kind-board" d={board} fillRule="evenodd" />
      <path className="kind-crease" d={crease} />
      <path className="kind-cut" d={cut} />
    </svg>
  );
}

/** All structures, to choose from. */
export function KindChoice({ now, onChoose }: { now: StructureId; onChoose: (id: StructureId) => void }) {
  useLocale();
  return (
    <ul className="kind-choice">
      {structures.map(({ id, name, does }) => (
        <li key={id}>
          <button type="button" aria-pressed={id === now} onClick={() => onChoose(id)}>
            <KindMark id={id} start />
            <strong>{t(name)}</strong>
            <span>{t(does)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
