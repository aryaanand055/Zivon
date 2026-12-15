import type { MetadataRoute } from "next";
import { SITE_URL } from "../components/landing/content";
export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: "*", allow: "/", disallow: ["/staff", "/member", "/api", "/display", "/change-password", "/forgot"] }], sitemap: `${SITE_URL}/sitemap.xml` };
}
