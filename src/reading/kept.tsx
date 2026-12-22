"use client";
import { useEffect, useState } from "react";
import { readDesign } from "@/box/design";
import { titleOf } from "@/box/title";
import { draftName, settingsName, shelfName } from "@/editor/draft-name";
import { readShelf } from "@/editor/shelf";
import { plural, t } from "@/i18n";
import { readableSize, readKey, removeKey, toast } from "@/kit";
import { asideOf } from "@/kit/keep";
import { useLocale } from "@/use-locale";

type Stored = { name: string; bytes: number; at: number };
type Kept = { last?: Stored; /** The version of another tab, when both were changed. */ other?: Stored; earlier: { count: number; bytes: number }; habits: boolean };
const bytesOf = (value: unknown): number => new Blob([JSON.stringify(value) ?? ""]).size;

async function storedAs(key: string): Promise<Stored | undefined> {
  const saved = await readKey<{ at: number; value: unknown }>(key);
  const design = saved && readDesign(saved.value);
  return design && { name: titleOf(design), bytes: bytesOf(design), at: saved.at };
}

async function look(): Promise<Kept> {
  const [last, other, shelf, habits] = await Promise.all([storedAs(draftName), storedAs(asideOf(draftName)), readShelf(), readKey<unknown>(settingsName)]);
  return { last, other, earlier: { count: shelf.length, bytes: shelf.length ? bytesOf(shelf) : 0 }, habits: habits !== undefined && habits !== null };
}

/** Shows what is stored on this device, and clears it. */
export function KeptHere() {
  const language = useLocale();
  const [kept, setKept] = useState<Kept>();
  const [refused, setRefused] = useState(false);
  useEffect(() => {
    look()
      .then(setKept)
      .catch(() => setRefused(true));
  }, []);
  const empty = kept !== undefined && !kept.last && !kept.other && !kept.earlier.count && !kept.habits;
  const named = ({ name, at }: Stored) => (
    <dd data-user-content>
      {name}, {new Intl.DateTimeFormat(language, { dateStyle: "medium", timeStyle: "short" }).format(at)}
    </dd>
  );
  const clear = async () => {
    try {
      await Promise.all([draftName, shelfName, settingsName].map(removeKey));
      setKept(await look());
      toast.success(t("The saved work is gone."));
    } catch {
      toast.error(t("This browser would not let go of the saved work."), { description: t("Clear the data of this site in the settings of your browser.") });
    }
  };
  return (
    <aside className="kept on-paper" id="clear" aria-labelledby="kept-title">
      <h2 id="kept-title">Saved in this browser</h2>
      {refused ? (
        <p>{t("This browser does not store anything for this site.")}</p>
      ) : (
        <dl aria-busy={kept === undefined}>
          <div>
            <dt>Your last box</dt>
            <dd>{kept ? (kept.last ? readableSize(kept.last.bytes) : t("None")) : ""}</dd>
            {kept?.last && named(kept.last)}
          </div>
          {kept?.other && (
            <div>
              <dt>{t("The box from another tab")}</dt>
              <dd>{readableSize(kept.other.bytes)}</dd>
              {named(kept.other)}
            </div>
          )}
          <div>
            <dt>Earlier boxes</dt>
            <dd>{kept ? (kept.earlier.count ? readableSize(kept.earlier.bytes) : t("None")) : ""}</dd>
            {kept && kept.earlier.count > 0 && <dd>{plural(kept.earlier.count, "{count} box", "{count} boxes")}</dd>}
          </div>
          <div>
            <dt>Your unit, paper and view</dt>
            <dd>{kept ? (kept.habits ? t("A few letters") : t("None")) : ""}</dd>
          </div>
          <div>
            <dt>Your language and theme</dt>
            <dd>{t("A few letters")}</dd>
          </div>
        </dl>
      )}
      <button type="button" className="button ink" disabled={!kept || empty} onClick={clear}>
        Clear saved work
      </button>
      {empty && <p>{t("Nothing is saved, so there is nothing to clear.")}</p>}
    </aside>
  );
}
