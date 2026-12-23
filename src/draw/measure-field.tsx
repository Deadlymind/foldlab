"use client";
import { type CSSProperties, type KeyboardEvent, useId, useState } from "react";
import { clamp } from "@/box/shapes";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { count, inUnit, length, readLength, readNumber, stepped, type Unit, unitName } from "./numbers";

type Props = {
  /** What is measured, already in the language of the reader. */
  label: string;
  /** Lengths are always in millimetres, whatever the field shows. */
  value: number;
  range: readonly [number, number];
  /** Makes it a field for lengths. */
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
export function MeasureField({ label, value, range, unit, step = 1, onChange, suffix = unit ? unitName(unit) : "", className = "" }: Props) {
  useLocale();
  const [draft, setDraft] = useState<string>();
  const hint = useId();
  const [low, high] = range;
  const digits = unit === "in" ? 3 : step < 0.1 ? 2 : step >= 10 ? 0 : 1;
  const show = (one: number) => (unit ? inUnit(one, unit, digits) : length(one, digits));
  const read = (text: string) => (unit ? readLength(text, unit, range) : readNumber(text, range, suffix));
  const fits = (one: number | undefined): one is number => one !== undefined && one >= low - 1e-6 && one <= high + 1e-6;
  const typed = draft === undefined ? undefined : read(draft);
  const wrong = draft !== undefined && !fits(typed);
  const finish = () => {
    if (typed !== undefined && Number.isFinite(typed)) onChange(clamp(typed, low, high));
    setDraft(undefined);
  };
  const key = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") finish();
    else if (event.key === "Escape") setDraft(undefined);
    else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      const by = (event.key === "ArrowUp" ? 1 : -1) * (event.shiftKey ? 10 : 1);
      onChange(clamp(stepped(fits(typed) ? typed : value, by, unit, step), low, high));
      setDraft(undefined);
    } else return;
    event.preventDefault();
    event.stopPropagation();
  };
  const shown = draft ?? show(value);
  const between = t("{low} to {high} {unit}", unit ? { low: show(low), high: show(high), unit: unitName(unit) } : { low: count(low, digits), high: count(high, digits), unit: suffix }).trim();
  return (
    <span className={`measure-field ${className}`} data-wrong={wrong || undefined} style={{ "--chars": Math.min(shown.length, 14) } as CSSProperties}>
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        spellCheck={false}
        aria-label={label}
        aria-invalid={wrong || undefined}
        aria-describedby={wrong ? hint : undefined}
        value={shown}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => {
          const next = event.currentTarget.value;
          setDraft(next);
          const size = read(next);
          if (fits(size)) onChange(size);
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
