import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  const privateAreas = ["account", "seller", "admin", "checkout", "cart", "panier", "favorites", "favoris", "auth"];
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", ...privateAreas.map((a) => `/*/${a}`)] }],
    sitemap: `${siteUrl()}/sitemap.xml`,
    host: siteUrl(),
  };
}
