import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { AUCTION_COLS, getUser, tick } from "@/lib/queries";
import { AuctionGrid, EmptyState } from "@/components/AuctionCard";
import { Kpi } from "@/components/SidebarShell";
import { dateTime, money } from "@/lib/format";
import type { Auction } from "@/lib/types";

export const metadata: Metadata = { title: "Mi panel" };

export default async function Page() {
  await tick();
  const user = (await getUser())!;
  const sb = await createClient();
  const [{ data: myBids }, { data: follows }, { data: wonIds }, { data: leadIds }, { data: activity }] = await Promise.all([
    sb.from("bids").select(`amount, created_at, auction:auctions(${AUCTION_COLS})`).eq("bidder_id", user.id).order("created_at", { ascending: false }).limit(100),
    sb.from("follows").select(`auction:auctions(${AUCTION_COLS})`).eq("user_id", user.id).order("created_at", { ascending: false }),
    sb.rpc("my_won_auctions"),
    sb.rpc("my_leading_auctions"),
    sb.from("notifications").select("id, title, body, created_at, auction_id").order("created_at", { ascending: false }).limit(10),
  ]);

  type BidJoin = { amount: number; created_at: string; auction: Auction | Auction[] | null };
  const one = <T,>(x: T | T[] | null) => (Array.isArray(x) ? x[0] : x);
  const seen = new Map<string, { a: Auction; mine: number }>();
  for (const b of (myBids as BidJoin[] | null) ?? []) {
    const a = one(b.auction);
    if (a && !seen.has(a.id)) seen.set(a.id, { a, mine: Number(b.amount) });
  }
  const bidList = [...seen.values()];
  const followed = ((follows as unknown as { auction: Auction | Auction[] | null }[]) ?? []).map((f) => one(f.auction)).filter(Boolean) as Auction[];

  const wonList = (wonIds as string[] | null) ?? [];
  const { data: wonAuctions } = wonList.length ? await sb.from("auctions").select(AUCTION_COLS).in("id", wonList).order("ends_at", { ascending: false }) : { data: [] };
  const won = wonList;
  const leadSet = new Set((leadIds as string[] | null) ?? []);
  const wonSet = new Set(won);
  const leadingNow = bidList.filter(({ a }) => leadSet.has(a.id)).length;
  return (
    <div className="grid gap-12">
      <h1 className="text-2xl font-semibold">Resumen</h1>
      <div className="-mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Pujas activas" value={String(bidList.filter(({ a }) => a.status === "active").length)} />
        <Kpi label="Vas ganando" value={String(leadingNow)} />
        <Kpi label="Subastas que sigo" value={String(followed.length)} />
        <Kpi label="Ganadas" value={String(won.length)} />
      </div>
      <section>
        <h2 className="mb-4 text-lg font-semibold">Mis ofertas</h2>
        {bidList.length === 0 ? <EmptyState title="Todavía no has pujado" href="/subastas" cta="Explorar subastas" /> : (
          <div className="card divide-y divide-line">
            {bidList.map(({ a, mine }) => {
              const open = a.status === "active" && new Date(a.ends_at) > new Date();
              const leading = leadSet.has(a.id);
              const state = open ? (leading ? { t: "Vas ganando", c: "text-ok" } : { t: "Te superaron", c: "text-hot" })
                : wonSet.has(a.id) ? { t: "Ganada", c: "text-ok" } : { t: "No ganaste", c: "text-muted" };
              return (
                <Link key={a.id} href={`/subasta/${a.id}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 hover:bg-surface">
                  <span className="font-semibold">{a.title}</span>
                  <span className="text-sm text-muted">Tu mejor puja {money(mine)} · actual {money(a.current_price)}</span>
                  <span className={`text-sm font-bold ${state.c}`}>{state.t}</span>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-4 text-lg font-semibold">Subastas que sigo</h2>
        {followed.length === 0 ? <EmptyState title="No sigues ninguna subasta" hint="Pulsa “Seguir” en una subasta para recibir avisos cuando esté por terminar." /> : <AuctionGrid items={followed} />}
      </section>

      <section>
        <h2 className="mb-4 text-lg font-semibold">Subastas ganadas</h2>
        {!wonAuctions?.length ? <EmptyState title="Aún no has ganado subastas" /> : <AuctionGrid items={wonAuctions as unknown as Auction[]} />}
      </section>

      <section>
        <h2 className="mb-4 text-lg font-semibold">Historial de actividad</h2>
        {!activity?.length ? <p className="text-sm text-muted">Sin actividad todavía.</p> : (
          <ul className="card divide-y divide-line">
            {activity.map((n) => (
              <li key={n.id} className="flex flex-wrap justify-between gap-2 px-5 py-3 text-sm">
                <span><strong>{n.title}</strong> · <span className="text-muted">{n.body}</span></span>
                <span className="text-muted">{dateTime(n.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
