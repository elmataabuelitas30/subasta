import { GoogleMap } from "./GoogleMap";
import { ACCURACY_LABEL, directionsUrl } from "@/lib/maps";
import type { PublicGeo } from "@/lib/types";

/** «Ubicación» de la ficha: mapa, ciudad, departamento, dirección (solo si el vendedor eligió exacta) y «Cómo llegar». */
export function LocationSection({ geo, title }: { geo: PublicGeo; title: string }) {
  return (
    <section aria-labelledby="ubicacion">
      <h2 id="ubicacion" className="text-lg font-bold">Ubicación</h2>
      <div className="card mt-2 grid gap-4 p-4">
        <GoogleMap label={`Mapa de ${title}`} className="h-72 sm:h-80" points={[{ id: "a", lat: geo.lat, lng: geo.lng, accuracy: geo.accuracy, label: title }]} />
        <div className="grid gap-1 text-sm">
          <p><strong>{geo.city}</strong>{geo.department ? `, ${geo.department}` : ""}</p>
          {geo.address && <p className="text-muted">{geo.address}</p>}
          <p className="text-muted">{ACCURACY_LABEL[geo.accuracy]}.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a className="btn-primary" href={directionsUrl(geo.lat, geo.lng)} target="_blank" rel="noopener noreferrer">Cómo llegar</a>
          <a className="btn-ghost" href={`/mapa?center=${geo.lat.toFixed(4)},${geo.lng.toFixed(4)}&r=50`}>Ver equipos cercanos</a>
        </div>
        {geo.accuracy !== "exact" && <p className="text-xs text-muted">«Cómo llegar» te lleva a {geo.accuracy === "approximate" ? "la zona aproximada" : "el centro de la ciudad"}, no al sitio exacto, porque así lo decidió el vendedor.</p>}
      </div>
    </section>
  );
}
