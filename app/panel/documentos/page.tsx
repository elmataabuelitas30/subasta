import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getAccess } from "@/lib/access";
import { LEGAL_DOCS } from "@/lib/legalDocs";
import { CONSENT_LABEL } from "@/lib/legal";
import { dateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Mis documentos" };
const CHAIN: Record<string, string> = { pending: "Registro Blockchain pendiente", confirmed: "Registrado en Blockchain", failed: "Registro fallido" };
const KIND: Record<string, string> = { compromiso: "Compromiso de compraventa", politica: "Documento legal" };

type Acc = { id: string; role: string; accepted_at: string; chain_status: string; order_id: string; document: { version: number } | { version: number }[] | null; order: { auction: { title: string } | { title: string }[] | null } | { auction: { title: string } | { title: string }[] | null }[] | null };
const one = <T,>(x: T | T[] | null): T | null => (Array.isArray(x) ? x[0] ?? null : x);

export default async function Page() {
  const me = (await getAccess())!;
  const sb = await createClient();
  const [{ data: accs }, { data: consents }, { data: logs }] = await Promise.all([
    sb.from("order_acceptances").select("id, role, accepted_at, chain_status, order_id, document:order_documents(version), order:orders(auction:auctions(title))").eq("user_id", me.userId).order("accepted_at", { ascending: false }),
    sb.from("consents").select("id, kind, version, granted, accepted_at").eq("user_id", me.userId).in("kind", ["terminos", "privacidad", "autorizacion_datos"]).order("accepted_at", { ascending: false }),
    sb.from("document_downloads").select("id, kind, ref, version, action, created_at").eq("user_id", me.userId).order("created_at", { ascending: false }).limit(30),
  ]);
  const acceptances = (accs ?? []) as unknown as Acc[];
  return (
    <div className="grid gap-10">
      <div>
        <h1 className="text-2xl font-semibold">Mis documentos</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">Documentos que has aceptado o que te corresponden. Cada visualización y descarga queda registrada. Los textos legales están en borrador, sujetos a revisión jurídica.</p>
      </div>

      <section>
        <h2 className="mb-3 font-semibold">Compromisos de compraventa</h2>
        {!acceptances.length ? <p className="text-sm text-muted">Aún no has aceptado ningún compromiso.</p> : (
          <div className="card overflow-x-auto"><table className="w-full text-left text-sm">
            <thead className="border-b border-line bg-surface text-xs text-muted"><tr>{["Documento", "Operación", "Fecha", "Estado", "Versión", ""].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">
              {acceptances.map((a) => {
                const title = one(one(a.order)?.auction ?? null)?.title ?? "Operación";
                return (
                  <tr key={a.id}>
                    <td className="p-3 font-medium">Compromiso de compraventa ({a.role === "buyer" ? "comprador" : "vendedor"})</td>
                    <td className="p-3"><Link href={`/compromiso/${a.order_id}`} className="text-brand hover:underline">{title}</Link></td>
                    <td className="p-3 whitespace-nowrap text-muted">{dateTime(a.accepted_at)}</td>
                    <td className="p-3">Aceptado · <span className="text-muted">{CHAIN[a.chain_status] ?? a.chain_status}</span></td>
                    <td className="p-3">{one(a.document)?.version ?? "—"}</td>
                    <td className="p-3"><div className="flex flex-wrap gap-2"><Link href={`/documento/compromiso/${a.id}`} className="btn-ghost !min-h-9">Ver documento</Link><a href={`/api/documentos/compromiso/${a.id}?descargar=1`} className="btn-primary !min-h-9">Descargar PDF</a></div></td>
                  </tr>
                );
              })}
            </tbody>
          </table></div>
        )}
      </section>

      <section>
        <h2 className="mb-3 font-semibold">Documentos legales de la plataforma</h2>
        <div className="card overflow-x-auto"><table className="w-full text-left text-sm">
          <thead className="border-b border-line bg-surface text-xs text-muted"><tr>{["Documento", "Versión", "Tu aceptación", ""].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-line">
            {LEGAL_DOCS.map((d) => {
              const kinds = d.slug === "privacidad" ? ["privacidad", "autorizacion_datos"] : d.slug === "condiciones" ? ["terminos"] : [];
              const c = (consents ?? []).find((x) => kinds.includes(x.kind));
              return (
                <tr key={d.slug}>
                  <td className="p-3 font-medium">{d.title}</td>
                  <td className="p-3">{d.version}</td>
                  <td className="p-3 text-muted">{c ? `${CONSENT_LABEL[c.kind] ?? c.kind} · v${c.version} · ${dateTime(c.accepted_at)}` : d.slug === "cookies" ? "Se gestiona en «Privacidad y datos»" : "—"}</td>
                  <td className="p-3"><div className="flex flex-wrap gap-2"><Link href={`/documento/politica/${d.slug}`} className="btn-ghost !min-h-9">Ver documento</Link><a href={`/api/documentos/politica/${d.slug}?descargar=1`} className="btn-primary !min-h-9">Descargar PDF</a></div></td>
                </tr>
              );
            })}
          </tbody>
        </table></div>
        <p className="mt-2 text-xs text-muted">Los términos y condiciones de uso aún no están publicados; cuando existan aparecerán aquí.</p>
      </section>

      <section>
        <h2 className="mb-3 font-semibold">Registro de consultas y descargas</h2>
        {!logs?.length ? <p className="text-sm text-muted">Aún no hay movimientos.</p> : (
          <ul className="card divide-y divide-line text-sm">
            {logs.map((l) => <li key={l.id} className="flex flex-wrap justify-between gap-2 px-4 py-2.5"><span>{l.action === "download" ? "Descarga" : "Consulta"} · {KIND[l.kind] ?? l.kind} <span className="text-muted">{l.version ? `· v${l.version}` : ""}</span></span><span className="text-muted">{dateTime(l.created_at)}</span></li>)}
          </ul>
        )}
      </section>
    </div>
  );
}
