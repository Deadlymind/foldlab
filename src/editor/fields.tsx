"use client";
import { type CSSProperties, type ReactNode, useEffect, useId, useState } from "react";
import type { Colour, Design, Role } from "@/box/design";
import { colourOf } from "@/box/design";
import { MeasureField } from "@/draw/measure-field";
import { inUnit, length, pulled, stepped, type Unit, unitName } from "@/draw/numbers";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";

/** One of a few, side by side. */
export function Choice<Value extends string | number>({ label, value, options, onChange, hidden = false }: { label: string; value: Value | undefined; options: readonly { value: Value; name: string; face?: ReactNode }[]; onChange: (value: Value) => void; /** Leaves the label to screen readers. */ hidden?: boolean }) {
  useLocale();
  const name = useId();
  return (
    <fieldset className="field choice">
      <legend className={hidden ? "unseen" : undefined}>{label}</legend>
      <div className="choice-row">
        {options.map((option) => (
          <label key={option.value} title={option.face ? option.name : undefined}>
            <input type="radio" name={name} checked={option.value === value} onChange={() => onChange(option.value)} />
            {option.face ? (
              <>
                {option.face}
                <span className="unseen">{option.name}</span>
              </>
            ) : (
              <span>{option.name}</span>
            )}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Check({ label, checked, onChange, children }: { label: string; checked: boolean; onChange: (checked: boolean) => void; children?: ReactNode }) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.currentTarget.checked)} />
      <span>
        {label}
        {children && <small>{children}</small>}
      </span>
    </label>
  );
}

const strides: Record<string, number | undefined> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 };
/** A crease to pull along, with the number beside it. */
export function Slider({ label, value, range, slide = range, step = 1, unit, suffix, curved = false, onChange }: { label: string; value: number; range: readonly [number, number]; /** The part of the range that the crease covers, if the field allows more. */ slide?: readonly [number, number]; step?: number; unit?: Unit; suffix?: string; /** Finer at the low end. */ curved?: boolean; onChange: (value: number) => void }) {
  useLocale();
  const id = useId();
  const [low, high] = slide;
  const shape = curved ? 2 : 1;
  const at = Math.min(1, Math.max(0, (value - low) / Math.max(1e-9, high - low))) ** (1 / shape);
  return (
    <div className="field slider">
      <label htmlFor={id}>{label}</label>
      <MeasureField label={label} value={value} range={range} unit={unit} step={step} suffix={suffix} onChange={onChange} />
      <input
        id={id}
        type="range"
        className="crease-range"
        min={0}
        max={1000}
        value={Math.round(at * 1000)}
        aria-valuetext={`${unit ? inUnit(value, unit) : length(value)} ${suffix ?? (unit ? unitName(unit) : "")}`.trim()}
        style={{ "--done": `${at * 100}%` } as CSSProperties}
        onChange={(event) => {
          const next = low + (high - low) * (event.currentTarget.valueAsNumber / 1000) ** shape;
          onChange(Math.min(high, Math.max(low, unit === "in" ? pulled(next, unit) : Math.round(next / step) * step)));
        }}
        onKeyDown={(event) => {
          const by = strides[event.key];
          if (!by) return;
          event.preventDefault();
          onChange(Math.min(range[1], Math.max(range[0], stepped(value, by * (event.shiftKey ? 10 : 1), unit, step))));
        }}
      />
    </div>
  );
}

/** A colour as a patch of ink, with its number to type. */
export function ColourInput({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  useLocale();
  const [draft, setDraft] = useState<string>();
  const read = (text: string): string | undefined => {
    const digits = text.trim().replace(/^#/, "").toLowerCase();
    if (/^[0-9a-f]{6}$/.test(digits)) return `#${digits}`;
    if (/^[0-9a-f]{3}$/.test(digits)) return `#${[...digits].map((digit) => digit + digit).join("")}`;
    return undefined;
  };
  const wrong = draft !== undefined && !read(draft);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a colour that comes from somewhere else ends the typing
  useEffect(() => setDraft(undefined), [value]);
  return (
    <div className="field colour-input">
      <span>{label}</span>
      <span className="colour-pair" data-wrong={wrong || undefined}>
        <input type="color" aria-label={label} value={value} onChange={(event) => onChange(event.currentTarget.value)} />
        <input
          type="text"
          translate="no"
          spellCheck={false}
          autoComplete="off"
          maxLength={7}
          aria-label={t("{name} as a number, such as #cfa173", { name: label })}
          aria-invalid={wrong || undefined}
          value={draft ?? value}
          onChange={(event) => {
            const next = event.currentTarget.value;
            setDraft(next);
            const colour = read(next);
            if (colour && next.trim().replace(/^#/, "").length === 6) onChange(colour);
          }}
          onBlur={() => {
            const colour = draft === undefined ? undefined : read(draft);
            if (colour) onChange(colour);
            setDraft(undefined);
          }}
        />
      </span>
    </div>
  );
}

export const roleNames: Record<Role, string> = { stock: "Board", ink: "Ink", accent: "Second colour" };
/** One of the three colours of the design, or one of its own. */
export function ColourField({ label, design, value, onChange }: { label: string; design: Design; value: Colour; onChange: (value: Colour) => void }) {
  useLocale();
  const name = useId();
  const own = !(value in roleNames);
  const now = colourOf(design, value);
  return (
    <fieldset className="field swatches">
      <legend>{label}</legend>
      <div>
        {(["stock", "ink", "accent"] as const).map((role) => (
          <label key={role} title={t(roleNames[role])} style={{ "--swatch": design[role] } as CSSProperties}>
            <input type="radio" name={name} checked={value === role} onChange={() => onChange(role)} />
            <span className="unseen">{t(roleNames[role])}</span>
          </label>
        ))}
        <label className="own-colour" data-own={own || undefined} title={t("Another colour")} style={{ "--swatch": own ? now : "transparent" } as CSSProperties}>
          <input type="color" aria-label={t("Another colour")} value={now} onChange={(event) => onChange(event.currentTarget.value as Colour)} />
        </label>
      </div>
    </fieldset>
  );
}
