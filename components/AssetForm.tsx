"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveAsset, submitAsset, deleteAsset, deleteAssetDocument } from "@/app/actions/assets";
import { ImageUploader } from "./ImageUploader";
import { ConfirmButton } from "./ConfirmButton";
import { DraftBanner, StepHeader, StepNav, useSteps } from "./Steps";
import { useFormDraft } from "@/lib/useFormDraft";
import { SignedLink } from "./KycUploader";
import { createClient } from "@/lib/supabase/client";
import { ASSET_DOC_LABEL, CONDITION_LABEL } from "@/lib/legal";
import type { Asset, AssetDoc, Category } from "@/lib/types";

export function AssetForm({ userId, categories, asset }: { userId: string; categories: Category[]; asset?: Asset }) {
  const router = useRouter();
  const [cat, setCat] = useState(asset?.category ?? "");
  const [images, setImages] = useState<string[]>(asset?.images ?? []);
  const [msg, setMsg] = useState<{ e?: string; ok?: string }>({});
  const [pending, start] = useTransition();
  const specs = categories.find((c) => c.slug === cat)?.specs ?? [];
  const { step, last, setForm, form, next, back, shouldSubmit, labels } = useSteps(["Identificación", "Ficha y ubicación", "Fotografías"]);
  const draft = useFormDraft(asset ? `activo-${asset.id}` : "activo-nuevo", form);

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!shouldSubmit()) return;
    const f = new FormData(e.currentTarget);
    const g = (k: string) => String(f.get(k) ?? "");
    const sp: Record<string, string> = {};
    for (const s of specs) sp[s.key] = g(`spec_${s.key}`);
    start(async () => {
      setMsg({});
      const r = await saveAsset(asset?.id ?? null, {
        category: cat, title: g("title"), description: g("description"), brand: g("brand"), model: g("model"), year: g("year"),
        serial_number: g("serial_number"), condition: g("condition"), location_city: g("location_city"), location_detail: g("location_detail"),
        specs: sp, images,
      });
      if (r?.error) { setMsg({ e: r.error }); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
      draft.clear();
      if (!asset && r?.id) router.push(`/panel/activos/${r.id}`); else { setMsg({ ok: "Cambios guardados." }); router.refresh(); }
    });
  }

  return (
    <form ref={setForm} onSubmit={submit} className="grid gap-6" noValidate>
      <DraftBanner restored={draft.restored} onDiscard={draft.discard} />
      <StepHeader labels={labels} step={step} />
      {msg.e && <p role="alert" className="rounded-lg border border-hot/20 bg-red-50 px-4 py-3 text-sm font-medium text-hot">{msg.e}</p>}
      {msg.ok && <p role="status" className="rounded-lg bg-green-50 px-4 py-3 text-sm font-medium text-ok">{msg.ok}</p>}
      <section data-step="0" hidden={step !== 0} className="grid gap-5 sm:grid-cols-2">
        <h2 className="text-lg font-semibold sm:col-span-2">Identificación del activo</h2>
        <div className="sm:col-span-2"><label className="label" htmlFor="title">Nombre del activo</label>
          <input id="title" name="title" className="field" required minLength={4} maxLength={120} defaultValue={asset?.title} /></div>
        <div className="sm:col-span-2"><label className="label" htmlFor="category">Categoría</label>
          <select id="category" className="field" required value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="" disabled>Elige una categoría</option>
            {categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
          </select></div>
        <div><label className="label" htmlFor="brand">Marca</label><input id="brand" name="brand" className="field" defaultValue={asset?.brand ?? ""} /></div>
        <div><label className="label" htmlFor="model">Modelo</label><input id="model" name="model" className="field" defaultValue={asset?.model ?? ""} /></div>
        <div><label className="label" htmlFor="year">Año</label><input id="year" name="year" inputMode="numeric" className="field" defaultValue={asset?.year ?? ""} /></div>
        <div><label className="label" htmlFor="serial_number">Número de serie / placa</label>
          <input id="serial_number" name="serial_number" className="field" defaultValue={asset?.serial_number ?? ""} /></div>
        <div className="sm:col-span-2"><label className="label" htmlFor="condition">Estado</label>
          <select id="condition" name="condition" className="field" required defaultValue={asset?.condition ?? ""}>
            <option value="" disabled>Elige el estado</option>
            {Object.entries(CONDITION_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select></div>
        <div className="sm:col-span-2"><label className="label" htmlFor="description">Descripción</label>
          <textarea id="description" name="description" className="field min-h-28 py-3" required minLength={10} maxLength={5000} defaultValue={asset?.description} /></div>
      </section>

      <div data-step="1" hidden={step !== 1} className="grid gap-8">
      {specs.length > 0 && (
        <section className="grid gap-5 sm:grid-cols-2">
          <h2 className="text-lg font-semibold sm:col-span-2">Ficha técnica</h2>
          {specs.map((s) => (
            <div key={s.key}><label className="label" htmlFor={`spec_${s.key}`}>{s.label}{s.unit ? ` (${s.unit})` : ""}</label>
              <input id={`spec_${s.key}`} name={`spec_${s.key}`} className="field" inputMode={s.type === "number" ? "decimal" : undefined} defaultValue={String(asset?.specs?.[s.key] ?? "")} /></div>
          ))}
        </section>
      )}

      <section className="grid gap-5 sm:grid-cols-2">
        <h2 className="text-lg font-semibold sm:col-span-2">Ubicación</h2>
        <div><label className="label" htmlFor="location_city">Ciudad</label><input id="location_city" name="location_city" className="field" required defaultValue={asset?.location_city} /></div>
        <div><label className="label" htmlFor="location_detail">Dirección o referencia (opcional)</label><input id="location_detail" name="location_detail" className="field" defaultValue={asset?.location_detail ?? ""} /></div>
      </section>
      </div>

      <section data-step="2" hidden={step !== 2} className="grid gap-3">
        <h2 className="text-lg font-semibold">Fotografías</h2>
        <ImageUploader userId={userId} bucket="auction-images" urls={images} onChange={setImages} />
      </section>
      <StepNav step={step} last={last} onBack={back} onNext={next} pending={pending} submitLabel={asset ? "Guardar cambios" : "Crear activo"} />
    </form>
  );
}

export function AssetDocs({ userId, assetId, docs, canEdit }: { userId: string; assetId: string; docs: AssetDoc[]; canEdit: boolean }) {
  const router = useRouter();
  const [kind, setKind] = useState("propiedad");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();

  async function upload(file: File | undefined) {
    if (!file) return;
    setErr("");
    if (!["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(file.type)) return setErr("Sube un PDF o una imagen.");
    if (file.size > 15 * 1024 * 1024) return setErr("El archivo debe pesar menos de 15 MB.");
    setBusy(true);
    const sb = createClient();
    const path = `${userId}/${assetId}/${crypto.randomUUID()}-${file.name.replace(/[^\w.-]+/g, "_").slice(-80)}`;
    const up = await sb.storage.from("asset-documents").upload(path, file, { contentType: file.type });
    if (up.error) { setBusy(false); return setErr("No se pudo subir el archivo."); }
    const ins = await sb.from("asset_documents").insert({ asset_id: assetId, kind, storage_path: path, file_name: file.name.slice(0, 120) });
    setBusy(false);
    if (ins.error) { await sb.storage.from("asset-documents").remove([path]); return setErr("No se pudo registrar el documento."); }
    router.refresh();
  }

  return (
    <section className="card grid gap-4 p-6">
      <h2 className="text-lg font-semibold">Documentos</h2>
      <p className="text-sm text-muted">Obligatorio: al menos un documento que acredite la propiedad (tarjeta de propiedad, factura, contrato). Son privados: solo los ven tú, los administradores y el inspector asignado.</p>
      {canEdit && (
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-56 flex-1"><label className="label" htmlFor="dkind">Tipo</label>
            <select id="dkind" className="field" value={kind} onChange={(e) => setKind(e.target.value)}>
              {Object.entries(ASSET_DOC_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select></div>
          <label className="btn-primary cursor-pointer">{busy ? "Subiendo…" : "Subir archivo"}
            <input type="file" className="sr-only" accept="application/pdf,image/*" disabled={busy} onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} /></label>
        </div>
      )}
      {err && <p role="alert" className="text-sm font-medium text-hot">{err}</p>}
      <ul className="divide-y divide-line text-sm">
        {docs.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
            <span><strong>{ASSET_DOC_LABEL[d.kind] ?? d.kind}</strong> · <span className="text-muted">{d.file_name}</span></span>
            <span className="flex items-center gap-4">
              <SignedLink path={d.storage_path} bucket="asset-documents" />
              {canEdit && <button className="text-hot hover:underline" disabled={pending} onClick={() => start(async () => { await deleteAssetDocument(d.id, d.storage_path); router.refresh(); })}>Quitar</button>}
            </span>
          </li>
        ))}
        {docs.length === 0 && <li className="py-2.5 text-muted">Aún no hay documentos.</li>}
      </ul>
    </section>
  );
}

export function AssetActions({ assetId, status, canSubmit }: { assetId: string; status: string; canSubmit: boolean }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ e?: string; ok?: string }>({});
  const [pending, start] = useTransition();
  if (status !== "draft" && status !== "rejected") return null;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button className="btn-primary" disabled={pending || !canSubmit} onClick={() => start(async () => {
        const r = await submitAsset(assetId); setMsg({ e: r?.error, ok: r?.ok }); router.refresh();
      })}>{status === "rejected" ? "Volver a enviar a revisión" : "Enviar a revisión"}</button>
      {status === "draft" && <ConfirmButton className="btn-danger" label="Eliminar" confirmText="¿Eliminar este activo?" disabled={pending} onConfirm={() => start(async () => { const r = await deleteAsset(assetId); if (r?.error) setMsg({ e: r.error }); else router.push("/panel/activos"); })} />}
      {!canSubmit && <span className="text-sm text-muted">Sube el documento de propiedad y al menos una foto para enviar.</span>}
      {msg.e && <span role="alert" className="text-sm font-medium text-hot">{msg.e}</span>}
      {msg.ok && <span role="status" className="text-sm font-medium text-ok">{msg.ok}</span>}
    </div>
  );
}
