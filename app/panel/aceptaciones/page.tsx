import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { shortHash } from "@/lib/legalCenter";

export const metadata: Metadata = { title: "Mis aceptaciones" };

export default async function Page() {
  const sb = await createClient();
  const { data } = await sb.from("legal_acceptances").select("id, accepted_at, method, body_sha256, related_entity, version_id, legal_documents(slug, title), legal_document_versions(version, label)").order("accepted_at", { ascending: false });
  type Row = { id: string; accepted_at: string; method: string; body_sha256: string; related_entity: string | null; legal_documents: { slug: string; title: string } | null; legal_document_versions: { version: number; label: string } | null };
  const rows = (data as unknown as Row[] | null) ?? [];
  return (
    <div>
      <h1 className="text-2xl font-semibold">Mis aceptaciones</h1>
      <p className="mb-6 mt-1 max-w-2xl text-sm text-muted">Documentos que has aceptado, con la versión exacta y su huella. Una aceptación por clic queda registrada con fecha, IP y navegador; no es una firma digital certificada.</p>
      {rows.length ? (
        <ul className="grid gap-3">{rows.map((r) => (
          <li key={r.id} className="card p-4 text-sm">
            <Link href={`/legal/d/${r.legal_documents?.slug}?v=${r.legal_document_versions?.version}`} className="font-semibold text-brand hover:underline">{r.legal_documents?.title}</Link>
            <div className="text-muted">Versión {r.legal_document_versions?.version} ({r.legal_document_versions?.label}) · {new Date(r.accepted_at).toLocaleString("es-CO", { timeZone: "America/Bogota" })} · método: clic{r.related_entity ? ` · asociada a: ${r.related_entity}` : ""}</div>
            <div className="font-mono text-xs text-muted">SHA-256 {shortHash(r.body_sha256)}</div>
          </li>))}</ul>
      ) : <p className="card p-6 text-sm text-muted">Aún no has aceptado documentos. Los encuentras en el <Link href="/legal" className="font-semibold text-brand hover:underline">Centro documental</Link>.</p>}
    </div>
  );
}
