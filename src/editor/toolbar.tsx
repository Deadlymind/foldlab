"use client";
import { ChevronDown, Download, FileDown, FilePlus2, FileUp, FolderOpen, Link, Redo2, Undo2 } from "lucide-react";
import { titleOf } from "@/box/title";
import { sizeText } from "@/draw/numbers";
import { t } from "@/i18n";
import { SendMenu } from "@/kit";
import { useLocale } from "@/use-locale";
import { useBench } from "./bench";
import { restructured } from "./changes";
import { Flap } from "./flap";
import { KindChoice, KindMark } from "./kinds";
import type { Box } from "./use-box";
import type { Exporter } from "./use-export";

export type FileActions = { fresh: () => void; open: () => void; keep: () => void; link: () => void; earlier: (index: number) => void };

function FileFlap({ box, actions }: { box: Box; actions: FileActions }) {
  const language = useLocale();
  const { unit } = useBench();
  const time = (at: number, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(language, options).format(at);
  return (
    <Flap
      label={t("File")}
      className="bar-button"
      kind="file-flap"
      face={
        <>
          <FolderOpen size={20} aria-hidden="true" />
          <span className="bar-word">{t("File")}</span>
        </>
      }
    >
      {(close) => {
        const rows = [
          { name: t("New box"), says: t("Starts from the sample"), icon: FilePlus2, run: actions.fresh },
          { name: t("Open a file"), says: t("A FoldLab file, or a picture for the box"), icon: FileUp, run: actions.open },
          { name: t("Save as a FoldLab file"), says: t("The whole box, to go on with elsewhere"), icon: FileDown, run: actions.keep },
          { name: t("Copy a link to this box"), says: t("Structure and measurements, without the print"), icon: Link, run: actions.link },
        ];
        return (
          <>
            <ul className="file-rows">
              {rows.map(({ name, says, icon: Icon, run }) => (
                <li key={name}>
                  <button
                    type="button"
                    onClick={() => {
                      close();
                      run();
                    }}
                  >
                    <Icon size={20} aria-hidden="true" />
                    <span>
                      <strong>{name}</strong>
                      <small>{says}</small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="file-state" data-bad={box.refused || undefined}>
              {box.refused ? t("This browser does not store your work. Save a FoldLab file to keep it.") : box.pending ? t("Saving in this browser") : box.savedAt ? t("Saved in this browser at {time}", { time: time(box.savedAt, { timeStyle: "short" }) }) : t("Whatever you change is saved in this browser.")}
            </p>
            {box.earlier.length > 0 && (
              <>
                <h3>{t("Earlier boxes")}</h3>
                <ul className="file-rows">
                  {box.earlier.map(({ at, design }, index) => (
                    <li key={at}>
                      <button
                        type="button"
                        data-user-content
                        onClick={() => {
                          close();
                          actions.earlier(index);
                        }}
                      >
                        <KindMark id={design.structure} />
                        <span>
                          <strong>{titleOf(design)}</strong>
                          <small>
                            {sizeText([design.w, design.d, design.h], unit)}, {time(at, { dateStyle: "medium" })}
                          </small>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        );
      }}
    </Flap>
  );
}

export function Toolbar({ box, actions, exporter, onExport }: { box: Box; actions: FileActions; exporter: Exporter; onExport: () => void }) {
  useLocale();
  const { design, structure, change } = useBench();
  const name = t(structure.name);
  const { busy, progress } = exporter;
  return (
    <div className="bench-bar">
      <Flap
        label={t("Structure: {name}", { name })}
        className="bar-button bar-kind"
        kind="kind-flap"
        face={
          <>
            <KindMark id={structure.id} />
            <span className="bar-word">{name}</span>
            <ChevronDown size={18} aria-hidden="true" className="bar-more" />
          </>
        }
      >
        {(close) => (
          <KindChoice
            now={structure.id}
            onChoose={(id) => {
              close();
              change((now) => restructured(now, id, t));
            }}
          />
        )}
      </Flap>
      <FileFlap box={box} actions={actions} />
      <span className="bar-pair">
        <button type="button" className="icon-button" aria-label={t("Undo")} title={box.canUndo ? t("Undo") : t("Nothing to undo")} disabled={!box.canUndo} onClick={box.undo}>
          <Undo2 size={20} aria-hidden="true" />
        </button>
        <button type="button" className="icon-button" aria-label={t("Redo")} title={box.canRedo ? t("Redo") : t("Nothing to redo")} disabled={!box.canRedo} onClick={box.redo}>
          <Redo2 size={20} aria-hidden="true" />
        </button>
      </span>
      <span className="bar-end">
        <SendMenu className="bar-button bar-send" like={{ name: `${titleOf(design)}.pdf`, type: "application/pdf" }} make={async () => [await exporter.make("pdf")]} />
        <span className="export-pair">
          <button type="button" className="button red" aria-label={t("Download PDF")} aria-busy={busy === "pdf"} disabled={busy !== undefined} onClick={() => void exporter.run("pdf")}>
            <Download size={18} aria-hidden="true" />
            <span className="wide-word">{t("Download PDF")}</span>
            <span className="narrow-word">PDF</span>
            {busy && <span className="button-progress" style={{ inlineSize: `${Math.round((progress ?? 0.08) * 100)}%` }} />}
          </button>
          <button type="button" className="button red export-more" aria-label={t("Other files and options")} title={t("Other files and options")} aria-haspopup="dialog" onClick={onExport}>
            <ChevronDown size={20} aria-hidden="true" />
          </button>
        </span>
      </span>
    </div>
  );
}
