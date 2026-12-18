/** Clave pública de Google Maps (se restringe por dominio en Google Cloud; no es un secreto). */
export const MAPS_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? "";

/** Abre Google Maps con la ruta hacia el punto (URL oficial de Maps URLs; no requiere clave). */
export const directionsUrl = (lat: number, lng: number) =>
  `https://www.google.com/maps/dir/?api=1&destination=${lat.toFixed(6)},${lng.toFixed(6)}`;

/** Vista de Google Maps incrustada sin clave (solo para mostrar un punto cuando aún no hay clave de la API). */
export const embedUrl = (lat: number, lng: number, zoom: number) =>
  `https://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}&z=${zoom}&hl=es&output=embed`;

export const ACCURACY_LABEL = {
  exact: "Ubicación exacta",
  approximate: "Ubicación aproximada (a unos 1–3 km)",
  city: "Solo la ciudad: el vendedor no publica el punto",
} as const;

/** Distancia en km entre dos puntos (haversine). */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = (x: number) => (x * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}
