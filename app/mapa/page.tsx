import type { Metadata } from "next";
import { getCategories, getPlaces } from "@/lib/queries";
import { MapExplorer } from "@/components/MapExplorer";

export const metadata: Metadata = { title: "Explorar en el mapa", description: "Encuentra maquinaria publicada según dónde está ubicada." };

type SP = Record<string, string | undefined>;

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const [places, categories] = await Promise.all([getPlaces(), getCategories()]);
  // ?center=lat,lng&r=km  (por ejemplo, desde «Ver equipos cercanos» en una ficha)
  const m = /^(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/.exec(sp.center ?? "");
  const lat = m ? Number(m[1]) : NaN, lng = m ? Number(m[2]) : NaN;
  const ok = m && lat >= -4.3 && lat <= 13.5 && lng >= -82 && lng <= -66.8;
  const r = Number(sp.r);
  return (
    <div className="container-x py-8">
      <h1 className="text-3xl font-bold">Explorar en el mapa</h1>
      <p className="mb-6 mt-1 text-muted">Encuentra maquinaria según dónde está y conoce la ubicación antes de pujar o solicitar una inspección.</p>
      <MapExplorer places={places} categories={categories}
        initialCenter={ok ? { lat, lng, label: "Ubicación elegida" } : null} initialRadius={ok && [10, 25, 50, 100, 250, 500].includes(r) ? r : null} />
    </div>
  );
}
