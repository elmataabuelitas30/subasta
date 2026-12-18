import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAccess } from "@/lib/access";
import { ORDER_STATUS } from "@/lib/orderDoc";
import { dateTime, money } from "@/lib/format";

export const metadata: Metadata = { title: "Operaciones" };

export default async function Page() {
  const me = await getAccess();
  if (!me || !(me.isAdmin || me.roles.includes("operations") || me.isAuditor)) notFound();
  const sb = await createClient();
  const { data } = await sb.from("orders").select("id, status, price, created_at, auction:auctions(title)").order("created_at", { ascending: false }).limit(200);
  const t = (x: unknown) => (Array.isArray(x) ? x[0]?.title : (x as { title?: string } | null)?.title) ?? "(subasta)";
  return (
    <div>
      <h1 className="text-2xl font-semibold">Operaciones</h1>
      <p className="mb-6 mt-1 text-sm text-muted">Expedientes de compraventa. Abre uno para avanzar su estado, abrir una disputa o generar una versión nueva del documento.</p>
      {!data?.length ? <p className="text-sm text-muted">Todavía no hay operaciones.</p> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-xs text-muted"><tr><th className="px-4 py-3 font-medium">Subasta</th><th className="px-4 py-3 font-medium">Valor</th><th className="px-4 py-3 font-medium">Estado</th><th className="px-4 py-3 font-medium">Creada</th></tr></thead>
            <tbody className="divide-y divide-line">
              {data.map((o) => (
                <tr key={o.id} className="hover:bg-surface"><td className="px-4 py-3"><Link href={`/compromiso/${o.id}`} className="font-medium hover:text-brand">{t(o.auction)}</Link></td><td className="px-4 py-3">{money(o.price)}</td><td className="px-4 py-3">{ORDER_STATUS[o.status]}</td><td className="px-4 py-3 text-muted">{dateTime(o.created_at)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
