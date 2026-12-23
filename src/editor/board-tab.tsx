"use client";
import { boardOf, boards, corrugated } from "@/box/design";
import { boardOf as boardIn } from "@/box/lines";
import { closedSize, roomIn } from "@/box/room";
import { stiffest, thickest, thickestFor, thinnest } from "@/box/structures";
import { count, inOnePiece, length, sizeText } from "@/draw/numbers";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { useBench } from "./bench";
import { onBoard, thicker } from "./changes";
import { Slider } from "./fields";

/** The cut edge of a board, eight times as thick as it is. Corrugated board has a wave between two papers. */
function Edge({ board }: { board: number }) {
  const thick = Math.max(2, board * 8);
  const wide = 72;
  if (board < corrugated) {
    return (
      <svg viewBox={`0 0 ${wide} 28`} className="board-edge" aria-hidden="true">
        <rect y={14 - thick / 2} width={wide} height={thick} />
      </svg>
    );
  }
  const wave = board * 9;
  const top = 14 - thick / 2;
  const points = Array.from({ length: Math.ceil(wide / 1.5) + 1 }, (_, index) => {
    const x = index * 1.5;
    return `${x} ${(14 - Math.cos((x / wave) * 2 * Math.PI) * (thick / 2 - 1.5)).toFixed(2)}`;
  });
  return (
    <svg viewBox={`0 0 ${wide} 28`} className="board-edge" aria-hidden="true">
      <rect y={top} width={wide} height="2" />
      <rect y={top + thick - 2} width={wide} height="2" />
      <path d={`M${points.join("L")}`} />
    </svg>
  );
}

/** How much goes in, in the words that the structure needs. */
function RoomInside() {
  const { design, unit } = useBench();
  const { w, d, h, where } = roomIn(design.structure, design);
  if (Math.min(w, d, h) < 1) return <>{t("Nothing. The board takes up all the room.")}</>;
  return (
    <>
      <strong>{sizeText([w, d, h], unit)}</strong>
      {where === "middle" && <small>{t("In the middle. It gets flatter towards the sides.")}</small>}
      {where === "roof" && <small>{t("Up to where the roof begins.")}</small>}
      {design.structure === "sleeve" && <small>{t("Open at both ends.")}</small>}
    </>
  );
}

/** What people measure who have to pack the closed box, where that is more than the three measures say. */
function Closed() {
  const { design, blank, unit } = useBench();
  if (design.structure !== "tray" && design.structure !== "gable") return null;
  const { w, d, h } = closedSize(blank);
  return (
    <div>
      <dt>{design.structure === "tray" ? t("Outside, with the lid on") : t("Outside, with roof and handle")}</dt>
      <dd>
        <strong>{sizeText([w, d, h], unit)}</strong>
      </dd>
    </div>
  );
}

export function BoardTab() {
  useLocale();
  const { design, change, blank } = useBench();
  const now = boardOf(design);
  const area = boardIn(blank) / 1e6;
  // The box keeps its size, so it sets a limit to the board.
  const limit = Math.max(design.board, thickestFor(design.structure, design));
  const stiff = stiffest[design.structure];
  return (
    <>
      <header className="settings-head">
        <h2>{t("What it is made of")}</h2>
      </header>
      <ul className="boards">
        {boards.map((one) => (
          <li key={one.id}>
            <button type="button" aria-pressed={one.id === now?.id} disabled={one.board > limit} onClick={() => change((before) => onBoard(before, one))}>
              <Edge board={one.board} />
              <strong>{t(one.name)}</strong>
              <small>{one.board > limit ? t("Too thick for this size") : inOnePiece(t("{thickness} mm, {grams} g/m²", { thickness: length(one.board, 2), grams: one.weight }))}</small>
            </button>
          </li>
        ))}
      </ul>
      <Slider label={t("Thickness")} unit="mm" value={design.board} range={[thinnest, limit]} step={0.05} curved onChange={(board) => change((before) => thicker(before, board), "thickness")} />
      {limit < thickest && <p className="note">{t("A box of this size takes board of up to {thickness} mm.", { thickness: length(limit, 2) })}</p>}
      {stiff !== undefined && design.board > stiff && <p className="warning">{design.structure === "pillow" ? t("Board of more than {thickness} mm does not bend into a pillow box.", { thickness: length(stiff, 1) }) : t("Board of more than {thickness} mm does not fold flat in the roof.", { thickness: length(stiff, 1) })}</p>}
      <Slider label={t("Weight of the board")} suffix={t("g/m²")} value={design.weight} range={[40, 3000]} slide={[80, 1200]} step={10} onChange={(weight) => change((before) => ({ ...before, weight: Math.round(weight) }), "weight")} />
      <dl className="facts">
        <div>
          <dt>{t("Room inside")}</dt>
          <dd>
            <RoomInside />
          </dd>
        </div>
        <Closed />
        <div>
          <dt>{t("The empty box weighs")}</dt>
          <dd>
            <strong>{inOnePiece(t("{grams} g", { grams: count(area * design.weight, area * design.weight < 10 ? 1 : 0) }))}</strong>
          </dd>
        </div>
        <div>
          <dt>{t("Board in one box")}</dt>
          <dd>
            <strong>{inOnePiece(t("{area} cm²", { area: count(area * 1e4) }))}</strong>
          </dd>
        </div>
      </dl>
    </>
  );
}
