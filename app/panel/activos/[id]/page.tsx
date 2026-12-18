import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAccess } from "@/lib/access";
import { getCategories, getPlaces } from "@/lib/queries";
import { AssetActions, AssetDocs, AssetForm } from "@/components/AssetForm";
import { AssetLocationEditor } from "@/components/AssetLocationEditor";
import { SignedLink } from "@/components/KycUploader";
import { ASSET_STATUS, INSPECTION_RESULT, INSPECTION_STATUS } from "@/lib/legal";
import { dateTime } from "@/lib/format";
import type { Asset, AssetDoc, Inspection } from "@/lib/types";
import Link from "next/link";

export const metadata: Metadata = { title: "Activo" };
type Props = { params: Promise<{ id: string }> };

export default async function Page({ params }: Props) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [me, categories, places] = await Promise.all([getAccess(), getCategories(), getPlaces()]);
  if (!me) return null;
  const sb = await createClient();
  const { data: a } = await sb.from("assets").select("*").eq("id", id).eq("owner_id", me.userId).maybeSingle();
  if (!a) notFound();
  const asset = a as Asset;
  const [{ data: docs }, { data: insp }, { data: auction }] = await Promise.all([
    sb.from("asset_documents").select("*").eq("asset_id", id).order("created_at"),
    sb.from("inspections").select("*").eq("asset_id", id).order("created_at", { ascending: false }),
    sb.from("auctions").select("id,status").eq("asset_id", id).in("status", ["scheduled", "active"]).maybeSingle(),
  ]);
  const editable = asset.status === "draft" || asset.status === "rejected";
  const list = (docs as AssetDoc[]) ?? [];
  const canSubmit = list.some((d) => d.kind === "propiedad") && asset.images.length > 0;
  // Si no está cargada la categoría (inactiva), igual mostramos el activo.
  const cats = categories.some((c) => c.slug === asset.category) ? categories : [...categories, { slug: asset.category, name: asset.category, sort: 999 }];

  return (
    <div className="grid max-w-3xl gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-bold">{asset.title}</h2>
        <span className="rounded-full bg-brand-soft px-3 py-1 text-xs font-bold text-brand">{ASSET_STATUS[asset.status]}</span>
      </div>
      {asset.status === "rejected" && asset.review_notes && <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-hot"><strong>Motivo del rechazo:</strong> {asset.review_notes}</p>}
      {asset.status === "submitted" && <p className="rounded-lg bg-brand-soft px-4 py-3 text-sm text-brand">En revisión. {asset.inspection_required ? "Se exige inspección antes de aprobarlo. " : ""}No puedes editarlo mientras tanto.</p>}
      {asset.status === "approved" && (
        <div className="rounded-lg bg-green-50 px-4 py-3 text-sm text-ok">
          Aprobado. {auction ? <Link className="font-semibold underline" href={`/subasta/${auction.id}`}>Ver su subasta</Link> : <Link className="font-semibold underline" href={`/vender?asset=${asset.id}`}>Crear la subasta</Link>}
        </div>
      )}
      {editable ? <AssetForm userId={me.userId} categories={cats} asset={asset} places={places} /> : (
        <dl className="card grid gap-2 p-6 text-sm sm:grid-cols-2">
          {[["Categoría", asset.category], ["Marca / modelo", [asset.brand, asset.model].filter(Boolean).join(" ") || "—"], ["Año", asset.year ?? "—"],
            ["Serie / placa", asset.serial_number ?? "—"], ["Ubicación", asset.location_city]].map(([k, v]) => <div key={String(k)}><dt className="text-muted">{k}</dt><dd className="font-semibold">{String(v)}</dd></div>)}
          <div className="sm:col-span-2"><dt className="text-muted">Descripción</dt><dd className="whitespace-pre-line">{asset.description}</dd></div>
        </dl>
      )}
      {asset.status === "approved" && <AssetLocationEditor asset={asset} places={places} />}
      <AssetDocs userId={me.userId} assetId={asset.id} docs={list} canEdit={editable} />
      <AssetActions assetId={asset.id} status={asset.status} canSubmit={canSubmit} />

      {(insp as Inspection[] | null)?.length ? (
        <section className="card p-6">
          <h2 className="mb-3 text-lg font-bold">Inspecciones</h2>
          <ul className="divide-y divide-line text-sm">
            {(insp as Inspection[]).map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                <span><strong>{INSPECTION_STATUS[i.status]}</strong>{i.result && <> · {INSPECTION_RESULT[i.result]}</>}
                  <span className="block text-muted">{i.completed_at ? `Completada ${dateTime(i.completed_at)}` : i.scheduled_at ? `Programada ${dateTime(i.scheduled_at)}` : `Solicitada ${dateTime(i.created_at)}`}</span></span>
                {i.report_path && <SignedLink path={i.report_path} bucket="inspection-reports" label="Ver informe PDF" />}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
