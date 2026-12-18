"use client";
import { useEffect, useRef, useState } from "react";
import { MAPS_KEY, embedUrl } from "@/lib/maps";
import type { Accuracy } from "@/lib/types";

export type MapPoint = { id: string; lat: number; lng: number; accuracy: Accuracy; label?: string };

let loader: Promise<void> | null = null;
function loadGoogle(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("ssr"));
  if (typeof window.google?.maps?.importLibrary === "function") return Promise.resolve();
  if (!loader) {
    loader = new Promise<void>((resolve, reject) => {
      const w = window as unknown as Record<string, unknown>;
      w.__gmReady = () => resolve();
      const s = document.createElement("script");
      s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(MAPS_KEY)}&callback=__gmReady&loading=async&v=weekly&language=es&region=CO`;
      s.async = true;
      s.onerror = () => { loader = null; reject(new Error("No se pudo cargar Google Maps.")); };
      document.head.appendChild(s);
    });
  }
  return loader;
}

const COLORS: Record<Accuracy, string> = { exact: "#2447d6", approximate: "#d97706", city: "#64748b" };
function pinIcon(accuracy: Accuracy, selected: boolean) {
  const c = selected ? "#dc2626" : COLORS[accuracy];
  const dash = accuracy === "city" ? 'fill="white"' : `fill="${c}"`;
  const inner = accuracy === "city" ? `<circle cx="17" cy="16" r="6" fill="${c}"/>` : '<circle cx="17" cy="16" r="6" fill="white"/>';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="34" height="44" viewBox="0 0 34 44"><path d="M17 43C17 43 3 27 3 16a14 14 0 0 1 28 0c0 11-14 27-14 27z" ${dash} stroke="${c}" stroke-width="3"/>${inner}</svg>`;
  return { url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`, scaledSize: new google.maps.Size(selected ? 40 : 34, selected ? 52 : 44), anchor: new google.maps.Point(selected ? 20 : 17, selected ? 52 : 44) };
}

type Props = {
  points?: MapPoint[]; selectedId?: string | null; onSelect?: (id: string | null) => void;
  center?: { lat: number; lng: number }; zoom?: number; fit?: boolean;
  /** Círculo de búsqueda (km) alrededor de `center`. */
  radiusKm?: number | null;
  /** Modo selector: un clic coloca/mueve el marcador (para que el vendedor marque el equipo). */
  onPick?: (lat: number, lng: number) => void;
  className?: string; label: string;
};

/**
 * Mapa de Google interactivo (zoom, desplazamiento, marcadores propios). Si no hay clave de la API:
 *  - con un solo punto muestra la vista de Google Maps incrustada;
 *  - con varios, avisa que falta configurar la clave (no dibuja marcadores de demostración).
 */
export function GoogleMap({ points = [], selectedId, onSelect, center, zoom = 6, fit = true, radiusKm, onPick, className = "h-96", label }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<google.maps.Map | null>(null);
  const objs = useRef<(google.maps.Marker | google.maps.Circle)[]>([]);
  const circle = useRef<google.maps.Circle | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">(MAPS_KEY ? "loading" : "error");
  const [err, setErr] = useState(MAPS_KEY ? "" : "nokey");
  const cb = useRef({ onSelect, onPick });
  useEffect(() => { cb.current = { onSelect, onPick }; });

  // Carga e inicialización (una sola vez)
  useEffect(() => {
    if (!MAPS_KEY) return;
    let dead = false;
    (window as unknown as Record<string, unknown>).gm_authFailure = () => { if (!dead) { setState("error"); setErr("auth"); } };
    loadGoogle().then(async () => {
      if (dead || !el.current) return;
      const { Map } = (await google.maps.importLibrary("maps")) as google.maps.MapsLibrary;
      await google.maps.importLibrary("marker");
      if (dead || !el.current) return;
      map.current = new Map(el.current, {
        center: center ?? { lat: 4.57, lng: -74.3 }, zoom, mapTypeControl: false, streetViewControl: false, fullscreenControl: true,
        gestureHandling: "cooperative", clickableIcons: false,
      });
      map.current.addListener("click", (e: google.maps.MapMouseEvent) => {
        if (cb.current.onPick && e.latLng) cb.current.onPick(e.latLng.lat(), e.latLng.lng());
        else cb.current.onSelect?.(null);
      });
      setState("ready");
    }).catch((e: Error) => { if (!dead) { setState("error"); setErr(e.message); } });
    return () => { dead = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Marcadores
  useEffect(() => {
    const m = map.current;
    if (state !== "ready" || !m) return;
    objs.current.forEach((o) => o.setMap(null)); objs.current = [];
    const bounds = new google.maps.LatLngBounds();
    for (const p of points) {
      const pos = { lat: p.lat, lng: p.lng };
      const sel = p.id === selectedId;
      const mk = new google.maps.Marker({ position: pos, map: m, title: p.label, icon: pinIcon(p.accuracy, sel), zIndex: sel ? 10 : 1, draggable: !!onPick });
      mk.addListener("click", () => cb.current.onSelect?.(p.id));
      if (onPick) mk.addListener("dragend", () => { const q = mk.getPosition(); if (q) cb.current.onPick?.(q.lat(), q.lng()); });
      objs.current.push(mk);
      if (p.accuracy === "approximate") objs.current.push(new google.maps.Circle({ map: m, center: pos, radius: 3000, strokeColor: COLORS.approximate, strokeOpacity: 0.7, strokeWeight: 1, fillColor: COLORS.approximate, fillOpacity: 0.12, clickable: false }));
      bounds.extend(pos);
    }
    if (fit && points.length) {
      if (points.length === 1) { m.setCenter(bounds.getCenter()); m.setZoom(points[0].accuracy === "exact" ? 15 : points[0].accuracy === "approximate" ? 13 : 11); }
      else m.fitBounds(bounds, 48);
    }
  }, [state, points, selectedId, fit, onPick]);

  // Centro y círculo de búsqueda
  useEffect(() => {
    const m = map.current;
    if (state !== "ready" || !m) return;
    circle.current?.setMap(null); circle.current = null;
    if (center && radiusKm) {
      circle.current = new google.maps.Circle({ map: m, center, radius: radiusKm * 1000, strokeColor: "#2447d6", strokeOpacity: 0.8, strokeWeight: 1, fillColor: "#2447d6", fillOpacity: 0.06, clickable: false });
      const b = circle.current.getBounds(); if (b) m.fitBounds(b, 24);
    } else if (center && !points.length) { m.setCenter(center); m.setZoom(zoom); }
  }, [state, center, radiusKm, zoom, points.length]);

  if (!MAPS_KEY || state === "error") {
    if (points.length === 1 && !err.startsWith("auth")) {
      const p = points[0];
      return (
        <div className={`overflow-hidden rounded-xl border border-line ${className}`}>
          <iframe title={label} src={embedUrl(p.lat, p.lng, p.accuracy === "exact" ? 15 : p.accuracy === "approximate" ? 13 : 11)} className="h-full w-full border-0"
            loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen />
        </div>
      );
    }
    return (
      <div role="status" className={`flex items-center justify-center rounded-xl border border-dashed border-line bg-surface p-6 text-center text-sm text-muted ${className}`}>
        <div className="max-w-sm">
          <p className="font-semibold text-ink">{err === "auth" ? "Google rechazó la clave del mapa" : !MAPS_KEY ? "El mapa interactivo aún no está activado" : "No se pudo cargar el mapa"}</p>
          <p className="mt-1">
            {err === "auth" ? "Revisa en Google Cloud que la clave tenga habilitada «Maps JavaScript API» y permita este dominio."
              : !MAPS_KEY ? "Falta configurar NEXT_PUBLIC_GOOGLE_MAPS_API_KEY. Mientras tanto puedes usar los filtros y la lista de resultados."
              : "Revisa tu conexión e inténtalo de nuevo."}
          </p>
        </div>
      </div>
    );
  }
  return <div ref={el} role="application" aria-label={label} className={`overflow-hidden rounded-xl border border-line bg-surface ${className}`} />;
}
