import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAccess } from "@/lib/access";
import { adminReviewDocument, adminSetVerification } from "@/app/actions/identity";
import { SignedLink } from "@/components/KycUploader";
import { DOC_LABEL, DOC_TYPES, VERIFICATION_LABEL } from "@/lib/legal";
import { dateTime } from "@/lib/format";
import type { Profile } from "@/lib/types";

export const metadata: Metadata = { title: "Verificaciones" };

export default async function Page() {
  const me = await getAccess();
  if (!me?.isAdmin) notFound();
  const sb = await createClient();
  const { data: people } = await sb.from("profiles").select("*").in("verification_status", ["pending", "rejected", "approved"])
    .order("verification_status", { ascending: false }).order("created_at", { ascending: false }).limit(60);
  const ids = (people ?? []).map((p) => p.id);
  const [{ data: docs }, { data: companies }] = ids.length ? await Promise.all([
    sb.from("user_documents").select("*").in("user_id", ids).order("created_at"),
    sb.from("companies").select("*").in("owner_id", ids),
  ]) : [{ data: [] }, { data: [] }];

  const list = (people as Profile[]) ?? [];
  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-semibold">Verificación de identidad</h1>
      {list.length === 0 && <p className="text-muted">Aún no hay solicitudes de verificación.</p>}
      {list.map((p) => {
        const co = companies?.find((c) => c.owner_id === p.id);
        const mine = (docs ?? []).filter((d) => d.user_id === p.id);
        return (
          <article key={p.id} className="card p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold">{co ? co.legal_name : p.full_name}</h2>
                <p className="text-sm text-muted">
                  {co ? `NIT ${co.nit} · Representante: ${p.full_name} · ` : ""}{p.document_type ? DOC_TYPES[p.document_type] : ""} {p.document_number}
                  {" · "}{p.city ?? "—"} · {p.phone ?? "—"} · Registro {dateTime(p.created_at)}
                </p>
                <p className="mt-1 text-sm">{p.wants_to_sell ? "Quiere vender" : "Solo comprar"}</p>
              </div>
              <span className={`rounded-full px-3 py-1 text-xs font-bold ${p.verification_status === "approved" ? "bg-green-50 text-ok" : p.verification_status === "rejected" ? "bg-red-50 text-hot" : "bg-brand-soft text-brand"}`}>
                {VERIFICATION_LABEL[p.verification_status]}
              </span>
            </div>
            <ul className="mt-4 divide-y divide-line text-sm">
              {mine.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                  <span><strong>{DOC_LABEL[d.kind]}</strong> · <span className="text-muted">{d.file_name}</span></span>
                  <span className="flex items-center gap-3">
                    <SignedLink path={d.storage_path} />
                    <span className="text-muted">{d.status === "approved" ? "Aprobado" : d.status === "rejected" ? "Rechazado" : "Pendiente"}</span>
                    {d.status !== "approved" && <form action={adminReviewDocument.bind(null, d.id, "approved", "")}><button className="font-semibold text-ok hover:underline">Aprobar</button></form>}
                    {d.status !== "rejected" && <form action={adminReviewDocument.bind(null, d.id, "rejected", "Documento ilegible o incorrecto")}><button className="font-semibold text-hot hover:underline">Rechazar</button></form>}
                  </span>
                </li>
              ))}
              {mine.length === 0 && <li className="py-2.5 text-muted">Sin documentos.</li>}
            </ul>
            {p.verification_status === "pending" && (
              <form className="mt-4 flex flex-wrap items-end gap-3">
                <div className="min-w-60 flex-1"><label className="label" htmlFor={`n-${p.id}`}>Observaciones (se muestran al usuario si se rechaza)</label>
                  <input id={`n-${p.id}`} name="notes" className="field" /></div>
                <button formAction={adminSetVerification.bind(null, p.id, "approved")} className="btn-primary">Aprobar verificación</button>
                <button formAction={adminSetVerification.bind(null, p.id, "rejected")} className="btn-danger">Rechazar</button>
              </form>
            )}
          </article>
        );
      })}
    </div>
  );
}
