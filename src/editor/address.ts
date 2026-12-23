// A box in an address: its structure and measurements, and nothing that is printed on it.
import { bare, type Design } from "@/box/design";
import { type Say, starter } from "@/box/starter";
import { fitted, structures } from "@/box/structures";
import { isFormat, pageBox } from "@/home/page-box";

type Asked = {
  /** The box, ready to be printed on in any language. */
  make: (say: Say) => Design;
  /** The size that the address names, if a box like that cannot be built. The one that is made differs from it. */
  refused?: readonly [w: number, d: number, h: number];
};
/** The box that an address asks for. */
export function askedIn(search: string): Asked | undefined {
  const query = new URLSearchParams(search);
  const page = query.get("page");
  if (isFormat(page)) return { make: (say) => pageBox(page, say) };
  const structure = structures.find(({ id }) => id === query.get("box"));
  if (!structure) return undefined;
  const { id, sample } = structure;
  const number = (name: string, other: number): number => {
    const value = Number.parseFloat(query.get(name) ?? "");
    return Number.isFinite(value) && value > 0 ? value : other;
  };
  const wanted = { w: number("w", sample.w), d: number("d", sample.d), h: number("h", sample.h), board: number("board", bare.board) };
  const measures = fitted(id, wanted);
  const isOther = (["w", "d", "h"] as const).some((measure) => Math.abs(measures[measure] - wanted[measure]) > 0.01);
  return { make: (say) => ({ ...starter(say, id), ...measures }), ...(isOther ? { refused: [wanted.w, wanted.d, wanted.h] as const } : {}) };
}

/** A link to a box, for other people too. `look` asks for this design of the app, because only this one can read it. */
export function linkTo({ structure, w, d, h, board }: Design, origin: string): string {
  const query = new URLSearchParams({ look: "new", box: structure, w: String(w), d: String(d), h: String(h), ...(board === bare.board ? {} : { board: String(board) }) });
  return `${origin}/editor/?${query}`;
}
