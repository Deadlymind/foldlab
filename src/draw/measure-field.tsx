"use client";
import { type KeyboardEvent, useId, useState } from "react";
import { clamp } from "@/box/shapes";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";

export type Unit = "mm" | "in";
export const perUnit = { mm: 1, in: 25.4 } as const;
const digits = { mm: 1, in: 3 } as const;
export const inUnit = (value: number, unit: Unit): string => String(Number((value / perUnit[unit]).toFixed(digits[unit])));

type Props = {
  /** What is measured, already in the language of the reader. */
  label: string;
  /** Always in millimetres, whatever the field shows. */
  value: number;
  range: readonly [number, number];
  unit?: Unit;
  step?: number;
  onChange: (value: number) => void;
  /** What stands behind the number: the unit by default. */
  suffix?: string;
  className?: string;
};

/**
 * A number that is typed. Half-typed numbers are left alone: "1" on the way to
 * "120" must not turn into the smallest size. Arrow keys go up and down.
 */
export function MeasureField({ label, value, range: [low, high], unit = "mm", step = 1, onChange, suffix = unit, className = "" }: Props) {
  useLocale();
  const [draft, setDraft] = useState<string>();
  const hint = useId();
  const typed = draft === undefined ? undefined : Number.parseFloat(draft.replace(",", "."));
  const size = typed === undefined ? value : typed * perUnit[unit];
  const wrong = typed !== undefined && (!Number.isFinite(typed) || size < low - 1e-6 || size > high + 1e-6);
  const finish = () => {
    if (typed !== undefined && Number.isFinite(typed)) onChange(clamp(size, low, high));
    setDraft(undefined);
  };
  const key = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") finish();
    else if (event.key === "Escape") setDraft(undefined);
    else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      const by = step * (unit === "in" ? 25.4 / 16 : 1) * (event.shiftKey ? 10 : 1);
      onChange(clamp((Number.isFinite(size) ? size : value) + (event.key === "ArrowUp" ? by : -by), low, high));
      setDraft(undefined);
    } else return;
    event.preventDefault();
    event.stopPropagation();
  };
  const between = t("{low} to {high} {unit}", { low: inUnit(low, unit), high: inUnit(high, unit), unit: suffix || unit });
  return (
    <span className={`measure-field ${className}`} data-wrong={wrong || undefined}>
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        spellCheck={false}
        aria-label={label}
        aria-invalid={wrong || undefined}
        aria-describedby={wrong ? hint : undefined}
        value={draft ?? inUnit(value, unit)}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => {
          const next = event.currentTarget.value;
          setDraft(next);
          const number = Number.parseFloat(next.replace(",", ".")) * perUnit[unit];
          if (Number.isFinite(number) && number >= low && number <= high) onChange(number);
        }}
        onBlur={finish}
        onKeyDown={key}
      />
      {suffix && (
        <span aria-hidden="true" translate="no">
          {suffix}
        </span>
      )}
      {wrong && (
        <span id={hint} role="status" className="measure-hint" translate="no">
          {between}
        </span>
      )}
    </span>
  );
}
