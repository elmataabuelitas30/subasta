import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AUCTION_COLS, getCategories } from "@/lib/queries";
import { AuctionGrid } from "@/components/AuctionCard";
import type { Auction } from "@/lib/types";

type Props = { params: Promise<{ id: string }> };
type SP = { id: string; name: string; avatar: string | null; verified: boolean; since: string; active_auctions: number; ended_auctions: number; completed_orders: number };
export const metadata: Metadata = { title: "Perfil de vendedor" };

export default async function Page({ params }: Props) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const sb = await createClient();
  const { data } = await sb.rpc("seller_public_profile", { p_seller: id });
  const p = data as SP | null;
  if (!p) notFound();
  const [{ data: active }, cats] = await Promise.all([sb.from("auctions").select(AUCTION_COLS).eq("seller_id", id).eq("status", "active").gt("ends_at", new Date().toISOString()).order("ends_at"), getCategories()]);
  const names = Object.fromEntries(cats.map((c) => [c.slug, c.name.split(" (")[0]]));
  const stat = (k: string, v: number) => <div><dt className="text-xs text-muted">{k}</dt><dd className="text-xl font-semibold tabular-nums">{v}</dd></div>;
  return (
    <div className="container-x py-10">
      <header className="flex flex-wrap items-center gap-4">
        {p.avatar ? <img src={p.avatar} alt="" className="size-16 rounded-full object-cover" /> : <span className="flex size-16 items-center justify-center rounded-full bg-surface text-xl font-semibold text-muted" aria-hidden>{p.name.slice(0, 1).toUpperCase()}</span>}
        <div>
          <h1 className="text-2xl font-semibold">{p.name}</h1>
          <p className="mt-1 text-sm text-muted">{p.verified ? <span className="mr-2 rounded-full bg-green-50 px-2.5 py-0.5 text-xs font-semibold text-ok">Identidad verificada por INGESERVE</span> : <span className="mr-2 rounded-full bg-surface px-2.5 py-0.5 text-xs font-semibold">Sin verificación completa</span>}Miembro desde {new Date(p.since).toLocaleDateString("es-CO", { month: "long", year: "numeric" })}</p>
        </div>
      </header>
      <dl className="mt-6 grid max-w-md grid-cols-3 gap-4 rounded-xl border border-line p-4">{stat("Activas", p.active_auctions)}{stat("Cerradas", p.ended_auctions)}{stat("Ventas completadas", p.completed_orders)}</dl>
      <h2 className="mb-4 mt-10 text-lg font-semibold">Subastas activas</h2>
      {(active as unknown as Auction[])?.length ? <AuctionGrid items={active as unknown as Auction[]} cats={names} /> : <p className="text-sm text-muted">No tiene subastas activas en este momento.</p>}
    </div>
  );
}
