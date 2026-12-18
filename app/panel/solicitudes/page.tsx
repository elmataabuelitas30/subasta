import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getUser } from "@/lib/queries";
import { dateTime } from "@/lib/format";
import { ReplyForm, VisitActions } from "@/components/ContactForms";

export const metadata: Metadata = { title: "Solicitudes" };
const VS: Record<string, string> = { requested: "Pendiente", confirmed: "Confirmada", declined: "Rechazada", cancelled: "Cancelada" };
type V = { id: string; auction_id: string; requester_id: string; seller_id: string; proposed_at: string; note: string | null; status: string; response_note: string | null; created_at: string };
type Q = { id: string; auction_id: string; asker_id: string; seller_id: string; message: string; reply: string | null; replied_at: string | null; created_at: string };

export default async function Page() {
  const user = (await getUser())!;
  const sb = await createClient();
  const [{ data: vs }, { data: qs }] = await Promise.all([
    sb.from("visit_requests").select("*").order("created_at", { ascending: false }).limit(100),
    sb.from("seller_inquiries").select("*").order("created_at", { ascending: false }).limit(100),
  ]);
  const visits = (vs as V[]) ?? [], inq = (qs as Q[]) ?? [];
  const ids = [...new Set([...visits.map((v) => v.auction_id), ...inq.map((q) => q.auction_id)])];
  const { data: au } = ids.length ? await sb.from("auctions").select("id, title").in("id", ids) : { data: [] };
  const title = new Map(((au as { id: string; title: string }[]) ?? []).map((a) => [a.id, a.title]));
  const link = (id: string) => <Link href={`/subasta/${id}`} className="font-medium hover:text-brand">{title.get(id) ?? "Subasta"}</Link>;
  const incoming = (x: { seller_id: string }) => x.seller_id === user.id;
  const section = (heading: string, children: React.ReactNode, empty: string, n: number) => <section><h2 className="mb-3 font-semibold">{heading}</h2>{n ? <ul className="divide-y divide-line rounded-xl border border-line">{children}</ul> : <p className="text-sm text-muted">{empty}</p>}</section>;
  return (
    <div className="grid gap-8">
      <div><h1 className="text-2xl font-semibold">Solicitudes</h1><p className="mt-1 text-sm text-muted">Visitas de inspección y consultas, enviadas y recibidas.</p></div>
      {section("Visitas de inspección", visits.map((v) => (
        <li key={v.id} className="grid gap-1 p-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2"><span>{link(v.auction_id)} <span className="text-muted">· {incoming(v) ? "recibida" : "enviada"}</span></span><span className="rounded-full bg-surface px-2.5 py-0.5 text-xs font-semibold">{VS[v.status]}</span></div>
          <p className="text-muted">Propuesta: {dateTime(v.proposed_at)}{v.note ? ` · «${v.note}»` : ""}</p>
          {v.response_note && <p className="text-muted">Respuesta: «{v.response_note}»</p>}
          {v.status === "requested" && incoming(v) && <VisitActions id={v.id} mode="seller" />}
          {["requested", "confirmed"].includes(v.status) && !incoming(v) && <VisitActions id={v.id} mode="buyer" />}
        </li>
      )), "No tienes solicitudes de visita.", visits.length)}
      {section("Consultas", inq.map((q) => (
        <li key={q.id} className="grid gap-1 p-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2"><span>{link(q.auction_id)} <span className="text-muted">· {incoming(q) ? "recibida" : "enviada"}</span></span><span className="text-xs text-muted">{dateTime(q.created_at)}</span></div>
          <p>{q.message}</p>
          {q.reply ? <p className="rounded-lg bg-surface px-3 py-2 text-muted"><strong className="text-ink">Respuesta:</strong> {q.reply}</p>
            : incoming(q) ? <ReplyForm id={q.id} /> : <p className="text-xs text-muted">Esperando respuesta del vendedor.</p>}
        </li>
      )), "No tienes consultas.", inq.length)}
    </div>
  );
}
