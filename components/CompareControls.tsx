"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

const KEY = "ingeserve-compare";
const EVT = "ingeserve-compare-change";
const MAX = 3;
const read = (): string[] => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, MAX) : []; } catch { return []; } };
const write = (ids: string[]) => { try { localStorage.setItem(KEY, JSON.stringify(ids)); } catch {} window.dispatchEvent(new Event(EVT)); };

function useIds() {
  const [ids, setIds] = useState<string[]>([]);
  useEffect(() => { const s = () => setIds(read()); const t = setTimeout(s, 0); window.addEventListener(EVT, s); window.addEventListener("storage", s); return () => { clearTimeout(t); window.removeEventListener(EVT, s); window.removeEventListener("storage", s); }; }, []);
  return ids;
}

/** Botón discreto «Comparar»: hasta tres equipos. La lista es solo del dispositivo (no es un dato personal). */
export function CompareToggle({ id }: { id: string }) {
  const ids = useIds();
  const on = ids.includes(id);
  const full = !on && ids.length >= MAX;
  return (
    <button type="button" className="btn-ghost w-full" aria-pressed={on} disabled={full} title={full ? "Máximo 3 equipos: quita uno para agregar otro" : undefined}
      onClick={() => write(on ? ids.filter((x) => x !== id) : [...ids, id])}>
      {on ? "✓ En comparación" : "Comparar"}
    </button>
  );
}

/** Barra flotante: aparece solo cuando hay equipos seleccionados. */
export function CompareBar() {
  const ids = useIds();
  if (!ids.length) return null;
  return (
    <div role="region" aria-label="Comparador" className="fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl border border-line bg-paper px-4 py-3 text-sm shadow-lg">
      <span><strong>{ids.length}</strong> {ids.length === 1 ? "equipo" : "equipos"} para comparar <span className="text-muted">(máx. 3)</span></span>
      <span className="flex items-center gap-2">
        <button type="button" className="text-muted hover:text-ink" onClick={() => write([])}>Limpiar</button>
        {ids.length >= 2 ? <Link href={`/comparar?ids=${ids.join(",")}`} className="btn-accent !min-h-9">Comparar</Link> : <span className="text-xs text-muted">Agrega otro</span>}
      </span>
    </div>
  );
}
