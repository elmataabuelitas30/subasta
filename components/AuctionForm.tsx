"use client";
import { useState, useTransition } from "react";
import { createAuction } from "@/app/actions/auctions";
import { ImageUploader } from "./ImageUploader";
import { DraftBanner, StepHeader, StepNav, useSteps } from "./Steps";
import { useFormDraft } from "@/lib/useFormDraft";
import type { Category } from "@/lib/types";

const pad = (n: number) => String(n).padStart(2, "0");
const local = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

type AssetLite = { id: string; title: string; description: string; category: string; images: string[] };

export function AuctionForm({ userId, categories, asset }: { userId: string; categories: Category[]; asset?: AssetLite }) {
  const [images, setImages] = useState<string[]>(asset?.images ?? []);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const now = new Date();
  const { step, last, setForm, form, next, back, shouldSubmit, labels } = useSteps(asset ? ["Activo y precios", "Fechas y reglas"] : ["Producto", "Precios", "Fechas y reglas"]);
  const draft = useFormDraft(asset ? `subasta-${asset.id}` : "subasta", form);

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!shouldSubmit()) return;
    const f = new FormData(e.currentTarget);
    const num = (k: string) => Number(String(f.get(k) ?? "").replace(/[^\d.]/g, ""));
    const reserve = String(f.get("reserve") ?? "").trim();
    const startsRaw = String(f.get("starts_at") ?? "");
    start(async () => {
      setError("");
      const res = await createAuction({
        title: asset?.title ?? String(f.get("title") ?? ""), description: asset?.description ?? String(f.get("description") ?? ""),
        category: asset?.category ?? String(f.get("category") ?? ""), images, asset_id: asset?.id ?? null,
        start_price: num("start_price"), reserve_price: reserve ? num("reserve") : null, min_increment: num("min_increment"),
        extension_seconds: Number(f.get("extension_seconds") ?? 120), award_mode: String(f.get("award_mode") ?? "automatic") === "conditional" ? "conditional" : "automatic",
        starts_at: new Date(startsRaw || Date.now()).toISOString(),
        ends_at: new Date(String(f.get("ends_at") ?? "")).toISOString(),
      });
      if (res?.error) { setError(res.error); window.scrollTo({ top: 0, behavior: "smooth" }); } else draft.clear();
    });
  }

  return (
    <form ref={setForm} onSubmit={submit} className="grid gap-6" noValidate>
      <DraftBanner restored={draft.restored} onDiscard={draft.discard} />
      <StepHeader labels={labels} step={step} />
      {error && <p role="alert" className="rounded-lg border border-hot/20 bg-red-50 px-4 py-3 text-sm font-medium text-hot">{error}</p>}
      {asset ? (
        <section data-step="0" hidden={step !== 0} className="card grid gap-2 p-5">
          <h2 className="text-lg font-semibold">Activo a subastar</h2>
          <p className="font-semibold">{asset.title}</p>
          <p className="line-clamp-3 text-sm text-muted">{asset.description}</p>
          <p className="text-xs text-muted">Los datos y las fotos salen del activo aprobado y no se pueden cambiar aquí.</p>
        </section>
      ) : (
      <section data-step="0" hidden={step !== 0} className="grid gap-5">
        <h2 className="text-lg font-semibold">Producto</h2>
        <div><label className="label" htmlFor="title">Nombre del producto</label><input id="title" name="title" className="field" required minLength={4} maxLength={120} /></div>
        <div><label className="label" htmlFor="category">Categoría</label>
          <select id="category" name="category" className="field" required defaultValue="">
            <option value="" disabled>Elige una categoría</option>
            {categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
          </select></div>
        <div><label className="label" htmlFor="description">Descripción detallada</label>
          <textarea id="description" name="description" className="field min-h-32 py-3" required minLength={10} maxLength={5000} /></div>
        <div><span className="label">Fotografías (hasta 6)</span><ImageUploader userId={userId} bucket="auction-images" urls={images} onChange={setImages} /></div>
      </section>
      )}
      <section data-step={asset ? 0 : 1} hidden={step !== (asset ? 0 : 1)} className="grid gap-5 sm:grid-cols-3">
        <h2 className="text-lg font-semibold sm:col-span-3">Precios</h2>
        <div><label className="label" htmlFor="start_price">Precio inicial (COP)</label><input id="start_price" name="start_price" inputMode="numeric" className="field" required /></div>
        <div><label className="label" htmlFor="reserve">Precio de reserva (opcional)</label><input id="reserve" name="reserve" inputMode="numeric" className="field" aria-describedby="rs" />
          <p id="rs" className="mt-1 text-xs text-muted">Si no se alcanza, no hay venta.</p></div>
        <div><label className="label" htmlFor="min_increment">Incremento mínimo (COP)</label><input id="min_increment" name="min_increment" inputMode="numeric" className="field" required defaultValue="10000" /></div>
      </section>
      <div data-step={asset ? 1 : 2} hidden={step !== (asset ? 1 : 2)} className="grid gap-8">
      <section className="grid gap-5 sm:grid-cols-2">
        <h2 className="text-lg font-semibold sm:col-span-2">Fechas</h2>
        <div><label className="label" htmlFor="starts_at">Inicio</label><input id="starts_at" name="starts_at" type="datetime-local" className="field" defaultValue={local(now)} required /></div>
        <div><label className="label" htmlFor="ends_at">Finalización</label><input id="ends_at" name="ends_at" type="datetime-local" className="field" defaultValue={local(new Date(now.getTime() + 3 * 86400e3))} required /></div>
        <p className="text-xs text-muted sm:col-span-2">Duración entre 5 minutos y 30 días.</p>
      </section>
      <section className="grid gap-5 sm:grid-cols-2">
        <h2 className="text-lg font-semibold sm:col-span-2">Reglas de cierre</h2>
        <div><label className="label" htmlFor="extension_seconds">Extensión por puja de último momento</label>
          <select id="extension_seconds" name="extension_seconds" className="field" defaultValue="120">
            {([[30, "30 segundos"], [60, "1 minuto"], [120, "2 minutos"], [300, "5 minutos"], [600, "10 minutos"], [1800, "30 minutos"]] as [number, string][]).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <p className="mt-1 text-xs text-muted">Si alguien puja dentro de este margen antes del cierre, el cierre se extiende ese mismo tiempo (máximo 50 veces).</p></div>
        <div><label className="label" htmlFor="award_mode">Si no se alcanza el precio de reserva</label>
          <select id="award_mode" name="award_mode" className="field" defaultValue="automatic">
            <option value="automatic">No hay venta</option>
            <option value="conditional">Decido yo si acepto la mejor oferta (48 horas)</option>
          </select>
          <p className="mt-1 text-xs text-muted">Solo aplica si definiste un precio de reserva.</p></div>
      </section>
      </div>
      <StepNav step={step} last={last} onBack={back} onNext={next} pending={pending} submitLabel="Publicar subasta" />
    </form>
  );
}
