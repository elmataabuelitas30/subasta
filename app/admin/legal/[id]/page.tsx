import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAccess } from "@/lib/access";
import { DraftEditor, PublishBar } from "@/components/LegalCenterForms";
import { blocksToText, KIND_LABEL, shortHash, STATUS_LABEL, type LegalDocRow, type LegalVersionRow } from "@/lib/legalCenter";

export const metadata: Metadata = { title: "Documento legal" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const me = await getAccess();
  if (!me?.isSuper) notFound();
  const { id } = await params;
  const sb = await createClient();
  const { data: doc } = await sb.from("legal_documents").select("*").eq("id", id).maybeSingle();
  if (!doc) notFound();
  const d = doc as LegalDocRow;
  const { data: vers } = await sb.from("legal_document_versions").select("*").eq("document_id", id).order("version", { ascending: false });
  const versions = (vers as LegalVersionRow[] | null) ?? [];
  const draft = versions.find((v) => v.status === "draft") ?? null;
  const base = draft ?? versions[0] ?? null;
  const { data: acc } = await sb.from("legal_acceptances").select("version_id, accepted_at, method, ip").eq("document_id", id).order("accepted_at", { ascending: false }).limit(2000);
  const counts = new Map<string, number>();
  for (const a of (acc as { version_id: string }[] | null) ?? []) counts.set(a.version_id, (counts.get(a.version_id) ?? 0) + 1);
  const next = (versions[0]?.version ?? 0) + (draft ? 0 : 1);
  return (
    <div className="grid max-w-4xl gap-6">
      <div>
        <Link href="/admin/legal" className="text-sm text-muted hover:text-ink">← Documentos legales</Link>
        <h1 className="mt-2 text-2xl font-semibold">{d.title}</h1>
        <p className="text-sm text-muted">{KIND_LABEL[d.kind]} · /legal/d/{d.slug}{d.requires_acceptance ? " · requiere aceptación" : ""}{d.current_version_id ? <> · <Link className="text-brand hover:underline" href={`/legal/d/${d.slug}`}>ver público</Link></> : ""}</p>
      </div>
      {draft && <PublishBar docId={id} versionId={draft.id} />}
      <DraftEditor key={draft?.id ?? "nuevo"} docId={id} init={{
        title: base?.title ?? d.title, label: draft?.label ?? `borrador-${next}`, body: base ? blocksToText(base.body) : "",
        reviewed_by: draft?.reviewed_by ?? "", reviewed_on: draft?.reviewed_on ?? "",
      }} />
      {!draft && base && <p className="text-xs text-muted">Al guardar se crea la versión {next} como borrador a partir del texto de la versión {base.version}.</p>}
      <section className="card overflow-x-auto"><table className="w-full text-left text-sm">
        <caption className="p-4 text-left text-lg font-bold">Versiones</caption>
        <thead className="border-y border-line bg-surface text-xs text-muted"><tr><th className="p-3 font-medium">Versión</th><th className="p-3 font-medium">Estado</th><th className="p-3 font-medium">Huella SHA-256</th><th className="p-3 font-medium">Aceptaciones</th><th className="p-3 font-medium">Revisión jurídica</th></tr></thead>
        <tbody className="divide-y divide-line">{versions.map((v) => (
          <tr key={v.id}><td className="p-3">v{v.version} · {v.label}</td><td className="p-3">{STATUS_LABEL[v.status]}</td><td className="p-3 font-mono text-xs" title={v.body_sha256 ?? ""}>{shortHash(v.body_sha256)}</td><td className="p-3">{counts.get(v.id) ?? 0}</td><td className="p-3 text-muted">{v.reviewed_by ?? "—"}</td></tr>
        ))}{!versions.length && <tr><td colSpan={5} className="p-6 text-center text-muted">Sin versiones todavía: escribe y guarda el primer borrador.</td></tr>}</tbody>
      </table></section>
    </div>
  );
}
