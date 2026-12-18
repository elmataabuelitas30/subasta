import { createClient } from "@/lib/supabase/server";
import { AUCTION_COLS } from "@/lib/queries";
import type { Auction } from "@/lib/types";

export type Reco = { a: Auction; reason: string };

/** Recomendaciones calculadas en la base de datos (ver ai_recommendations): personalizadas solo con el permiso del usuario. */
export async function aiRecommended(limit = 4): Promise<{ items: Reco[]; personalized: boolean }> {
  const sb = await createClient();
  const [{ data: rows }, { data: prof }] = await Promise.all([sb.rpc("ai_recommendations", { p_limit: limit }), sb.rpc("my_ai_profile")]);
  const list = (rows as { auction_id: string; reason: string }[] | null) ?? [];
  if (!list.length) return { items: [], personalized: false };
  const { data } = await sb.from("auctions").select(AUCTION_COLS).in("id", list.map((r) => r.auction_id));
  const byId = new Map(((data as unknown as Auction[]) ?? []).map((a) => [a.id, a]));
  const items = list.flatMap((r) => { const a = byId.get(r.auction_id); return a ? [{ a, reason: r.reason }] : []; });
  return { items, personalized: !!(prof as { enabled?: boolean } | null)?.enabled };
}
