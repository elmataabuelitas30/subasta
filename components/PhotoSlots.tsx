"use client";
import { useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { CategoryIcon } from "./CategoryIcon";

const OK = ["image/jpeg", "image/png", "image/webp"];
const MAX = 10; // límite de la base de datos para los activos

type Kind = "cover" | "front" | "back" | "side" | "cabin" | "engine" | "gauge" | "plate" | "panel" | "tool" | "detail" | "inside";
type Slot = { label: string; kind: Kind };

/** Fotos guiadas por categoría: el vendedor ve qué ángulos conviene mostrar para ese tipo de equipo. */
const SLOTS: Record<string, Slot[]> = {
  "maquinaria-pesada": [
    { label: "Portada", kind: "cover" }, { label: "Frente", kind: "front" }, { label: "Parte de atrás", kind: "back" }, { label: "Lado izquierdo", kind: "side" },
    { label: "Lado derecho", kind: "side" }, { label: "Cabina", kind: "cabin" }, { label: "Motor", kind: "engine" }, { label: "Brazo o implemento", kind: "tool" },
    { label: "Horómetro", kind: "gauge" }, { label: "Detalles", kind: "detail" },
  ],
  "vehiculos-carga": [
    { label: "Portada", kind: "cover" }, { label: "Frente", kind: "front" }, { label: "Parte de atrás", kind: "back" }, { label: "Lado izquierdo", kind: "side" },
    { label: "Lado derecho", kind: "side" }, { label: "Cabina", kind: "cabin" }, { label: "Motor", kind: "engine" }, { label: "Carrocería o platón", kind: "inside" },
    { label: "Tablero y kilometraje", kind: "gauge" }, { label: "Detalles", kind: "detail" },
  ],
  "generacion-energia": [
    { label: "Portada", kind: "cover" }, { label: "Frente", kind: "front" }, { label: "Parte de atrás", kind: "back" }, { label: "Lateral", kind: "side" },
    { label: "Placa de datos", kind: "plate" }, { label: "Tablero de control", kind: "panel" }, { label: "Motor", kind: "engine" }, { label: "Horómetro", kind: "gauge" },
    { label: "Conexiones", kind: "inside" }, { label: "Detalles", kind: "detail" },
  ],
  "equipos-industriales": [
    { label: "Portada", kind: "cover" }, { label: "Frente", kind: "front" }, { label: "Parte de atrás", kind: "back" }, { label: "Lateral", kind: "side" },
    { label: "Placa de datos", kind: "plate" }, { label: "Panel de control", kind: "panel" }, { label: "Partes internas", kind: "inside" }, { label: "Detalles", kind: "detail" },
  ],
  "equipos-construccion": [
    { label: "Portada", kind: "cover" }, { label: "Frente", kind: "front" }, { label: "Parte de atrás", kind: "back" }, { label: "Lateral", kind: "side" },
    { label: "Placa de datos", kind: "plate" }, { label: "Accesorios", kind: "tool" }, { label: "Detalles", kind: "detail" },
  ],
  "herramientas-taller": [
    { label: "Portada", kind: "cover" }, { label: "Vista completa", kind: "side" }, { label: "Placa o marca", kind: "plate" }, { label: "Accesorios", kind: "tool" },
    { label: "Estuche o empaque", kind: "inside" }, { label: "Detalles", kind: "detail" },
  ],
};
const DEFAULT: Slot[] = [
  { label: "Portada", kind: "cover" }, { label: "Frente", kind: "front" }, { label: "Parte de atrás", kind: "back" }, { label: "Lateral", kind: "side" },
  { label: "Placa o serie", kind: "plate" }, { label: "Detalles", kind: "detail" },
];

/** Siluetas de línea (propias) para cada ángulo. */
const ART: Record<Kind, React.ReactNode> = {
  cover: <><path d="M6 40h52M10 40V30l6-10h26l8 10v10" /><circle cx="20" cy="42" r="5" /><circle cx="46" cy="42" r="5" /><path d="M16 30h34" /></>,
  front: <><rect x="14" y="14" width="36" height="28" rx="4" /><path d="M18 34h8M38 34h8M22 14l4-6h12l4 6" /><circle cx="20" cy="46" r="3" /><circle cx="44" cy="46" r="3" /></>,
  back: <><rect x="14" y="14" width="36" height="28" rx="4" /><path d="M18 22h8M38 22h8M14 32h36" /><circle cx="20" cy="46" r="3" /><circle cx="44" cy="46" r="3" /></>,
  side: <><path d="M6 40h52M8 40V32l8-10h22l12 10v8" /><circle cx="18" cy="42" r="5" /><circle cx="46" cy="42" r="5" /><path d="M24 22v10" /></>,
  cabin: <><path d="M10 44V22a6 6 0 0 1 6-6h32a6 6 0 0 1 6 6v22z" /><path d="M20 44V30h24v14M26 30l3-8h6l3 8" /></>,
  engine: <><rect x="14" y="20" width="36" height="22" rx="3" /><path d="M22 20v-5h8v5M38 20v-5h6v5M14 30H8M50 30h6M24 42v6M40 42v6" /><circle cx="32" cy="31" r="5" /></>,
  gauge: <><path d="M10 44a22 22 0 1 1 44 0" /><path d="M32 44l10-14M14 44h4M46 44h4M32 22v4" /></>,
  plate: <><rect x="10" y="18" width="44" height="28" rx="3" /><path d="M18 28h28M18 35h20M18 42h12" /></>,
  panel: <><rect x="12" y="12" width="40" height="40" rx="3" /><circle cx="24" cy="26" r="5" /><circle cx="40" cy="26" r="5" /><path d="M20 42h24" /></>,
  tool: <><path d="M12 48 34 26M30 14a10 10 0 0 0 12 12l8 8-6 6-8-8A10 10 0 0 1 30 14z" /></>,
  detail: <><circle cx="28" cy="28" r="14" /><path d="m38 38 14 14M22 28h12M28 22v12" /></>,
  inside: <><path d="M8 24l24-10 24 10v24H8z" /><path d="M8 24l24 10 24-10M32 34v14" /></>,
};
function Art({ kind, category }: { kind: Kind; category: string }) {
  // La vista general (portada y lados) usa el icono propio de la categoría: excavadora, camión, generador…
  if (kind === "cover" || kind === "side") return <CategoryIcon slug={category} className="h-14 w-14" />;
  return <svg aria-hidden viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-14 w-14">{ART[kind]}</svg>;
}

export function PhotoSlots({ userId, bucket = "auction-images", category, urls, onChange }: {
  userId: string; bucket?: "auction-images"; category: string; urls: string[]; onChange: (u: string[]) => void;
}) {
  const slotsDef = SLOTS[category] ?? DEFAULT;
  const [slots, setSlots] = useState<(string | null)[]>(() => Array.from({ length: MAX }, (_, i) => urls[i] ?? null));
  const [busy, setBusy] = useState<number | null>(null);
  const [err, setErr] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const target = useRef<number | "many">(0);

  function commit(next: (string | null)[]) { setSlots(next); onChange(next.filter(Boolean) as string[]); }

  async function upload(file: File): Promise<string | null> {
    if (!OK.includes(file.type)) { setErr("Solo JPG, PNG o WebP."); return null; }
    if (file.size > 5 * 1024 * 1024) { setErr("Cada foto debe pesar menos de 5 MB."); return null; }
    const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const path = `${userId}/${crypto.randomUUID()}.${ext}`;
    const sb = createClient();
    const { error } = await sb.storage.from(bucket).upload(path, file, { contentType: file.type });
    if (error) { setErr("No se pudo subir una de las fotos."); return null; }
    return sb.storage.from(bucket).getPublicUrl(path).data.publicUrl;
  }

  async function pick(files: FileList | null) {
    if (!files?.length) return;
    setErr("");
    const next = [...slots];
    if (target.current === "many") {
      for (const f of Array.from(files)) {
        const i = next.findIndex((s, k) => s === null && k < Math.max(slotsDef.length, 1));
        const j = i === -1 ? next.findIndex((s) => s === null) : i;
        if (j === -1) { setErr(`Máximo ${MAX} fotos.`); break; }
        setBusy(j);
        const u = await upload(f);
        if (u) next[j] = u;
        commit([...next]);
      }
    } else {
      const j = target.current;
      setBusy(j);
      const u = await upload(files[0]);
      if (u) next[j] = u;
      commit(next);
    }
    setBusy(null);
    if (input.current) input.current.value = "";
  }
  function open(i: number | "many") { target.current = i; if (input.current) { input.current.multiple = i === "many"; input.current.click(); } }
  function remove(i: number) { const n = [...slots]; n[i] = null; commit(n); }

  const filled = slots.filter(Boolean).length;
  // Tarjetas: las guiadas de la categoría + cualquier foto ya subida fuera de esas casillas
  const tiles = slots.map((u, i) => ({ i, u, def: slotsDef[i] })).filter((t) => t.def || t.u);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">{filled} de {MAX} fotos. La primera (<strong className="text-ink">Portada</strong>) es la que se ve en el catálogo; las demás ayudan a que confíen en tu equipo.</p>
        <button type="button" className="btn-ghost !py-1.5 text-sm" disabled={busy !== null || filled >= MAX} onClick={() => open("many")}>Subir varias a la vez</button>
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {tiles.map(({ i, u, def }) => {
          const label = def?.label ?? "Foto adicional";
          return (
            <li key={i} className="relative">
              {u ? (
                <div className="group relative aspect-[4/3] overflow-hidden rounded-xl border border-line bg-surface">
                  <img src={u} alt={label} className="h-full w-full object-cover" />
                  <span className="absolute left-2 top-2 rounded-md bg-black/65 px-2 py-0.5 text-xs font-semibold text-white">{label}</span>
                  <div className="absolute inset-x-0 bottom-0 flex justify-end gap-1 bg-gradient-to-t from-black/70 to-transparent p-2">
                    <button type="button" onClick={() => open(i)} className="rounded-md bg-white/90 px-2 py-1 text-xs font-semibold text-slate-900 hover:bg-white">Cambiar</button>
                    <button type="button" aria-label={`Quitar foto: ${label}`} onClick={() => remove(i)} className="rounded-md bg-white/90 px-2 py-1 text-xs font-semibold text-red-600 hover:bg-white">Quitar</button>
                  </div>
                </div>
              ) : (
                <button type="button" disabled={busy !== null} onClick={() => open(i)} aria-label={`Subir foto: ${label}`}
                  className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-line px-2 text-center text-muted transition hover:-translate-y-0.5 hover:border-brand hover:bg-brand-soft hover:text-brand disabled:opacity-50 motion-reduce:hover:translate-y-0">
                  {busy === i ? <span className="text-sm font-semibold">Subiendo…</span> : (
                    <>
                      <Art kind={def.kind} category={category} />
                      <span className="text-sm font-semibold text-brand">{label}</span>
                      <span className="text-xs">{i === 0 ? "Obligatoria" : "+ Agregar"}</span>
                    </>
                  )}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <input ref={input} type="file" accept={OK.join(",")} className="sr-only" aria-label="Elegir fotos" onChange={(e) => pick(e.target.files)} />
      {err && <p role="alert" className="mt-2 text-sm font-medium text-hot">{err}</p>}
      <p className="mt-3 text-xs text-muted">JPG, PNG o WebP de hasta 5 MB. Las siluetas son solo una guía: sube fotos reales de tu equipo.</p>
    </div>
  );
}
