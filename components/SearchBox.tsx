"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Sug = { key: string; label: string; hint: string; href: string };
type Data = { cats: { slug: string; name: string }[]; items: { id: string; title: string; category: string }[] };

let cache: Promise<Data> | null = null;
function load(): Promise<Data> {
  cache ??= (async () => {
    const sb = createClient();
    const [c, a] = await Promise.all([
      sb.from("categories").select("slug, name").eq("active", true).order("sort"),
      sb.from("auctions").select("id, title, category").eq("status", "active").gt("ends_at", new Date().toISOString()).limit(200),
    ]);
    return { cats: (c.data as Data["cats"]) ?? [], items: (a.data as Data["items"]) ?? [] };
  })();
  return cache;
}

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const short = (name: string) => name.replace(/\s*\(.*\)\s*$/, "");

/**
 * Barra de búsqueda con sugerencias. Se abre al tocarla (muestra las categorías) y se filtra al escribir.
 * Flechas ↑ ↓ para moverse, Enter para elegir, Esc para cerrar. Sin elegir nada, Enter busca lo escrito.
 */
export function SearchBox({ id, name = "q", defaultValue = "", placeholder, className = "", label = "Buscar subastas", inputClassName = "field", go = "/subastas" }: {
  id: string; name?: string; defaultValue?: string; placeholder?: string; className?: string; label?: string; inputClassName?: string; go?: string;
}) {
  const router = useRouter();
  const listId = useId();
  const box = useRef<HTMLDivElement>(null);
  const [q, setQ] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [data, setData] = useState<Data | null>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const sugs = useMemo<Sug[]>(() => {
    if (!data) return [];
    const t = norm(q.trim());
    const cats = data.cats
      .filter((c) => !t || norm(c.name).includes(t))
      .slice(0, t ? 4 : 8)
      .map((c) => ({ key: "c" + c.slug, label: short(c.name), hint: "Categoría", href: `${go}?category=${c.slug}` }));
    const items = t
      ? data.items.filter((i) => norm(i.title).includes(t)).slice(0, 6).map((i) => ({ key: "i" + i.id, label: i.title, hint: "Subasta", href: `/subasta/${i.id}` }))
      : [];
    return [...items, ...cats];
  }, [data, q, go]);

  const choose = (s: Sug) => { setOpen(false); router.push(s.href); };

  function onKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((a) => (sugs.length ? (a + 1) % sugs.length : -1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setOpen(true); setActive((a) => (sugs.length ? (a <= 0 ? sugs.length - 1 : a - 1) : -1)); }
    else if (e.key === "Escape") { setOpen(false); setActive(-1); }
    else if (e.key === "Enter" && open && active >= 0 && sugs[active]) { e.preventDefault(); choose(sugs[active]); }
  }

  const show = open && sugs.length > 0;
  return (
    <div ref={box} className={`relative ${className}`}>
      <label htmlFor={id} className="sr-only">{label}</label>
      <input
        id={id} name={name} type="search" autoComplete="off" value={q} placeholder={placeholder}
        className={inputClassName}
        role="combobox" aria-expanded={show} aria-controls={listId} aria-autocomplete="list"
        aria-activedescendant={show && active >= 0 ? `${listId}-${active}` : undefined}
        onChange={(e) => { setQ(e.target.value); setActive(-1); setOpen(true); }}
        onFocus={() => { setOpen(true); load().then(setData); }}
        onClick={() => setOpen(true)}
        onKeyDown={onKey}
      />
      {show && (
        <ul id={listId} role="listbox" className="absolute left-0 right-0 top-full z-50 mt-1 max-h-80 overflow-auto rounded-xl border border-line bg-paper p-1 shadow-lg">
          {!q.trim() && <li role="presentation" className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-muted">Buscar por categoría</li>}
          {sugs.map((s, i) => (
            <li key={s.key} id={`${listId}-${i}`} role="option" aria-selected={i === active}
              onMouseDown={(e) => { e.preventDefault(); choose(s); }} onMouseEnter={() => setActive(i)}
              className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-3 text-base ${i === active ? "bg-brand-soft text-ink" : "hover:bg-surface"}`}>
              <span className="min-w-0 truncate font-medium">{s.label}</span>
              <span className="shrink-0 text-xs text-muted">{s.hint}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
