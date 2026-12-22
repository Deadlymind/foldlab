"use client";
import { useEffect, useState } from "react";
import { readDesign } from "@/box/design";
import { titleOf } from "@/box/title";
import { draftName, settingsName, shelfName } from "@/editor/draft-name";
import { clearLeft, leftBehind } from "@/editor/last-words";
import { readShelf } from "@/editor/shelf";
import { plural, t } from "@/i18n";
import { readableSize, readKey, removeKey, toast } from "@/kit";
import { useLocale } from "@/use-locale";

type Kept = { last?: { name: string; bytes: number; at: number }; earlier: { count: number; bytes: number }; habits: boolean };
const bytesOf = (value: unknown): number => new Blob([JSON.stringify(value) ?? ""]).size;

async function look(): Promise<Kept> {
  const [saved, shelf, habits] = await Promise.all([readKey<{ at: number; value: unknown }>(draftName), readShelf(), readKey<unknown>(settingsName)]);
  const stored = saved && readDesign(saved.value);
  const last = leftBehind() ?? (stored && { at: saved.at, design: stored });
  return { last: last && { name: titleOf(last.design), bytes: bytesOf(last.design), at: last.at }, earlier: { count: shelf.length, bytes: shelf.length ? bytesOf(shelf) : 0 }, habits: habits !== undefined && habits !== null };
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
  const empty = kept !== undefined && !kept.last && !kept.earlier.count && !kept.habits;
  const clear = async () => {
    try {
      await Promise.all([draftName, shelfName, settingsName].map(removeKey));
      clearLeft();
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
            {kept?.last && (
              <dd data-user-content>
                {kept.last.name}, {new Intl.DateTimeFormat(language, { dateStyle: "medium", timeStyle: "short" }).format(kept.last.at)}
              </dd>
            )}
          </div>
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
