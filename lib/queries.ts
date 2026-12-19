import { createClient } from "@/lib/supabase/server";
import type { Auction, Category, Place, Profile } from "@/lib/types";

export const PAGE_SIZE = 12;

/** Columnas públicas de una subasta. NO incluye reserve_price (mínimo secreto del vendedor): la base de datos lo bloquea por columna. */
export const AUCTION_COLS = "id,seller_id,title,description,category,images,start_price,min_increment,starts_at,ends_at,status,current_price,bid_count,has_winner,views,reported_count,created_at,asset_id,location_city,extension_seconds,extensions_count,award_mode,award_deadline";

/** Cierra subastas vencidas y activa las programadas (idempotente; también lo hace el cron). */
export async function tick() {
  const sb = await createClient();
  await sb.rpc("tick_auctions");
}

export async function getUser() {
  const sb = await createClient();
  const { data } = await sb.auth.getUser();
  return data.user;
}

export async function getProfile(): Promise<Profile | null> {
  const sb = await createClient();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return null;
  const { data } = await sb.from("profiles").select("*").eq("id", u.user.id).single();
  return (data as Profile) ?? null;
}

export async function getCategories(): Promise<Category[]> {
  const sb = await createClient();
  const { data } = await sb.from("categories").select("*").eq("active", true).order("sort");
  return (data as Category[]) ?? [];
}

/** Cuántas subastas activas hay por categoría (datos reales; las categorías sin subastas dan 0). */
export async function getCategoryCounts(): Promise<Record<string, number>> {
  const sb = await createClient();
  const { data } = await sb.from("auctions").select("category").eq("status", "active").gt("ends_at", new Date().toISOString()).limit(1000);
  const out: Record<string, number> = {};
  for (const r of (data as { category: string }[]) ?? []) out[r.category] = (out[r.category] ?? 0) + 1;
  return out;
}

export async function getPlaces(): Promise<Place[]> {
  const sb = await createClient();
  const { data } = await sb.from("co_places").select("*").order("department").order("city");
  return (data as Place[]) ?? [];
}

export type Filters = {
  q?: string; category?: string; min?: number; max?: number;
  ends?: "1h" | "24h" | "7d"; sort?: "ending" | "new" | "price_asc" | "price_desc" | "popular";
  page?: number;
};

const sanitize = (q: string) => q.replace(/[%,()*\\]/g, " ").trim().slice(0, 60);

/** Ids de activos aprobados cuya marca, modelo o título coincide con alguna palabra (la marca vive en la ficha del activo, no en el título de la subasta). */
export async function assetIdsMatching(words: string[]): Promise<string[]> {
  const ws = [...new Set(words.map(sanitize).filter((w) => w.length >= 3))].slice(0, 6);
  if (!ws.length) return [];
  const sb = await createClient();
  const { data } = await sb.from("asset_public").select("id").or(ws.flatMap((w) => [`brand.ilike.%${w}%`, `model.ilike.%${w}%`, `title.ilike.%${w}%`]).join(",")).limit(200);
  return ((data as { id: string }[]) ?? []).map((r) => r.id);
}

export async function searchAuctions(f: Filters): Promise<{ items: Auction[]; total: number }> {
  const sb = await createClient();
  let query = sb.from("auctions").select(AUCTION_COLS, { count: "exact" })
    .eq("status", "active").gt("ends_at", new Date().toISOString());
  const q = f.q ? sanitize(f.q) : "";
  if (q) {
    const ids = await assetIdsMatching(q.split(/\s+/));
    query = query.or(`title.ilike.%${q}%,description.ilike.%${q}%${ids.length ? `,asset_id.in.(${ids.join(",")})` : ""}`);
  }
  if (f.category) query = query.eq("category", f.category);
  if (f.min != null && !Number.isNaN(f.min)) query = query.gte("current_price", f.min);
  if (f.max != null && !Number.isNaN(f.max)) query = query.lte("current_price", f.max);
  if (f.ends) {
    const ms = { "1h": 3600e3, "24h": 86400e3, "7d": 7 * 86400e3 }[f.ends];
    query = query.lte("ends_at", new Date(Date.now() + ms).toISOString());
  }
  const sort = f.sort ?? "ending";
  query =
    sort === "new" ? query.order("created_at", { ascending: false })
    : sort === "price_asc" ? query.order("current_price", { ascending: true })
    : sort === "price_desc" ? query.order("current_price", { ascending: false })
    : sort === "popular" ? query.order("bid_count", { ascending: false })
    : query.order("ends_at", { ascending: true });
  const page = Number.isFinite(f.page) ? Math.max(1, Math.floor(f.page as number)) : 1;
  const { data, count } = await query.range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  return { items: (data as Auction[]) ?? [], total: count ?? 0 };
}

export async function getAuction(id: string): Promise<Auction | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const sb = await createClient();
  const { data } = await sb.from("auctions").select(AUCTION_COLS).eq("id", id).maybeSingle();
  return (data as Auction) ?? null;
}

export async function recommended(limit = 8): Promise<Auction[]> {
  const sb = await createClient();
  const { data } = await sb.rpc("recommended_auctions", { p_limit: limit });
  return (data as Auction[]) ?? [];
}
