// A box in an address: its structure and measurements, and nothing that is printed on it.
import { bare, type Design } from "@/box/design";
import { type Say, starter } from "@/box/starter";
import { fitted, structures } from "@/box/structures";
import { isFormat, pageBox } from "@/home/page-box";

/** The box that an address asks for, ready to be printed on in any language. */
export function askedIn(search: string): ((say: Say) => Design) | undefined {
  const query = new URLSearchParams(search);
  const page = query.get("page");
  if (isFormat(page)) return (say) => pageBox(page, say);
  const id = structures.find((structure) => structure.id === query.get("box"))?.id;
  if (!id) return undefined;
  return (say) => {
    const sample = starter(say, id);
    const number = (name: string, other: number): number => {
      const value = Number.parseFloat(query.get(name) ?? "");
      return Number.isFinite(value) && value > 0 ? value : other;
    };
    return { ...sample, ...fitted(id, { w: number("w", sample.w), d: number("d", sample.d), h: number("h", sample.h), board: number("board", bare.board) }) };
  };
}

export function linkTo({ structure, w, d, h, board }: Design, origin: string): string {
  const query = new URLSearchParams({ box: structure, w: String(w), d: String(d), h: String(h), ...(board === bare.board ? {} : { board: String(board) }) });
  return `${origin}/editor/?${query}`;
}
