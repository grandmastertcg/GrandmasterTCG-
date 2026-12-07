import type { MetadataRoute } from "next";
import { robotsPolicy, siteOrigin } from "@/lib/indexing";

export default function robots(): MetadataRoute.Robots {
  return robotsPolicy(siteOrigin());
}
