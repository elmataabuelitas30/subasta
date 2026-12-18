import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { getAccess } from "@/lib/access";
import { KycUploader } from "@/components/KycUploader";
import { DOC_TYPES, REQUIRED_DOCS, VERIFICATION_LABEL } from "@/lib/legal";

export const metadata: Metadata = { title: "Verificación de identidad" };

export default async function Page() {
  const me = await getAccess();
  if (!me) return null;
  const sb = await createClient();
  const { data: docs } = await sb.from("user_documents").select("*").eq("user_id", me.userId).order("created_at", { ascending: false });
  const p = me.profile;
  const required = REQUIRED_DOCS[p.person_type];
  const have = new Set((docs ?? []).filter((d) => d.status !== "rejected").map((d) => d.kind));
  const missing = required.filter((r) => !have.has(r.kind));
  const editable = p.verification_status === "unverified" || p.verification_status === "rejected";
  const tone = p.verification_status === "approved" ? "bg-green-50 text-ok" : p.verification_status === "rejected" ? "bg-red-50 text-hot" : "bg-brand-soft text-brand";

  return (
    <div className="grid max-w-3xl gap-6">
      <div>
        <h2 className="text-xl font-bold">Verificación de identidad</h2>
        <p className="mt-1 text-sm text-muted">
          {p.person_type === "juridica" ? "Cuenta de empresa" : "Persona natural"} · {p.document_type ? DOC_TYPES[p.document_type] : "Sin documento"} {p.document_number}
        </p>
      </div>
      <p className={`rounded-lg px-4 py-3 font-semibold ${tone}`}>
        Estado: {VERIFICATION_LABEL[p.verification_status]}
        {p.verification_status === "approved" && p.wants_to_sell && " · habilitada para vender"}
        {p.verification_status === "rejected" && p.verification_notes && <span className="block font-medium">Motivo: {p.verification_notes}</span>}
      </p>
      <section>
        <h3 className="mb-2 font-bold">Documentos obligatorios</h3>
        <ul className="grid gap-1.5 text-sm">
          {required.map((r) => (
            <li key={r.kind} className="flex items-center gap-2">
              <span aria-hidden className={have.has(r.kind) ? "text-ok" : "text-muted"}>{have.has(r.kind) ? "✓" : "○"}</span>{r.label}
              <span className="sr-only">{have.has(r.kind) ? "(cargado)" : "(pendiente)"}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted">Los documentos se guardan en un almacenamiento privado: solo tú y el equipo de verificación de Ingeserve S.A.S. pueden verlos.</p>
      </section>
      <KycUploader userId={me.userId} docs={docs ?? []} kinds={required} canEdit={editable} canSubmit={missing.length === 0} status={p.verification_status} />
    </div>
  );
}
