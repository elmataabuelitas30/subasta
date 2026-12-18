import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAccess } from "@/lib/access";
import { assignInspector, cancelInspection, requestInspection, setInspectionRequired } from "@/app/actions/assets";
import { ReviewAssetForm } from "@/components/ReviewAssetForm";
import { SignedLink } from "@/components/KycUploader";
import { ASSET_DOC_LABEL, ASSET_STATUS, CONDITION_LABEL, INSPECTION_RESULT, INSPECTION_STATUS } from "@/lib/legal";
import { dateTime } from "@/lib/format";
import type { Asset, AssetDoc, Inspection } from "@/lib/types";

export const metadata: Metadata = { title: "Activos e inspecciones" };
const ORDER: Record<string, number> = { submitted: 0, approved: 1, rejected: 2, draft: 3 };

export default async function Page() {
  const me = await getAccess();
  if (!me?.isAdmin) notFound();
  const sb = await createClient();
  const { data } = await sb.from("assets").select("*").neq("status", "draft").order("created_at", { ascending: false }).limit(80);
  const assets = ((data as Asset[]) ?? []).sort((a, b) => ORDER[a.status] - ORDER[b.status]);
  const ids = assets.map((a) => a.id);
  const [{ data: docs }, { data: insp }, { data: roles }] = await Promise.all([
    ids.length ? sb.from("asset_documents").select("*").in("asset_id", ids) : { data: [] },
    ids.length ? sb.from("inspections").select("*").in("asset_id", ids).order("created_at", { ascending: false }) : { data: [] },
    sb.from("user_roles").select("user_id").eq("role", "inspector"),
  ]);
  const inspIds = (roles ?? []).map((r) => r.user_id);
  const { data: inspectors } = inspIds.length ? await sb.from("profiles").select("id, full_name").in("id", inspIds) : { data: [] };
  const ownerIds = [...new Set(assets.map((a) => a.owner_id))];
  const { data: owners } = ownerIds.length ? await sb.from("profiles").select("id, full_name").in("id", ownerIds) : { data: [] };
  const name = (id: string | null) => [...(owners ?? []), ...(inspectors ?? [])].find((p) => p.id === id)?.full_name ?? "—";

  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-semibold">Activos e inspecciones</h1>
      {(inspectors ?? []).length === 0 && <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">No hay inspectores: asigna el rol «Inspector de activos» en Usuarios y roles para poder solicitar inspecciones.</p>}
      {assets.length === 0 && <p className="text-muted">Aún no hay activos enviados a revisión.</p>}
      {assets.map((a) => {
        const myDocs = ((docs as AssetDoc[]) ?? []).filter((d) => d.asset_id === a.id);
        const myInsp = ((insp as Inspection[]) ?? []).filter((i) => i.asset_id === a.id);
        const open = myInsp.find((i) => i.status === "requested" || i.status === "assigned");
        return (
          <article key={a.id} className="card p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold">{a.title}</h2>
                <p className="text-sm text-muted">Propietario: {name(a.owner_id)} · {[a.brand, a.model, a.year].filter(Boolean).join(" · ")} · Serie: {a.serial_number ?? "—"} · {a.location_city} · {CONDITION_LABEL[a.condition]}</p>
              </div>
              <span className="rounded-full bg-brand-soft px-3 py-1 text-xs font-bold text-brand">{ASSET_STATUS[a.status]}{a.inspection_required ? " · exige inspección" : ""}</span>
            </div>
            <ul className="mt-3 divide-y divide-line text-sm">
              {myDocs.map((d) => (
                <li key={d.id} className="flex justify-between gap-3 py-2"><span><strong>{ASSET_DOC_LABEL[d.kind]}</strong> · <span className="text-muted">{d.file_name}</span></span>
                  <SignedLink path={d.storage_path} bucket="asset-documents" /></li>
              ))}
              {myDocs.length === 0 && <li className="py-2 text-muted">Sin documentos.</li>}
            </ul>

            <div className="mt-4 rounded-lg border border-line p-4 text-sm">
              <h3 className="font-bold">Inspección</h3>
              <ul className="mt-2 grid gap-1.5">
                {myInsp.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span className="font-semibold">{INSPECTION_STATUS[i.status]}</span>
                    {i.inspector_id && <span className="text-muted">Inspector: {name(i.inspector_id)}</span>}
                    {i.scheduled_at && <span className="text-muted">Programada: {dateTime(i.scheduled_at)}</span>}
                    {i.result && <span>Resultado: <strong>{INSPECTION_RESULT[i.result]}</strong></span>}
                    {i.report_path && <SignedLink path={i.report_path} bucket="inspection-reports" label="Informe PDF" />}
                    {i.report_sha256 && <span className="break-all font-mono text-xs text-muted">SHA-256 {i.report_sha256}</span>}
                  </li>
                ))}
                {myInsp.length === 0 && <li className="text-muted">Sin inspecciones.</li>}
              </ul>
              {a.status === "submitted" && (
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <form action={setInspectionRequired.bind(null, a.id, !a.inspection_required)}>
                    <button className="btn-ghost !min-h-9">{a.inspection_required ? "Ya no exigir inspección" : "Exigir inspección para aprobar"}</button></form>
                </div>
              )}
              {!open && (a.status === "submitted" || a.status === "approved") && (
                <form action={requestInspection.bind(null, a.id)} className="mt-3"><button className="btn-ghost !min-h-9">Solicitar inspección</button></form>
              )}
              {open && (
                <form action={assignInspector} className="mt-3 flex flex-wrap items-end gap-3">
                  <input type="hidden" name="inspection_id" value={open.id} />
                  <div><label className="label" htmlFor={`i-${open.id}`}>Inspector</label>
                    <select id={`i-${open.id}`} name="inspector_id" className="field !min-h-9" required defaultValue={open.inspector_id ?? ""}>
                      <option value="" disabled>Elige…</option>
                      {(inspectors ?? []).filter((p) => p.id !== a.owner_id).map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
                    </select></div>
                  <div><label className="label" htmlFor={`d-${open.id}`}>Fecha programada</label><input id={`d-${open.id}`} name="scheduled_at" type="datetime-local" className="field !min-h-9" /></div>
                  <button className="btn-primary !min-h-9">{open.inspector_id ? "Reasignar" : "Asignar"}</button>
                  <button formAction={cancelInspection.bind(null, open.id)} formNoValidate className="btn-danger !min-h-9">Cancelar inspección</button>
                </form>
              )}
            </div>
            {a.status === "submitted" && <ReviewAssetForm id={a.id} />}
          </article>
        );
      })}
    </div>
  );
}
