"use client";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
import type * as Leaflet from "leaflet";
import type { Accuracy } from "@/lib/types";

export type MapPoint = { id: string; lat: number; lng: number; accuracy: Accuracy; label?: string };

const COLORS: Record<Accuracy, string> = { exact: "#2447d6", approximate: "#d97706", city: "#64748b" };
function pinHtml(accuracy: Accuracy, selected: boolean) {
  const c = selected ? "#dc2626" : COLORS[accuracy];
  const fill = accuracy === "city" ? "white" : c;
  const dot = accuracy === "city" ? c : "white";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="34" height="44" viewBox="0 0 34 44"><path d="M17 43C17 43 3 27 3 16a14 14 0 0 1 28 0c0 11-14 27-14 27z" fill="${fill}" stroke="${c}" stroke-width="3"/><circle cx="17" cy="16" r="6" fill="${dot}"/></svg>`;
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
 * Mapa interactivo gratuito (OpenStreetMap + Leaflet): zoom, desplazamiento, marcadores propios y círculos.
 * No requiere clave ni cuenta. Solo dibuja los puntos que recibe (nunca marcadores de demostración).
 */
export function OsmMap({ points = [], selectedId, onSelect, center, zoom = 6, fit = true, radiusKm, onPick, className = "h-96", label }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const L = useRef<typeof Leaflet | null>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const layer = useRef<Leaflet.LayerGroup | null>(null);
  const search = useRef<Leaflet.Circle | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const cb = useRef({ onSelect, onPick });
  useEffect(() => { cb.current = { onSelect, onPick }; });

  useEffect(() => {
    let dead = false;
    import("leaflet").then((mod) => {
      if (dead || !el.current) return;
      const lf = (mod as unknown as { default?: typeof Leaflet }).default ?? mod;
      L.current = lf;
      const m = lf.map(el.current, { center: center ? [center.lat, center.lng] : [4.57, -74.3], zoom, minZoom: 4, worldCopyJump: false, scrollWheelZoom: false });
      lf.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">Colaboradores de OpenStreetMap</a>',
      }).addTo(m);
      layer.current = lf.layerGroup().addTo(m);
      m.on("click", (e: Leaflet.LeafletMouseEvent) => {
        if (cb.current.onPick) cb.current.onPick(e.latlng.lat, e.latlng.lng); else cb.current.onSelect?.(null);
      });
      // La rueda hace zoom solo tras tocar el mapa, para no atrapar el desplazamiento de la página.
      m.on("focus click", () => m.scrollWheelZoom.enable());
      m.on("blur mouseout", () => m.scrollWheelZoom.disable());
      map.current = m;
      setState("ready");
    }).catch(() => { if (!dead) setState("error"); });
    return () => { dead = true; map.current?.remove(); map.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Marcadores
  useEffect(() => {
    const m = map.current, lf = L.current, g = layer.current;
    if (state !== "ready" || !m || !lf || !g) return;
    g.clearLayers();
    const pts: Leaflet.LatLngExpression[] = [];
    for (const p of points) {
      const sel = p.id === selectedId;
      const icon = lf.divIcon({ className: "", html: pinHtml(p.accuracy, sel), iconSize: sel ? [40, 52] : [34, 44], iconAnchor: sel ? [20, 52] : [17, 44] });
      const mk = lf.marker([p.lat, p.lng], { icon, title: p.label, alt: p.label, draggable: !!onPick, zIndexOffset: sel ? 1000 : 0, keyboard: true });
      mk.on("click", () => cb.current.onSelect?.(p.id));
      if (onPick) mk.on("dragend", () => { const q = mk.getLatLng(); cb.current.onPick?.(q.lat, q.lng); });
      mk.addTo(g);
      if (p.accuracy === "approximate") lf.circle([p.lat, p.lng], { radius: 3000, color: COLORS.approximate, weight: 1, opacity: 0.7, fillColor: COLORS.approximate, fillOpacity: 0.12, interactive: false }).addTo(g);
      pts.push([p.lat, p.lng]);
    }
    if (fit && pts.length) {
      if (pts.length === 1) m.setView(pts[0], points[0].accuracy === "exact" ? 15 : points[0].accuracy === "approximate" ? 13 : 11);
      else m.fitBounds(lf.latLngBounds(pts), { padding: [48, 48] });
    }
  }, [state, points, selectedId, fit, onPick]);

  // Centro y círculo de búsqueda
  useEffect(() => {
    const m = map.current, lf = L.current;
    if (state !== "ready" || !m || !lf) return;
    search.current?.remove(); search.current = null;
    if (center && radiusKm) {
      search.current = lf.circle([center.lat, center.lng], { radius: radiusKm * 1000, color: "#2447d6", weight: 1, opacity: 0.8, fillColor: "#2447d6", fillOpacity: 0.06, interactive: false }).addTo(m);
      m.fitBounds(search.current.getBounds(), { padding: [24, 24] });
    } else if (center && !points.length) m.setView([center.lat, center.lng], zoom);
  }, [state, center, radiusKm, zoom, points.length]);

  if (state === "error") {
    return (
      <div role="status" className={`flex items-center justify-center rounded-xl border border-dashed border-line bg-surface p-6 text-center text-sm text-muted ${className}`}>
        <div><p className="font-semibold text-ink">No se pudo cargar el mapa</p><p className="mt-1">Revisa tu conexión e inténtalo de nuevo.</p></div>
      </div>
    );
  }
  return <div ref={el} role="application" aria-label={label} className={`z-0 overflow-hidden rounded-xl border border-line bg-surface ${className}`} />;
}
