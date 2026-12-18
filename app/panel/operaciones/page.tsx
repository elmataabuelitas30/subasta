import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAccess } from "@/lib/access";
import { ORDER_STATUS } from "@/lib/orderDoc";
import { dateTime, money } from "@/lib/format";
import { EmptyState } from "@/components/AuctionCard";
import { ensureOrder } from "@/app/actions/orders";

export const metadata: Metadata = { title: "Mis operaciones" };

const title = (x: unknown) => (Array.isArray(x) ? x[0]?.title : (x as { title?: string } | null)?.title) ?? "(subasta)";

export default async function Page() {
  const me = (await getAccess())!;
  const sb = await createClient();
  const [{ data: orders }, { data: wonIds }, { data: soldIds }] = await Promise.all([
    sb.from("orders").select("id, auction_id, status, price, created_at, buyer_id, auction:auctions(title)").or(`buyer_id.eq.${me.userId},seller_id.eq.${me.userId}`).order("created_at", { ascending: false }),
    sb.rpc("my_won_auctions"),
    sb.rpc("my_sold_auctions"),
  ]);
  const ids = [...new Set([...((wonIds as string[] | null) ?? []), ...((soldIds as string[] | null) ?? [])])];
  const { data: ended } = ids.length ? await sb.from("auctions").select("id, title").in("id", ids).eq("status", "ended") : { data: [] as { id: string; title: string }[] };
  const have = new Set((orders ?? []).map((o) => o.auction_id));
  const missing = (ended ?? []).filter((a) => !have.has(a.id));
  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-semibold">Operaciones</h1>
      <p className="-mt-3 text-sm text-muted">Cada compra o venta adjudicada tiene su expediente: compromiso, aceptaciones, pago y entrega.</p>
      {!orders?.length && !missing.length ? <EmptyState title="Aún no tienes operaciones" hint="Aparecen cuando ganas o vendes una subasta." /> : (
        <ul className="card divide-y divide-line">
          {(orders ?? []).map((o) => (
            <li key={o.id}><Link href={`/compromiso/${o.id}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 hover:bg-surface">
              <span><span className="font-medium">{title(o.auction)}</span><span className="ml-2 text-xs text-muted">{o.buyer_id === me.userId ? "Compra" : "Venta"} · {dateTime(o.created_at)}</span></span>
              <span className="flex items-center gap-4 text-sm"><span className="text-muted">{money(o.price)}</span><span className="rounded-full bg-surface px-2.5 py-1 text-xs font-medium">{ORDER_STATUS[o.status]}</span></span>
            </Link></li>
          ))}
          {missing.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <span className="font-medium">{a.title}</span>
              <form action={async () => { "use server"; const r = await ensureOrder(a.id); if (r.id) redirect(`/compromiso/${r.id}`); }}>
                <button className="btn-ghost !min-h-9" type="submit">Generar el compromiso</button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
