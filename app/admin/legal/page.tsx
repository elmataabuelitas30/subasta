import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAccess } from "@/lib/access";
import { CreateDocForm } from "@/components/LegalCenterForms";
import { KIND_LABEL, STATUS_LABEL, type LegalDocRow, type LegalVersionRow } from "@/lib/legalCenter";

export const metadata: Metadata = { title: "Gestión legal y cumplimiento" };

export default async function Page() {
  const me = await getAccess();
  if (!me?.isSuper) notFound();
  const sb = await createClient();
  const [{ data: docs }, { data: vers }] = await Promise.all([
    sb.from("legal_documents").select("*").order("title"),
    sb.from("legal_document_versions").select("id, document_id, version, status").order("version", { ascending: false }),
  ]);
  const vs = (vers as Pick<LegalVersionRow, "id" | "document_id" | "version" | "status">[] | null) ?? [];
  return (
    <div className="grid gap-8">
      <div>
        <h1 className="text-2xl font-semibold">Gestión legal y cumplimiento</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">Documentos legales con versiones. Una versión publicada no se modifica: cada cambio crea una versión nueva y las aceptaciones quedan ligadas al texto exacto. Solo administradores generales.</p>
      </div>
      <div className="card overflow-x-auto"><table className="w-full text-left text-sm">
        <thead className="border-b border-line bg-surface text-xs text-muted"><tr><th className="p-3 font-medium">Documento</th><th className="p-3 font-medium">Tipo</th><th className="p-3 font-medium">Vigente</th><th className="p-3 font-medium">Borrador</th></tr></thead>
        <tbody className="divide-y divide-line">
          {((docs as LegalDocRow[] | null) ?? []).map((d) => {
            const mine = vs.filter((v) => v.document_id === d.id);
            const cur = mine.find((v) => v.id === d.current_version_id), draft = mine.find((v) => v.status === "draft");
            return <tr key={d.id}><td className="p-3"><Link href={`/admin/legal/${d.id}`} className="font-medium text-brand hover:underline">{d.title}</Link></td>
              <td className="p-3 text-muted">{KIND_LABEL[d.kind] ?? d.kind}</td>
              <td className="p-3">{cur ? `Versión ${cur.version}` : <span className="text-muted">Sin publicar</span>}</td>
              <td className="p-3">{draft ? `${STATUS_LABEL.draft} v${draft.version}` : "—"}</td></tr>;
          })}
          {!docs?.length && <tr><td colSpan={4} className="p-6 text-center text-muted">Aún no hay documentos. Crea el primero abajo.</td></tr>}
        </tbody>
      </table></div>
      <CreateDocForm />
    </div>
  );
}
