import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAccess } from "@/lib/access";
import { buildSections, DECLARATION, FLOW, ORDER_STATUS, type Snapshot } from "@/lib/orderDoc";
import { dateTime } from "@/lib/format";
import Link from "next/link";
import { CommitmentForm } from "@/components/CommitmentForm";
import { OrderActions } from "@/components/OrderActions";

export const metadata: Metadata = { title: "Compromiso de compraventa" };
const NEXT: Record<string, string> = { bilateral_confirmed: "payment_pending", payment_pending: "payment_confirmed", payment_confirmed: "delivery_pending", delivery_pending: "delivered", delivered: "completed" };
const LIVE = ["bilateral_confirmed", "payment_pending", "payment_confirmed", "delivery_pending", "delivered"];

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await getAccess();
  if (!me) notFound();
  const sb = await createClient();
  const { data: o } = await sb.from("orders").select("*").eq("id", id).maybeSingle();
  if (!o) notFound();
  const [{ data: docs }, { data: accs }, { data: events }] = await Promise.all([
    sb.from("order_documents").select("*").eq("order_id", id).order("version", { ascending: false }),
    sb.from("order_acceptances").select("*").eq("order_id", id).order("accepted_at"),
    sb.from("order_events").select("*").eq("order_id", id).order("id"),
  ]);
  const doc = docs?.[0];
  if (!doc) notFound();
  const snap = doc.snapshot as Snapshot;
  const sections = buildSections(snap, { orderId: id, version: doc.version, snapshotHash: doc.snapshot_hash });

  const isBuyer = me.userId === o.buyer_id, isSeller = me.userId === o.seller_id;
  const ops = me.isAdmin || me.roles.includes("operations");
  const next = NEXT[o.status] ?? null;
  const canAdvance = !!next && (ops || (isBuyer && (next === "delivered" || next === "completed")));
  const stepIdx = FLOW.indexOf(o.status === "buyer_accepted" ? "pending_seller_acceptance" : o.status);
  const broken = o.status === "disputed" || o.status === "defaulted";

  return (
    <div className="container-x max-w-4xl py-10">
      <p className="eyebrow mb-2">Expediente de la operación</p>
      <h1 className="text-2xl font-semibold">Compromiso formal de compraventa</h1>
      <p className="mt-1 text-sm text-muted">{snap.auction.title} · versión {doc.version} · <span className="font-mono text-xs">{id}</span></p>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <span className="rounded-full bg-ink px-3 py-1 text-sm font-medium text-white">{ORDER_STATUS[o.status]}</span>
        {broken && <span className="text-sm text-hot">Revisa el historial para ver el motivo.</span>}
      </div>
      <ol className="mt-5 grid grid-cols-2 gap-x-3 gap-y-3 sm:grid-cols-4 lg:grid-cols-8">
        {FLOW.map((s, i) => (
          <li key={s}><div className={`h-1 rounded-full ${i <= stepIdx && !broken ? "bg-ink" : "bg-line"}`} /><p className="mt-1.5 text-[11px] leading-tight text-muted">{ORDER_STATUS[s]}</p></li>
        ))}
      </ol>

      <div className="mt-8 grid gap-5">
        {isBuyer && o.status === "pending_acceptance" && <CommitmentForm orderId={id} role="buyer" />}
        {isSeller && o.status === "pending_seller_acceptance" && <CommitmentForm orderId={id} role="seller" />}
        {isBuyer && o.status === "pending_seller_acceptance" && <p className="rounded-lg bg-brand-soft px-4 py-3 text-sm font-medium text-brand">Tu compromiso quedó registrado. Estamos a la espera de la aceptación del vendedor.</p>}
        {isSeller && o.status === "pending_acceptance" && <p className="rounded-lg bg-brand-soft px-4 py-3 text-sm font-medium text-brand">Estamos a la espera de que el comprador acepte el compromiso (versión {doc.version}).</p>}

        <OrderActions orderId={id} next={canAdvance ? next : null}
          canDispute={LIVE.includes(o.status) && (ops || isBuyer || isSeller)}
          canDefault={me.isAdmin && (LIVE.includes(o.status) || o.status === "disputed")}
          canRefresh={me.isAdmin && ["pending_acceptance", "buyer_accepted", "pending_seller_acceptance"].includes(o.status)}
          resolveTo={me.isAdmin && o.status === "disputed" ? ["payment_pending", "payment_confirmed", "delivery_pending", "delivered", "completed"] : []} />

        <section className="card p-5">
          <h2 className="font-semibold">Aceptaciones registradas</h2>
          {!accs?.length ? <p className="mt-2 text-sm text-muted">Aún no hay aceptaciones.</p> : (
            <ul className="mt-3 divide-y divide-line text-sm">
              {accs.map((a) => (
                <li key={a.id} className="grid gap-1 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">{a.role === "buyer" ? "Comprador" : "Vendedor"} · {dateTime(a.accepted_at)}{a.document_id !== doc.id && <span className="ml-2 text-xs text-muted">(versión anterior)</span>}</span>
                    <><Link href={`/documento/compromiso/${a.id}`} className="btn-ghost !min-h-9">Ver documento</Link><a href={`/api/documentos/compromiso/${a.id}?descargar=1`} className="btn-primary !min-h-9">Descargar PDF</a></>
                  </div>
                  <p className="break-all font-mono text-xs text-muted">SHA-256 del PDF: {a.pdf_sha256}</p>
                  <p className="text-xs text-muted">Registro en Blockchain: {a.chain_status === "recorded" ? `registrado (${a.chain_tx})` : "pendiente — aún no implementado, no se simula"}</p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <article className="card grid gap-6 p-6 sm:p-8" aria-label="Documento del compromiso">
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">Borrador sujeto a revisión de un abogado colombiano. Los campos con línea (____) están pendientes de completar; no se inventan datos.</p>
          {sections.map((s) => (
            <section key={s.title}>
              <h2 className="mb-2 text-sm font-semibold">{s.title}</h2>
              {s.rows && <dl className="grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-[13rem_1fr]">{s.rows.map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="break-words font-medium">{v}</dd></div>)}</dl>}
              {s.paragraphs?.map((p, i) => <p key={i} className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink/90">{p}</p>)}
              {s.title.startsWith("4.") && snap.asset.images.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">{snap.asset.images.slice(0, 6).map((u) => (
                  <img key={u} src={u} alt="Fotografía del activo" className="h-24 w-32 rounded-md border border-line object-cover" />
                ))}</div>
              )}
            </section>
          ))}
          <section className="rounded-lg border border-brand/30 bg-brand-soft p-4">
            <h2 className="mb-1 text-xs font-semibold uppercase tracking-wider text-brand">Declaración expresa del comprador</h2>
            <p className="text-sm leading-relaxed">{DECLARATION}</p>
          </section>
          <p className="break-all font-mono text-xs text-muted">Huella SHA-256 de esta versión: {doc.snapshot_hash}</p>
        </article>

        {docs && docs.length > 1 && <p className="text-sm text-muted">Versiones anteriores del documento: {docs.slice(1).map((d) => `v${d.version}`).join(", ")} (se conservan inalteradas).</p>}

        <section className="card p-5">
          <h2 className="font-semibold">Historial</h2>
          <ol className="mt-3 grid gap-2 text-sm">
            {(events ?? []).map((e) => (
              <li key={e.id} className="flex flex-wrap justify-between gap-2"><span><strong>{ORDER_STATUS[e.to_status]}</strong>{e.note && <span className="text-muted"> · {e.note}</span>}</span><span className="text-muted">{dateTime(e.created_at)}</span></li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}
