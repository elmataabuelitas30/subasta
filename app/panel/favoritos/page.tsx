import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { AUCTION_COLS, getCategories, getUser } from "@/lib/queries";
import { AuctionGrid } from "@/components/AuctionCard";
import type { Auction } from "@/lib/types";

export const metadata: Metadata = { title: "Mis favoritos" };

export default async function Page() {
  const user = (await getUser())!;
  const sb = await createClient();
  const [{ data }, cats] = await Promise.all([sb.from("follows").select(`auction:auctions(${AUCTION_COLS})`).eq("user_id", user.id).order("created_at", { ascending: false }), getCategories()]);
  const items = ((data as unknown as { auction: Auction | Auction[] | null }[]) ?? []).map((f) => (Array.isArray(f.auction) ? f.auction[0] : f.auction)).filter((a): a is Auction => !!a && a.status !== "removed");
  const names = Object.fromEntries(cats.map((c) => [c.slug, c.name.split(" (")[0]]));
  return (
    <div className="grid gap-6">
      <div><h1 className="text-2xl font-semibold">Mis favoritos</h1><p className="mt-1 text-sm text-muted">Las subastas que sigues. Te avisamos cuando se acercan a cerrar o te superan.</p></div>
      {items.length ? <AuctionGrid items={items} cats={names} /> : <p className="rounded-xl border border-dashed border-line p-10 text-center text-muted">Aún no sigues ninguna subasta. Usa «Seguir subasta» en cualquier ficha. <Link href="/subastas" className="font-medium text-brand underline">Explorar</Link></p>}
    </div>
  );
}
