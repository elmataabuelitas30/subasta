import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAccess } from "@/lib/access";
import { InspectionForm } from "@/components/InspectionForm";
import { SignedLink } from "@/components/KycUploader";
import { ASSET_DOC_LABEL, CONDITION_LABEL, DEFAULT_CHECKLIST, INSPECTION_RESULT } from "@/lib/legal";
import type { Asset, AssetDoc, Inspection } from "@/lib/types";

export const metadata: Metadata = { title: "Inspección" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const me = await getAccess();
  if (!me || !me.roles.includes("inspector")) notFound();
  const sb = await createClient();
  const { data: i } = await sb.from("inspections").select("*").eq("id", id).eq("inspector_id", me.userId).maybeSingle();
  if (!i) notFound();
  const insp = i as Inspection;
  const [{ data: a }, { data: docs }] = await Promise.all([
    sb.from("assets").select("*").eq("id", insp.asset_id).single(),
    sb.from("asset_documents").select("*").eq("asset_id", insp.asset_id),
  ]);
  const asset = a as Asset;
  return (
    <div className="container-x grid max-w-3xl gap-6 py-10">
      <h1 className="text-3xl font-bold">{asset.title}</h1>
      <dl className="card grid gap-2 p-5 text-sm sm:grid-cols-2">
        {[["Marca / modelo", [asset.brand, asset.model].filter(Boolean).join(" ") || "—"], ["Año", asset.year ?? "—"], ["Serie / placa", asset.serial_number ?? "—"],
          ["Estado declarado", CONDITION_LABEL[asset.condition]], ["Ubicación", `${asset.location_city}${asset.location_detail ? ", " + asset.location_detail : ""}`]]
          .map(([k, v]) => <div key={String(k)}><dt className="text-muted">{k}</dt><dd className="font-semibold">{String(v)}</dd></div>)}
        <div className="sm:col-span-2"><dt className="text-muted">Descripción declarada</dt><dd className="whitespace-pre-line">{asset.description}</dd></div>
        {Object.keys(asset.specs ?? {}).length > 0 && <div className="sm:col-span-2"><dt className="text-muted">Ficha técnica declarada</dt><dd>{Object.entries(asset.specs).map(([k, v]) => `${k}: ${v}`).join(" · ")}</dd></div>}
      </dl>
      <section className="card p-5 text-sm"><h2 className="mb-2 font-bold">Documentos del propietario</h2>
        {((docs as AssetDoc[]) ?? []).map((d) => <p key={d.id} className="flex justify-between py-1"><span>{ASSET_DOC_LABEL[d.kind]} · <span className="text-muted">{d.file_name}</span></span><SignedLink path={d.storage_path} bucket="asset-documents" /></p>)}</section>
      {insp.status === "assigned" ? <InspectionForm id={insp.id} initial={DEFAULT_CHECKLIST} /> : (
        <section className="card p-5 text-sm">
          <h2 className="mb-2 text-lg font-bold">Inspección {insp.status === "completed" ? "completada" : "cerrada"}</h2>
          {insp.result && <p>Resultado: <strong>{INSPECTION_RESULT[insp.result]}</strong></p>}
          {insp.report_path && <p className="mt-2"><SignedLink path={insp.report_path} bucket="inspection-reports" label="Ver informe PDF" /></p>}
          {insp.report_sha256 && <p className="mt-2 break-all font-mono text-xs text-muted">SHA-256: {insp.report_sha256}</p>}
        </section>
      )}
    </div>
  );
}
