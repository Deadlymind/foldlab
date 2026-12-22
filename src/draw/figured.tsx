import type { ReactNode } from "react";

/** A whole sentence with one of its figures set large. The words around it stay one text, so every language can put the figure where it belongs. */
export function Figured({ sentence, figure }: { sentence: string; figure: string | number }): ReactNode {
  const at = sentence.indexOf(String(figure));
  if (at < 0) return sentence;
  return (
    <>
      {sentence.slice(0, at)}
      <strong>{figure}</strong>
      {sentence.slice(at + String(figure).length)}
    </>
  );
}
