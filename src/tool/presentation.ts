import { useMemo } from "react";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { base, displayLength, type Pack, type Unit } from "./box";

// Only edits live in React state. Even an empty or sample-looking string is
// user content once the field has been edited.
export function useDesign(edits: Partial<Pack> = {}) {
  const lang = useLocale();
  const pack: Pack = {
    ...base,
    title: t(base.title),
    detail: t(base.detail),
    ...edits,
  };
  return { lang, pack };
}

export function useMeasurements(lang: string) {
  return useMemo(() => {
    const number = new Intl.NumberFormat(lang, {
      maximumFractionDigits: 6,
      useGrouping: false,
    });
    const ratio = new Intl.NumberFormat(lang, { style: "percent" });
    // These languages inflect the inch unit after fractional dimensions.
    const inches = ["it", "pl", "ru", "uk"].includes(lang)
      ? new Intl.NumberFormat(lang, {
          style: "unit",
          unit: "inch",
          unitDisplay: "long",
        })
      : null;
    function format(values: number[], unit: Unit, separator: string) {
      return values
        .map((value, i) => {
          const n = displayLength(value, unit);
          if (i < values.length - 1) return number.format(n);
          if (unit === "in" && inches) return inches.format(n);
          return number.format(n) + " " + t(unit);
        })
        .join(separator);
    }
    return {
      percent: (n: number) => ratio.format(n / 100),
      dimensions: (values: number[], unit: Unit) =>
        format(values, unit, " × "),
      range: (unit: Unit) => format([20, 180], unit, "–"),
    };
  }, [lang]);
}
