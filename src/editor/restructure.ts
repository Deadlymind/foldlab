// Another structure for the box on the table, and a word about it if its size had to give way.
import type { StructureId } from "@/box/structures";
import { sizeText } from "@/draw/numbers";
import { t } from "@/i18n";
import { toast } from "@/kit";
import type { Bench } from "./bench";
import { hadToGiveWay, restructured } from "./changes";

export function restructure({ design, change, unit }: Pick<Bench, "design" | "change" | "unit">, id: StructureId): void {
  const next = restructured(design, id, t);
  change(next);
  if (!hadToGiveWay(design, next)) return;
  const written = ({ w, d, h }: Pick<typeof next, "w" | "d" | "h">) => sizeText([w, d, h], unit);
  toast(t("The box measures {size} now.", { size: written(next) }), { id: "size", duration: 15_000, description: t("This structure cannot be built in {size}.", { size: written(design) }) });
}
