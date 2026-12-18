import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { AUCTION_COLS, getCategories } from "@/lib/queries";
import { CONDITION_LABEL, INSPECTION_RESULT } from "@/lib/legal";
import { dateTime, money } from "@/lib/format";
import type { Auction } from "@/lib/types";

export const metadata: Metadata = { title: "Comparar equipos" };
type Asset = { id: string; brand: string | null; model: string | null; year: number | null; condition: string; location_city: string; specs: Record<string, string | number> | null; inspection_result: string | null };

export default async function Page({ searchParams }: { searchParams: Promise<{ ids?: string }> }) {
  const ids = [...new Set(((await searchParams).ids ?? "").split(",").filter((x) => /^[0-9a-f-]{36}$/i.test(x)))].slice(0, 3);
  const sb = await createClient();
  const [{ data }, cats] = await Promise.all([ids.length ? sb.from("auctions").select(AUCTION_COLS).in("id", ids) : Promise.resolve({ data: [] }), getCategories()]);
  const list = ids.map((i) => ((data as unknown as Auction[]) ?? []).find((a) => a.id === i)).filter(Boolean) as Auction[];
  if (list.length < 2) return (
    <div className="container-x max-w-xl py-16 text-center"><h1 className="text-2xl font-semibold">Comparar equipos</h1><p className="mt-2 text-muted">Elige entre 2 y 3 equipos con el botón «Comparar» de cada ficha.</p><Link href="/subastas" className="btn-primary mt-6">Explorar subastas</Link></div>
  );
  const { data: assets } = await sb.from("asset_public").select("*").in("id", list.map((a) => a.asset_id).filter(Boolean) as string[]);
  const am = new Map(((assets as Asset[]) ?? []).map((x) => [x.id, x]));
  const as = (a: Auction) => (a.asset_id ? am.get(a.asset_id) : undefined);
  const v = (x: unknown) => (x === null || x === undefined || x === "" ? "—" : String(x));
  const specLabel = (k: string) => { for (const c of cats) { const f = c.specs?.find((s) => s.key === k); if (f) return f.label + (f.unit ? ` (${f.unit})` : ""); } return k; };
  const keys = [...new Set(list.flatMap((a) => Object.keys(as(a)?.specs ?? {})))];
  const minPrice = Math.min(...list.map((a) => Number(a.current_price)));
  const rows: [string, (a: Auction) => React.ReactNode][] = [
    ["Precio actual", (a) => <span className={Number(a.current_price) === minPrice ? "font-semibold text-ok" : "font-semibold"}>{money(a.current_price)}</span>],
    ["Pujas", (a) => a.bid_count], ["Cierra", (a) => dateTime(a.ends_at)], ["Ubicación", (a) => v(a.location_city ?? as(a)?.location_city)],
    ["Marca", (a) => v(as(a)?.brand)], ["Modelo", (a) => v(as(a)?.model)], ["Año", (a) => v(as(a)?.year)],
    ["Estado", (a) => v(CONDITION_LABEL[as(a)?.condition ?? ""] ?? as(a)?.condition)],
    ["Inspección independiente", (a) => v(INSPECTION_RESULT[as(a)?.inspection_result ?? ""])],
    ...keys.map((k): [string, (a: Auction) => React.ReactNode] => [specLabel(k), (a) => v(as(a)?.specs?.[k])]),
  ];
  return (
    <div className="container-x py-10">
      <h1 className="text-2xl font-semibold sm:text-3xl">Comparar equipos</h1>
      <p className="mb-6 mt-1 text-sm text-muted">Datos reales de cada ficha. «—» significa que el vendedor no lo informó. El menor precio actual se resalta.</p>
      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <thead><tr className="bg-surface"><th className="w-44 p-3" />{list.map((a) => <th key={a.id} className="p-3 align-top"><Link href={`/subasta/${a.id}`} className="font-semibold hover:text-brand">{a.title}</Link></th>)}</tr></thead>
          <tbody className="divide-y divide-line">{rows.map(([k, f]) => <tr key={k}><th scope="row" className="p-3 font-normal text-muted">{k}</th>{list.map((a) => <td key={a.id} className="p-3">{f(a)}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}
