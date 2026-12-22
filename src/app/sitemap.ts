import type { MetadataRoute } from "next";
import { site } from "./meta";

export const dynamic = "force-static";
export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", "/editor/", "/guide/", "/faq/", "/privacy/"].map((path) => ({ url: site.url + path }));
}
