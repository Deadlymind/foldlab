"use client";
import { useEffect, useState } from "react";
import { readDesign } from "@/box/design";
import { titleOf } from "@/box/title";
import { t } from "@/i18n";
import { readableSize, readKey, removeKey, toast } from "@/kit";
import { draftName } from "@/editor/draft-name";
import { useLocale } from "@/use-locale";

type Kept = { name: string; bytes: number; at: number };

/** Shows what is stored on this device, and clears it. */
export function KeptHere() {
  const language = useLocale();
  const [kept, setKept] = useState<Kept | null>();
  const [refused, setRefused] = useState(false);
  useEffect(() => {
    readKey<{ at: number; value: unknown }>(draftName)
      .then((saved) => {
        const design = saved && readDesign(saved.value);
        setKept(design ? { name: titleOf(design), bytes: new Blob([JSON.stringify(saved.value)]).size, at: saved.at } : null);
      })
      .catch(() => setRefused(true));
  }, []);
  const clear = async () => {
    try {
      await removeKey(draftName);
      setKept(null);
      toast.success(t("The saved box is gone."));
    } catch {
      toast.error(t("This browser would not let go of the saved box."), { description: t("Clear the data of this site in the settings of your browser.") });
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
            <dd>{kept ? readableSize(kept.bytes) : kept === null ? t("None") : ""}</dd>
            {kept && (
              <dd data-user-content>
                {kept.name}, {new Intl.DateTimeFormat(language, { dateStyle: "medium", timeStyle: "short" }).format(kept.at)}
              </dd>
            )}
          </div>
          <div>
            <dt>Your language and theme</dt>
            <dd>{t("A few letters")}</dd>
          </div>
        </dl>
      )}
      <button type="button" className="button ink" disabled={!kept} onClick={clear}>
        Clear saved work
      </button>
      {kept === null && <p>{t("Nothing is saved, so there is nothing to clear.")}</p>}
    </aside>
  );
}
