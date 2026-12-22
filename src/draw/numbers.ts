// Numbers the way the reader writes them.
import { locale, t } from "@/i18n";

/** A count or a share: 1,200 or 1.200. */
export const count = (value: number, digits = 0): string => new Intl.NumberFormat(locale(), { maximumFractionDigits: digits }).format(value);
/** A length, which nobody writes with a separator in it: 1000 mm. */
export const length = (value: number, digits = 1): string => new Intl.NumberFormat(locale(), { maximumFractionDigits: digits, useGrouping: false }).format(value);
/** Width, height and depth, in the unit that people chose. */
export const sizeText = (values: readonly number[], unit: "mm" | "in" = "mm"): string => t("{size} {unit}", { size: values.map((value) => length(unit === "in" ? value / 25.4 : value, unit === "in" ? 2 : 1)).join(" × "), unit });
