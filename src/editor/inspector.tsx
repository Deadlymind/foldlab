"use client";
import { Layers, Palette, Ruler, SquareStack, X } from "lucide-react";
import { type KeyboardEvent, type ReactNode, useEffect, useRef } from "react";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { type Tab, useBench } from "./bench";

export const tabs = [
  { id: "print", name: "Print", icon: Layers },
  { id: "colour", name: "Colour", icon: Palette },
  { id: "board", name: "Board", icon: Ruler },
  { id: "sheet", name: "Sheet", icon: SquareStack },
] as const satisfies readonly { id: Tab; name: string; icon: unknown }[];

/** The settings: four tabs like the tuck-in tabs of a box. On a phone they lie at the lower edge and open upwards. */
export function Inspector({ tab, onTab, open, onOpen, children }: { tab: Tab; onTab: (tab: Tab) => void; /** On a phone: whether the settings are up. */ open: boolean; onOpen: (open: boolean) => void; children: ReactNode }) {
  useLocale();
  const { selection } = useBench();
  const list = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  // Every panel and every item starts at the top of its settings.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the place in the settings is what counts
  useEffect(() => {
    body.current?.scrollTo({ top: 0 });
  }, [tab, selection?.area, selection?.item]);
  const key = (event: KeyboardEvent) => {
    const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
    const by = event.key === "ArrowRight" ? (rtl ? -1 : 1) : event.key === "ArrowLeft" ? (rtl ? 1 : -1) : 0;
    if (!by) return;
    event.preventDefault();
    const next = tabs[(tabs.findIndex(({ id }) => id === tab) + by + tabs.length) % tabs.length];
    onTab(next.id);
    list.current?.querySelector<HTMLElement>(`[data-tab="${next.id}"]`)?.focus();
  };
  return (
    <aside className="inspector" data-open={open || undefined} aria-label={t("Settings")}>
      <div ref={list} role="tablist" aria-label={t("Settings")} className="tabs" onKeyDown={key}>
        {tabs.map(({ id, name, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`tab-${id}`}
            data-tab={id}
            aria-selected={id === tab}
            aria-controls="settings"
            tabIndex={id === tab ? 0 : -1}
            onClick={() => {
              onOpen(id !== tab || !open);
              onTab(id);
            }}
          >
            <Icon size={20} aria-hidden="true" />
            <span>{t(name)}</span>
          </button>
        ))}
      </div>
      <div ref={body} id="settings" role="tabpanel" aria-labelledby={`tab-${tab}`} className="settings">
        <button type="button" className="icon-button settings-close" aria-label={t("Close the settings")} title={t("Close the settings")} onClick={() => onOpen(false)}>
          <X size={20} aria-hidden="true" />
        </button>
        {children}
      </div>
    </aside>
  );
}
