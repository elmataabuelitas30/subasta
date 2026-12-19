import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { AUCTION_COLS, tick } from "@/lib/queries";
import { money } from "@/lib/format";
import type { Auction } from "@/lib/types";

export const metadata: Metadata = { title: "Calendario de subastas" };
type Ev = { at: Date; kind: "Inicia" | "Cierra"; a: Auction };

export default async function Page() {
  await tick();
  const sb = await createClient();
  const now = new Date(), horizon = new Date(now.getTime() + 60 * 864e5);
  const [{ data: starts }, { data: ends }] = await Promise.all([
    sb.from("auctions").select(AUCTION_COLS).eq("status", "scheduled").gte("starts_at", now.toISOString()).lte("starts_at", horizon.toISOString()).order("starts_at").limit(100),
    sb.from("auctions").select(AUCTION_COLS).eq("status", "active").gt("ends_at", now.toISOString()).lte("ends_at", horizon.toISOString()).order("ends_at").limit(100),
  ]);
  const evs: Ev[] = [
    ...((starts as unknown as Auction[]) ?? []).map((a) => ({ at: new Date(a.starts_at), kind: "Inicia" as const, a })),
    ...((ends as unknown as Auction[]) ?? []).map((a) => ({ at: new Date(a.ends_at), kind: "Cierra" as const, a })),
  ].sort((x, y) => +x.at - +y.at);
  const day = (d: Date) => d.toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long" });
  const groups = new Map<string, Ev[]>();
  for (const e of evs) { const k = e.at.toLocaleDateString("es-CO", { timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit" }); groups.set(k, [...(groups.get(k) ?? []), e]); }
  return (
    <div className="container-x max-w-3xl py-10">
      <h1 className="text-2xl font-semibold sm:text-3xl">Calendario de subastas</h1>
      <p className="mb-8 mt-1 text-sm text-muted">Próximos 60 días: inicios y cierres reales, en hora de Colombia.</p>
      {evs.length === 0 ? <p className="rounded-xl border border-dashed border-line p-10 text-center text-muted">No hay subastas programadas ni por cerrar en este periodo. <Link href="/subastas" className="font-medium text-brand underline">Ver subastas</Link></p> : (
        <ol className="grid grid-cols-[minmax(0,1fr)] gap-8">
          {[...groups.values()].map((g) => (
            <li key={g[0].at.toISOString()}>
              <h2 className="mb-2 text-sm font-semibold text-muted first-letter:uppercase">{day(g[0].at)}</h2>
              <ul className="divide-y divide-line rounded-xl border border-line">
                {g.map((e) => (
                  <li key={e.kind + e.a.id}>
                    <Link href={`/subasta/${e.a.id}`} className="flex items-center justify-between gap-4 p-4 hover:bg-surface">
                      <span className="min-w-0"><span className="block truncate font-medium">{e.a.title}</span><span className="text-xs text-muted">{e.kind} a las {e.at.toLocaleTimeString("es-CO", { timeZone: "America/Bogota", hour: "2-digit", minute: "2-digit" })}{e.a.location_city ? ` · ${e.a.location_city}` : ""}</span></span>
                      <span className="shrink-0 text-right"><span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${e.kind === "Inicia" ? "bg-brand-soft text-brand" : "bg-amber-50 text-amber-800"}`}>{e.kind}</span><span className="mt-1 block text-sm font-semibold tabular-nums">{money(e.a.current_price)}</span></span>
                    </Link>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
