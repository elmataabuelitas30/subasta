"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { OsmMap } from "./OsmMap";
import { Countdown } from "./Countdown";
import { money } from "@/lib/format";
import { ACCURACY_LABEL, directionsUrl } from "@/lib/maps";
import type { Category, MapAuction, Place } from "@/lib/types";

type Center = { lat: number; lng: number; label: string };
const RADII = [10, 25, 50, 100, 250, 500];

export function MapExplorer({ places, categories, initialCenter, initialRadius }: {
  places: Place[]; categories: Category[]; initialCenter: Center | null; initialRadius: number | null;
}) {
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [department, setDepartment] = useState("");
  const [city, setCity] = useState("");
  const [center, setCenter] = useState<Center | null>(initialCenter);
  const [radius, setRadius] = useState<number | null>(initialRadius ?? (initialCenter ? 50 : null));
  const [placeText, setPlaceText] = useState(initialCenter?.label ?? "");
  const [selected, setSelected] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [geoMsg, setGeoMsg] = useState("");
  const [result, setResult] = useState<{ key: string; rows: MapAuction[]; error?: boolean }>({ key: "", rows: [] });

  const departments = useMemo(() => [...new Set(places.map((p) => p.department))], [places]);
  const cities = places.filter((p) => !department || p.department === department);
  const params = useMemo(() => ({
    p_lat: center?.lat ?? null, p_lng: center?.lng ?? null, p_radius_km: center ? radius : null,
    p_department: department || null, p_city: city || null, p_category: category || null, p_q: q.trim() || null, p_limit: 200,
  }), [center, radius, department, city, category, q]);
  const key = JSON.stringify(params);

  useEffect(() => {
    let dead = false;
    const t = setTimeout(async () => {
      const { data, error } = await createClient().rpc("map_auctions", params);
      if (!dead) setResult({ key, rows: error ? [] : ((data as MapAuction[]) ?? []).map((r) => ({ ...r, price: Number(r.price) })), error: !!error });
    }, 250);
    return () => { dead = true; clearTimeout(t); };
  }, [key, params]);

  const loading = result.key !== key;
  const rows = result.rows;
  const sel = rows.find((r) => r.id === selected) ?? null;

  function searchPlace(text: string) {
    setPlaceText(text);
    const m = places.find((p) => `${p.city}, ${p.department}`.toLowerCase() === text.trim().toLowerCase());
    if (m) { setCenter({ lat: m.lat, lng: m.lng, label: `${m.city}, ${m.department}` }); setRadius((r) => r ?? 50); setSelected(null); }
    else if (!text.trim()) { setCenter(null); setRadius(null); }
  }
  function locate() {
    setGeoMsg("");
    if (!navigator.geolocation) return setGeoMsg("Tu navegador no permite obtener la ubicación.");
    navigator.geolocation.getCurrentPosition(
      (p) => { setCenter({ lat: p.coords.latitude, lng: p.coords.longitude, label: "Mi ubicación" }); setPlaceText("Mi ubicación"); setRadius((r) => r ?? 50); },
      () => setGeoMsg("No pudimos obtener tu ubicación. Elige una ciudad en el buscador."),
      { timeout: 10000 },
    );
  }
  function clearAll() { setQ(""); setCategory(""); setDepartment(""); setCity(""); setCenter(null); setRadius(null); setPlaceText(""); setSelected(null); }

  const filters = (
    <form className="grid gap-4" onSubmit={(e) => e.preventDefault()} aria-label="Filtros del mapa">
      <div>
        <label className="label" htmlFor="m-place">Buscar una ubicación</label>
        <input id="m-place" className="field" list="m-places" placeholder="Ciudad, departamento" value={placeText} onChange={(e) => searchPlace(e.target.value)} autoComplete="off" />
        <datalist id="m-places">{places.map((p) => <option key={p.id} value={`${p.city}, ${p.department}`} />)}</datalist>
        <button type="button" className="btn-ghost mt-2 w-full" onClick={locate}>Usar mi ubicación</button>
        {geoMsg && <p role="alert" className="mt-1 text-xs text-hot">{geoMsg}</p>}
      </div>
      <div>
        <label className="label" htmlFor="m-radius">Radio de distancia</label>
        <select id="m-radius" className="field" disabled={!center} value={radius ?? ""} onChange={(e) => setRadius(e.target.value ? Number(e.target.value) : null)}>
          <option value="">{center ? "Sin límite" : "Elige antes una ubicación"}</option>
          {RADII.map((r) => <option key={r} value={r}>{r} km</option>)}
        </select>
      </div>
      <div><label className="label" htmlFor="m-q">Palabra clave</label>
        <input id="m-q" className="field" placeholder="Excavadora, montacargas…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <div><label className="label" htmlFor="m-cat">Categoría</label>
        <select id="m-cat" className="field" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">Todas</option>{categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</select></div>
      <div><label className="label" htmlFor="m-dep">Departamento</label>
        <select id="m-dep" className="field" value={department} onChange={(e) => { setDepartment(e.target.value); setCity(""); }}>
          <option value="">Todos</option>{departments.map((d) => <option key={d} value={d}>{d}</option>)}</select></div>
      <div><label className="label" htmlFor="m-city">Ciudad</label>
        <select id="m-city" className="field" value={city} onChange={(e) => setCity(e.target.value)}>
          <option value="">Todas</option>{cities.map((c) => <option key={c.id} value={c.city}>{c.city}</option>)}</select></div>
      <button type="button" className="btn-ghost" onClick={clearAll}>Quitar filtros</button>
    </form>
  );

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
      <aside className="card h-fit p-4 lg:sticky lg:top-20">
        <button type="button" className="flex w-full items-center justify-between font-semibold lg:hidden" aria-expanded={showFilters} onClick={() => setShowFilters((v) => !v)}>
          Filtros <span aria-hidden>{showFilters ? "▲" : "▼"}</span>
        </button>
        <div className={`${showFilters ? "mt-4 block" : "hidden"} lg:mt-0 lg:block`}>
          <h2 className="mb-3 hidden text-lg font-bold lg:block">Filtros</h2>
          {filters}
        </div>
      </aside>

      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
        <div className="relative">
          <OsmMap label="Mapa de maquinaria publicada" className="h-[55vh] min-h-72 lg:h-[62vh]"
            points={rows.map((r) => ({ id: r.id, lat: r.lat, lng: r.lng, accuracy: r.accuracy, label: r.title }))}
            selectedId={selected} onSelect={setSelected} center={center ?? undefined} radiusKm={center ? radius : null} zoom={6} fit={!center} />
          {sel && (
            <article className="absolute bottom-3 left-3 right-3 z-10 flex gap-3 rounded-xl border border-line bg-paper p-3 shadow-lg sm:right-auto sm:w-96" aria-label="Equipo seleccionado">
              <div className="h-20 w-24 shrink-0 overflow-hidden rounded-lg bg-surface">
                {sel.image ? <img src={sel.image} alt={sel.title} className="h-full w-full object-cover" /> : <span className="flex h-full items-center justify-center text-xs text-muted">Sin foto</span>}
              </div>
              <div className="min-w-0 flex-1 text-sm">
                <p className="truncate font-semibold">{sel.title}</p>
                <p className="font-bold text-brand">{money(sel.price)}</p>
                <p className="truncate text-xs text-muted">{sel.city}{sel.department ? `, ${sel.department}` : ""}{sel.distance_km != null ? ` · a ${Math.round(sel.distance_km)} km` : ""}</p>
                <div className="mt-1 flex gap-3">
                  <Link href={`/subasta/${sel.id}`} className="font-semibold text-brand hover:underline">Ver publicación</Link>
                  <a href={directionsUrl(sel.lat, sel.lng)} target="_blank" rel="noopener noreferrer" className="text-muted hover:text-brand">Cómo llegar</a>
                </div>
              </div>
              <button type="button" aria-label="Cerrar tarjeta" className="absolute right-2 top-1 text-muted" onClick={() => setSelected(null)}>✕</button>
            </article>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-sm" aria-live="polite">
          <p className="text-muted">
            {loading ? "Buscando…" : result.error ? "No se pudo consultar el mapa." : `${rows.length} ${rows.length === 1 ? "equipo" : "equipos"}${center ? ` ${radius ? `a ${radius} km de` : "desde"} ${center.label}` : " con ubicación publicada"}`}
          </p>
          <p className="flex flex-wrap gap-3 text-xs text-muted">
            <span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-full" style={{ background: "#2447d6" }} />Exacta</span>
            <span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-full" style={{ background: "#d97706" }} />Aproximada</span>
            <span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-full" style={{ background: "#64748b" }} />Solo ciudad</span>
          </p>
        </div>

        {!loading && !rows.length && !result.error && <p className="card p-6 text-center text-muted">Ningún equipo coincide. Prueba con un radio mayor o quita filtros.</p>}
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((r) => (
            <li key={r.id}>
              <button type="button" onClick={() => setSelected(r.id)} aria-pressed={r.id === selected}
                className={`card flex w-full gap-3 p-3 text-left hover:border-brand ${r.id === selected ? "border-brand ring-1 ring-brand" : ""}`}>
                <span className="h-16 w-20 shrink-0 overflow-hidden rounded-md bg-surface">
                  {r.image ? <img src={r.image} alt="" className="h-full w-full object-cover" /> : <span className="flex h-full items-center justify-center text-[11px] text-muted">Sin foto</span>}
                </span>
                <span className="min-w-0 text-sm">
                  <strong className="block truncate">{r.title}</strong>
                  <span className="block font-semibold text-brand">{money(r.price)}</span>
                  <span className="block truncate text-xs text-muted">{r.city}{r.distance_km != null ? ` · ${Math.round(r.distance_km)} km` : ""} · {r.accuracy === "exact" ? "exacta" : r.accuracy === "approximate" ? "aproximada" : "ciudad"}</span>
                  <span className="block text-xs text-muted">{r.status === "scheduled" ? "Próxima" : <>Cierra en <Countdown endsAt={r.ends_at} /></>}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted">{ACCURACY_LABEL.approximate}. Cada vendedor decide qué ubicación publica; las aproximadas se dibujan con un círculo de unos 3 km.</p>
      </div>
    </div>
  );
}
