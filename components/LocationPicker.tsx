"use client";
import { useMemo, useState } from "react";
import { GoogleMap } from "./GoogleMap";
import { MAPS_KEY } from "@/lib/maps";
import type { Accuracy, Place } from "@/lib/types";

export type LocationValue = { placeId: number | null; lat: number | null; lng: number | null; privacy: Accuracy; detail: string };

const PRIVACY: { v: Accuracy; t: string; d: string }[] = [
  { v: "exact", t: "Mostrar ubicación exacta", d: "Los compradores ven el punto en el mapa y la dirección que escribas. Úsalo solo si es un sitio comercial o de patio abierto al público." },
  { v: "approximate", t: "Mostrar una ubicación aproximada", d: "Se muestra una zona de unos 3 km alrededor, sin dirección. El punto real queda privado." },
  { v: "city", t: "Mostrar únicamente la ciudad", d: "Solo se ve la ciudad y el departamento. No se publica ningún punto ni dirección." },
];

/**
 * Selector de ubicación del activo. Emite campos ocultos (place_id, lat, lng, location_privacy) y location_detail dentro del formulario.
 * Las coordenadas exactas nunca se publican salvo que el vendedor elija «exacta»; el servidor aplica la privacidad.
 */
export function LocationPicker({ places, initial, idPrefix = "loc" }: { places: Place[]; initial?: Partial<LocationValue>; idPrefix?: string }) {
  const [placeId, setPlaceId] = useState<number | null>(initial?.placeId ?? null);
  const [lat, setLat] = useState<string>(initial?.lat != null ? String(initial.lat) : "");
  const [lng, setLng] = useState<string>(initial?.lng != null ? String(initial.lng) : "");
  const [privacy, setPrivacy] = useState<Accuracy>(initial?.privacy ?? "city");
  const [detail, setDetail] = useState(initial?.detail ?? "");
  const [geoMsg, setGeoMsg] = useState("");

  const place = places.find((p) => p.id === placeId) ?? null;
  const [dept, setDept] = useState(place?.department ?? "");
  const departments = useMemo(() => [...new Set(places.map((p) => p.department))], [places]);
  const cities = places.filter((p) => p.department === dept);
  const nLat = lat.trim() === "" ? null : Number(lat.replace(",", "."));
  const nLng = lng.trim() === "" ? null : Number(lng.replace(",", "."));
  const validPoint = nLat != null && nLng != null && Number.isFinite(nLat) && Number.isFinite(nLng) && nLat >= -4.3 && nLat <= 13.5 && nLng >= -82 && nLng <= -66.8;
  const needsPoint = privacy !== "city";

  function pick(la: number, ln: number) { setLat(la.toFixed(6)); setLng(ln.toFixed(6)); setGeoMsg(""); }
  function locate() {
    setGeoMsg("");
    if (!navigator.geolocation) return setGeoMsg("Tu navegador no permite obtener la ubicación.");
    navigator.geolocation.getCurrentPosition(
      (p) => pick(p.coords.latitude, p.coords.longitude),
      () => setGeoMsg("No pudimos obtener tu ubicación. Marca el punto en el mapa o escribe las coordenadas."),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  return (
    <div className="grid gap-5 sm:col-span-2">
      <input type="hidden" name="place_id" value={placeId ?? ""} />
      <input type="hidden" name="lat" value={validPoint ? String(nLat) : ""} />
      <input type="hidden" name="lng" value={validPoint ? String(nLng) : ""} />
      <input type="hidden" name="location_privacy" value={privacy} />

      <div className="grid gap-5 sm:grid-cols-2">
        <div><label className="label" htmlFor={`${idPrefix}-dept`}>Departamento</label>
          <select id={`${idPrefix}-dept`} className="field" required value={dept} onChange={(e) => { setDept(e.target.value); setPlaceId(null); }}>
            <option value="" disabled>Elige el departamento</option>
            {departments.map((d) => <option key={d} value={d}>{d}</option>)}
          </select></div>
        <div><label className="label" htmlFor={`${idPrefix}-city`}>Ciudad</label>
          <select id={`${idPrefix}-city`} className="field" required disabled={!dept} value={placeId ?? ""} onChange={(e) => setPlaceId(e.target.value ? Number(e.target.value) : null)}>
            <option value="" disabled>{dept ? "Elige la ciudad" : "Primero el departamento"}</option>
            {cities.map((c) => <option key={c.id} value={c.id}>{c.city}</option>)}
          </select>
          <p className="mt-1 text-xs text-muted">¿Tu ciudad no aparece? Elige la más cercana y marca el punto real en el mapa.</p></div>
      </div>

      <fieldset>
        <legend className="label">¿Qué ubicación ven los compradores?</legend>
        <div className="grid gap-2">
          {PRIVACY.map((o) => (
            <label key={o.v} className={`flex cursor-pointer gap-3 rounded-lg border p-3 text-sm ${privacy === o.v ? "border-brand bg-brand-soft" : "border-line"}`}>
              <input type="radio" name={`${idPrefix}-privacy`} className="mt-1" checked={privacy === o.v} onChange={() => setPrivacy(o.v)} />
              <span><strong className="block">{o.t}</strong><span className="text-muted">{o.d}</span></span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-3">
        <p className="label">{needsPoint ? "Punto del equipo en el mapa" : "Punto del equipo (opcional, privado)"}</p>
        {!needsPoint && <p className="-mt-2 text-xs text-muted">Solo lo ven tú, el administrador y el inspector asignado; sirve para coordinar la inspección.</p>}
        {MAPS_KEY && place ? (
          <GoogleMap label="Mapa para marcar la ubicación del equipo" className="h-72" center={{ lat: place.lat, lng: place.lng }} zoom={12}
            points={validPoint ? [{ id: "p", lat: nLat!, lng: nLng!, accuracy: "exact" }] : []} fit={false} onPick={pick} />
        ) : (
          <p className="rounded-lg bg-surface px-3 py-2 text-sm text-muted">
            {!place ? "Elige primero la ciudad para marcar el punto." : "El mapa para marcar el punto se activa al configurar la clave de Google Maps. Mientras tanto escribe las coordenadas o usa tu ubicación actual."}
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
          <div><label className="label" htmlFor={`${idPrefix}-lat`}>Latitud</label>
            <input id={`${idPrefix}-lat`} className="field" inputMode="decimal" placeholder="Ej. 6.244200" value={lat} onChange={(e) => setLat(e.target.value)} /></div>
          <div><label className="label" htmlFor={`${idPrefix}-lng`}>Longitud</label>
            <input id={`${idPrefix}-lng`} className="field" inputMode="decimal" placeholder="Ej. -75.581200" value={lng} onChange={(e) => setLng(e.target.value)} /></div>
          <div className="flex items-end gap-2">
            <button type="button" className="btn-ghost h-11" onClick={locate}>Usar mi ubicación</button>
            {place && <button type="button" className="btn-ghost h-11" onClick={() => pick(place.lat, place.lng)}>Centro de la ciudad</button>}
          </div>
        </div>
        {geoMsg && <p role="alert" className="text-sm text-hot">{geoMsg}</p>}
        {(lat || lng) && !validPoint && <p role="alert" className="text-sm text-hot">Las coordenadas deben ser números dentro de Colombia.</p>}
        {needsPoint && !validPoint && <p className="text-sm text-muted">Para mostrar la ubicación {privacy === "exact" ? "exacta" : "aproximada"} marca el punto del equipo.</p>}
      </div>

      <div>
        <label className="label" htmlFor="location_detail">{privacy === "exact" ? "Dirección (se mostrará al público)" : "Referencia privada (no se muestra al público)"}</label>
        <input id="location_detail" name="location_detail" className="field" maxLength={200} value={detail} onChange={(e) => setDetail(e.target.value)} />
        {privacy === "exact" && <p className="mt-1 text-xs text-muted">No escribas domicilios particulares: se publicará tal cual.</p>}
      </div>
    </div>
  );
}
