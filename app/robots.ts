import type { MetadataRoute } from "next";

const site = () => (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");

/** Los buscadores pueden ver el catálogo público; las zonas privadas y las APIs quedan fuera. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/panel", "/api", "/inspector", "/compromiso", "/documento", "/login", "/registro", "/recuperar", "/restablecer"] }],
    sitemap: `${site()}/sitemap.xml`,
  };
}
