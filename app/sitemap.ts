import type { MetadataRoute } from "next";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
const site = () => (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");

/** Páginas públicas y una entrada por cada subasta activa (solo datos públicos). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = site();
  const fixed = ["", "/subastas", "/mapa", "/calendario", "/asistente", "/legal/condiciones", "/legal/privacidad", "/legal/cookies"].map((p) => ({ url: base + p }));
  const sb = await createClient();
  const { data } = await sb.from("auctions").select("id, created_at").eq("status", "active").limit(1000);
  const items = ((data as { id: string; created_at: string }[]) ?? []).map((a) => ({ url: `${base}/subasta/${a.id}`, lastModified: a.created_at }));
  return [...fixed, ...items];
}
