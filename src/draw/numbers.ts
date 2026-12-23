// Numbers the way the reader writes and types them. The figures are always the
// ones that stand on the drawing, whatever the language.
import { locale, rtl, t } from "@/i18n";

const written = (value: number, digits: number, useGrouping: boolean): string =>
  // Nothing is written as minus nothing.
  new Intl.NumberFormat(locale(), { numberingSystem: "latn", maximumFractionDigits: digits, useGrouping }).format(Number(value.toFixed(digits)) || 0);
/** A count or a share: 1,200 or 1.200. */
export const count = (value: number, digits = 0): string => written(value, digits, true);
/** A length, which nobody writes with a separator in it: 1000 mm. */
export const length = (value: number, digits = 1): string => written(value, digits, false);

/** A day or a time of day, with the same figures as everything else. */
export const moment = (at: number, options: Intl.DateTimeFormatOptions): string => new Intl.DateTimeFormat(locale(), { ...options, numberingSystem: "latn" }).format(at);

export type Unit = "mm" | "in";
export const perUnit = { mm: 1, in: 25.4 } as const;
/** What lengths go by when they are not typed: whole millimetres, or sixteenths of an inch. */
const gridOf = { mm: 1, in: 25.4 / 16 } as const;
const settled = (value: number): number => Math.round(value * 1e4) / 1e4;
/**
 * So many steps up or down with an arrow key. In inches it goes from one mark of
 * the ruler to the next, so that sixteen steps are exactly one inch.
 */
export function stepped(value: number, by: number, unit: Unit | undefined, step = 1): number {
  if (unit !== "in") return settled(value + by * step);
  const at = value / (step * gridOf.in);
  // A length that was rounded lies a hair beside its mark, and still counts as on it.
  return settled(((by > 0 ? Math.floor(at + 0.1) : Math.ceil(at - 0.1)) + by) * step * gridOf.in);
}
/** Where a pull by hand ends: on a whole millimetre, or on a sixteenth of an inch. */
export const pulled = (value: number, unit: Unit): number => settled(Math.round(value / gridOf[unit]) * gridOf[unit]);
/** A length in the unit that people chose, without the name of the unit. */
export const inUnit = (value: number, unit: Unit, digits = unit === "in" ? 3 : 1): string => length(value / perUnit[unit], digits);
const withUnit = (size: string, unit: Unit): string => (unit === "in" ? t("{size} in", { size }) : t("{size} mm", { size }));
/** What stands behind a length: mm, or what the language of the reader has for it. */
export const unitName = (unit: Unit): string => withUnit("", unit).trim();
/** Figures and their unit, in the right order also among words that run from right to left. */
export const inOnePiece = (text: string): string => (rtl() ? `\u2068${text}\u2069` : text);
/** Width, height and depth. They stay on one line. */
export const sizeText = (values: readonly number[], unit: Unit = "mm"): string => inOnePiece(withUnit(values.map((value) => inUnit(value, unit, unit === "in" ? 2 : 1)).join(" × "), unit).replaceAll(" ", "\u00a0"));

/** Figures of other scripts and wide ones, and signs that only look different. */
const plain = (typed: string): string =>
  typed
    // One half as a single character would grow together with the figure before it.
    .replace(/[\u00bc-\u00be\u2150-\u215e]/g, " $&")
    .normalize("NFKC")
    .replace(/[\u0660-\u0669\u06f0-\u06f9\u0966-\u096f\u09e6-\u09ef]/g, (figure) => String((figure.charCodeAt(0) & 15) - (figure > "\u0900" ? 6 : 0)))
    .replace(/[\u200e\u200f\u061c\u066c]/g, "")
    .replaceAll("\u066b", ".")
    .replaceAll("\u060c", ",")
    .replaceAll("\u2044", "/")
    .replaceAll("\u2212", "-")
    .trim();

/** 1,000 or 2.500.000 or 2,50,000: one sign, and groups of the right length behind it. */
const isGrouped = (text: string): boolean => /^[+-]?[1-9]\d{0,2}(?:(?:,\d{2,3})*,\d{3}|(?:\.\d{2,3})*\.\d{3})$/.test(text);
/**
 * What a number can mean, the likeliest first. "1,000" is a thousand for some
 * and one for others, and only the place where it is typed can tell.
 */
function meanings(typed: string, fine: boolean): number[] {
  const parts = /^(?:(\d+)\s+)?(\d+)\/(\d+)$/.exec(typed);
  if (parts) return [Number(parts[1] ?? 0) + Number(parts[2]) / Number(parts[3])];
  // A gap parts thousands only in front of three figures. "2 1" is on its way to "2 1/2".
  const text = typed.replace(/(\d)[\s'\u2019]+(?=\d{3}(?!\d))/g, "$1");
  if (!/^[+-]?(\d[\d.,]*|[.,]\d+)$/.test(text)) return [];
  const last = Math.max(text.lastIndexOf("."), text.lastIndexOf(","));
  const whole = Number(text.replace(/[.,]/g, ""));
  if (last < 0) return [whole];
  const before = text.slice(0, last);
  const parted = Number(`${before.replace(/[.,]/g, "")}.${text.slice(last + 1)}`);
  if (!/[.,]/.test(before)) return isGrouped(text) ? (fine ? [parted, whole] : [whole, parted]) : [parted];
  return isGrouped(text) ? [whole] : isGrouped(before) && !before.includes(text[last]) ? [parted] : [];
}
const fitting = (values: readonly number[], [low, high]: readonly [number, number]): number | undefined => values.find((value) => value >= low - 1e-6 && value <= high + 1e-6) ?? values[0];

const names: readonly (readonly [string, number])[] = [["mm", 1], ["cm", 10], ...["in", "inch", "inches", '"', "''", "\u201d", "\u2032\u2032"].map((name) => [name, perUnit.in] as const)];
/** Reads what was typed into a field for lengths, and gives millimetres. "5 cm" and "2 1/2 in" are understood whatever the field shows. */
export function readLength(typed: string, unit: Unit, range: readonly [number, number]): number | undefined {
  const text = plain(typed).toLowerCase();
  const own = (["mm", "in"] as const).map((one) => [plain(unitName(one)).toLowerCase(), perUnit[one]] as const);
  const [name, long] = [...own, ...names].find(([one]) => one && text.endsWith(one)) ?? ["", perUnit[unit]];
  return fitting(meanings(text.slice(0, text.length - name.length).trim(), long > 1).map((value) => value * long), range);
}
/** Reads a number that is no length. What stands behind the field may be typed along. */
export function readNumber(typed: string, range: readonly [number, number], suffix = ""): number | undefined {
  const text = plain(typed);
  return fitting(meanings(suffix && text.endsWith(plain(suffix)) ? text.slice(0, -plain(suffix).length).trim() : text, false), range);
}
