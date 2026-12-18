"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { updateAssetLocation } from "@/app/actions/assets";
import { LocationPicker } from "./LocationPicker";
import type { Asset, Place } from "@/lib/types";

/** Permite al vendedor corregir dónde está el equipo aunque el activo ya esté aprobado. */
export function AssetLocationEditor({ asset, places }: { asset: Asset; places: Place[] }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ e?: string; ok?: string }>({});
  const [pending, start] = useTransition();
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const g = (k: string) => String(f.get(k) ?? "");
    start(async () => {
      setMsg({});
      const r = await updateAssetLocation(asset.id, { place_id: g("place_id"), lat: g("lat"), lng: g("lng"), location_privacy: g("location_privacy"), location_detail: g("location_detail") });
      if (r?.error) setMsg({ e: r.error }); else { setMsg({ ok: r?.ok }); router.refresh(); }
    });
  }
  return (
    <form onSubmit={submit} className="card grid gap-5 p-6" noValidate>
      <h2 className="text-lg font-bold">Ubicación del equipo</h2>
      <p className="-mt-3 text-sm text-muted">Puedes actualizarla cuando cambie de sitio. Cada cambio queda registrado (sin las coordenadas) en la auditoría.</p>
      {msg.e && <p role="alert" className="rounded-lg border border-hot/20 bg-red-50 px-4 py-3 text-sm font-medium text-hot">{msg.e}</p>}
      {msg.ok && <p role="status" className="rounded-lg bg-green-50 px-4 py-3 text-sm font-medium text-ok">{msg.ok}</p>}
      <LocationPicker places={places} idPrefix="edit" initial={{ placeId: asset.place_id, lat: asset.lat, lng: asset.lng, privacy: asset.location_privacy, detail: asset.location_detail ?? "" }} />
      <div><button className="btn-primary" disabled={pending}>{pending ? "Guardando…" : "Actualizar ubicación"}</button></div>
    </form>
  );
}
