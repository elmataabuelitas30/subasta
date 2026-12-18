import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { tick } from "@/lib/queries";
import { getAccess } from "@/lib/access";
import { adminResolveReport, adminSetAuctionStatus, adminSetSuspended } from "@/app/actions/auctions";
import { dateTime, money, STATUS_LABEL } from "@/lib/format";
import type { Auction, Profile } from "@/lib/types";

export const metadata: Metadata = { title: "Administración" };

type Report = { id: string; reason: string; created_at: string; status: string; auction_id: string; auction: { title: string } | { title: string }[] | null };

export default async function Page() {
  const acc = await getAccess();
  if (acc && !acc.isAdmin && acc.isAuditor) redirect("/admin/auditoria");
  if (!acc?.isAdmin) notFound();
  const me = acc.profile;
  await tick();
  const sb = await createClient();
  const [{ data: stats }, { data: reports }, { data: auctions }, { data: users }] = await Promise.all([
    sb.rpc("admin_stats"),
    sb.from("reports").select("id, reason, created_at, status, auction_id, auction:auctions(title)").eq("status", "open").order("created_at", { ascending: false }),
    sb.from("auctions").select("*").order("reported_count", { ascending: false }).order("created_at", { ascending: false }).limit(50),
    sb.from("profiles").select("*").order("created_at", { ascending: false }).limit(50),
  ]);
  const s = (stats ?? {}) as Record<string, number>;
  const cards: [string, string][] = [
    ["Usuarios", String(s.users ?? 0)], ["Suspendidos", String(s.suspended ?? 0)], ["Subastas activas", String(s.active_auctions ?? 0)],
    ["Finalizadas", String(s.ended_auctions ?? 0)], ["Retiradas", String(s.removed_auctions ?? 0)], ["Pujas totales", String(s.bids ?? 0)],
    ["Volumen vendido", money(s.volume ?? 0)], ["Reportes abiertos", String(s.open_reports ?? 0)],
  ];
  const t = (x: { title: string } | { title: string }[] | null) => (Array.isArray(x) ? x[0]?.title : x?.title) ?? "(eliminada)";

  return (
    <div>
      <h1 className="text-3xl font-bold">Administración</h1>
      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {cards.map(([k, v]) => <div key={k} className="card p-4"><div className="text-sm text-muted">{k}</div><div className="text-2xl font-extrabold">{v}</div></div>)}
      </div>

      <section className="mt-12">
        <h2 className="mb-3 text-xl font-bold">Reportes pendientes</h2>
        {!reports?.length ? <p className="text-sm text-muted">No hay reportes abiertos.</p> : (
          <ul className="card divide-y divide-line">
            {(reports as unknown as Report[]).map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div className="min-w-0"><Link href={`/subasta/${r.auction_id}`} className="font-semibold hover:text-brand">{t(r.auction)}</Link><p className="text-sm text-muted">{r.reason} · {dateTime(r.created_at)}</p></div>
                <div className="flex gap-2">
                  <form action={adminResolveReport.bind(null, r.id, "actioned", r.auction_id)}><button className="btn-danger !min-h-10" type="submit">Retirar publicación</button></form>
                  <form action={adminResolveReport.bind(null, r.id, "dismissed", undefined)}><button className="btn-ghost !min-h-10" type="submit">Descartar</button></form>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-12">
        <h2 className="mb-3 text-xl font-bold">Moderar subastas</h2>
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead className="border-b border-line text-muted"><tr><th className="p-3">Título</th><th className="p-3">Estado</th><th className="p-3">Precio</th><th className="p-3">Pujas</th><th className="p-3">Reportes</th><th className="p-3" /></tr></thead>
            <tbody className="divide-y divide-line">
              {((auctions as Auction[]) ?? []).map((a) => (
                <tr key={a.id}>
                  <td className="p-3"><Link href={`/subasta/${a.id}`} className="font-semibold hover:text-brand">{a.title}</Link></td>
                  <td className="p-3">{STATUS_LABEL[a.status]}</td><td className="p-3">{money(a.current_price)}</td><td className="p-3">{a.bid_count}</td>
                  <td className={`p-3 ${a.reported_count ? "font-bold text-hot" : ""}`}>{a.reported_count}</td>
                  <td className="p-3 text-right">
                    {a.status === "removed"
                      ? <form action={adminSetAuctionStatus.bind(null, a.id, "active")}><button className="btn-ghost !min-h-9" type="submit">Restaurar</button></form>
                      : <form action={adminSetAuctionStatus.bind(null, a.id, "removed")}><button className="btn-danger !min-h-9" type="submit">Eliminar</button></form>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-12">
        <h2 className="mb-3 text-xl font-bold">Usuarios</h2>
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-sm">
            <thead className="border-b border-line text-muted"><tr><th className="p-3">Nombre</th><th className="p-3">Ciudad</th><th className="p-3">Rol</th><th className="p-3">Registro</th><th className="p-3" /></tr></thead>
            <tbody className="divide-y divide-line">
              {((users as Profile[]) ?? []).map((u) => (
                <tr key={u.id}>
                  <td className="p-3 font-semibold">{u.full_name}{u.suspended && <span className="ml-2 text-xs font-bold text-hot">SUSPENDIDO</span>}</td>
                  <td className="p-3">{u.city ?? "—"}</td><td className="p-3">{u.role}</td><td className="p-3">{dateTime(u.created_at)}</td>
                  <td className="p-3 text-right">
                    {u.id !== me.id && u.role !== "admin" && (
                      <form action={adminSetSuspended.bind(null, u.id, !u.suspended)}>
                        <button className={u.suspended ? "btn-ghost !min-h-9" : "btn-danger !min-h-9"} type="submit">{u.suspended ? "Reactivar" : "Suspender"}</button>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
