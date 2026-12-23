"use client";

import { t } from "@/i18n";
import { previewFaces } from "../tool/box";
import { project } from "../tool/paper";
import { useDesign } from "../tool/presentation";
import { useArtworkFonts } from "../tool/use-artwork-fonts";
import { product } from "./product";

export function Example() {
  const { lang, pack } = useDesign();
  const fonts = useArtworkFonts(pack);
  const title = t(product.headline);
  const drawing = project(previewFaces(pack, 100), -32, 23, {
    lang,
    title,
    fonts: fonts ?? "",
  });
  return (
    <img
      translate="no"
      src={"data:image/svg+xml;charset=utf-8," + encodeURIComponent(drawing)}
      alt={title}
      width="1500"
      height="1500"
    />
  );
}
