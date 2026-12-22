import { appManifest } from "@/kit/manifest";
import { site } from "./meta";

export const dynamic = "force-static";
export default function manifest() {
  return appManifest("foldlab", { description: site.description, themeColor: "#2b1a0f", backgroundColor: "#cfa173" });
}
