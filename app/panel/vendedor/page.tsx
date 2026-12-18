import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { AUCTION_COLS, getUser, tick } from "@/lib/queries";
import { cancelAuction } from "@/app/actions/auctions";
import { Countdown } from "@/components/Countdown";
import { EmptyState } from "@/components/AuctionCard";
import { dateTime, money, STATUS_LABEL } from "@/lib/format";
import type { Auction, BidRow } from "@/lib/types";

export const metadata: Metadata = { title: "Mis subastas" };

export default async function Page() {
  await tick();
  const user = (await getUser())!;
  const sb = await createClient();
  const { data } = await sb.from("auctions").select(AUCTION_COLS).eq("seller_id", user.id).order("created_at", { ascending: false });
  const auctions = (data as Auction[]) ?? [];
  const { data: bids } = auctions.length
    ? await sb.from("bid_history").select("*").in("auction_id", auctions.map((a) => a.id)).order("amount", { ascending: false })
    : { data: [] as BidRow[] };
  const { data: ls } = await sb.rpc("my_listing_stats");
  const followers = new Map(((ls as { auction_id: string; followers: number }[]) ?? []).map((r) => [r.auction_id, Number(r.followers)]));
  const byAuction = new Map<string, BidRow[]>();
  for (const b of (bids as BidRow[]) ?? []) byAuction.set(b.auction_id, [...(byAuction.get(b.auction_id) ?? []), b]);

  if (!auctions.length) return <EmptyState title="Aún no has publicado productos" href="/vender" cta="Publicar mi primer producto" />;
  return (
    <div className="grid gap-5">
      {auctions.map((a) => {
        const h = byAuction.get(a.id) ?? [];
        const participants = new Set(h.map((b) => b.bidder_alias)).size;
        const live = a.status === "active" && new Date(a.ends_at) > new Date();
        return (
          <article key={a.id} className="card p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <Link href={`/subasta/${a.id}`} className="text-lg font-bold hover:text-brand">{a.title}</Link>
                <div className="mt-1 text-sm text-muted">Estado: <strong className="text-ink">{STATUS_LABEL[a.status]}</strong>{a.reported_count > 0 && <span className="ml-2 text-hot">· {a.reported_count} reporte(s)</span>}</div>
              </div>
              {a.bid_count === 0 && (a.status === "active" || a.status === "scheduled") && (
                <form action={cancelAuction.bind(null, a.id)}><button className="btn-ghost !min-h-10 text-hot" type="submit">Cancelar subasta</button></form>
              )}
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-6">
              {[
                ["Oferta actual", money(a.current_price)],
                ["Visitas", String(a.views)],
                ["Seguidores", String(followers.get(a.id) ?? 0)],
                ["Participantes", String(participants)],
                ["Pujas", String(a.bid_count)],
              ].map(([k, v]) => <div key={k}><dt className="text-muted">{k}</dt><dd className="text-lg font-bold">{v}</dd></div>)}
              <div><dt className="text-muted">Tiempo restante</dt><dd className="text-lg font-bold">{live ? <Countdown endsAt={a.ends_at} /> : "—"}</dd></div>
            </dl>
            {a.status === "ended" && (
              <p className="mt-3 text-sm font-semibold">{a.has_winner ? `Vendida por ${money(a.current_price)}.` : a.bid_count ? "No alcanzó el precio de reserva." : "Terminó sin ofertas."}</p>
            )}
            {h.length > 0 && (
              <details className="mt-4">
                <summary className="cursor-pointer text-sm font-semibold text-brand">Historial de ofertas ({h.length})</summary>
                <ul className="mt-2 divide-y divide-line text-sm">
                  {h.map((b) => <li key={b.id} className="flex justify-between py-2"><span>{b.bidder_alias}</span><span className="text-muted">{dateTime(b.created_at)}</span><strong>{money(b.amount)}</strong></li>)}
                </ul>
              </details>
            )}
          </article>
        );
      })}
    </div>
  );
}
