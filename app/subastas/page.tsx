import type { Metadata } from "next";
import Link from "next/link";
import { SearchBox } from "@/components/SearchBox";
import { getCategories, searchAuctions, tick, PAGE_SIZE, type Filters } from "@/lib/queries";
import { AuctionGrid, EmptyState } from "@/components/AuctionCard";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Explorar subastas" };

type SP = Record<string, string | undefined>;

/** Acepta «1.500.000», «1,500,000» o «1500000». Valores no numéricos o negativos se ignoran. */
const num = (v?: string) => { if (!v) return undefined; const n = Number(v.replace(/[.,\s]/g, "")); return Number.isFinite(n) && n >= 0 ? n : undefined; };

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  await tick();
  const f: Filters = {
    q: sp.q, category: sp.category,
    min: num(sp.min), max: num(sp.max),
    ends: (["1h", "24h", "7d"] as const).find((x) => x === sp.ends),
    sort: (["ending", "new", "price_asc", "price_desc", "popular"] as const).find((x) => x === sp.sort),
    page: Number(sp.page) || 1,
  };
  const [cats, first] = await Promise.all([getCategories(), searchAuctions(f)]);
  // Con permiso del usuario (se valida en la base de datos) la búsqueda alimenta su perfil de intereses.
  if (sp.q && sp.q.trim().length >= 2) { const sbl = await createClient(); await sbl.rpc("log_search", { p_q: sp.q.slice(0, 100), p_category: sp.category ?? "" }); }
  // Página fuera de rango (p. ej. ?page=999): se muestra la primera en vez de «0 resultados».
  const { items, total } = first.items.length === 0 && (f.page ?? 1) > 1 ? await searchAuctions({ ...f, page: 1 }) : first;
  const names = Object.fromEntries(cats.map((c) => [c.slug, c.name]));
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(f.page ?? 1, pages);
  const rangeInvalid = f.min != null && f.max != null && f.min > f.max;
  const link = (p: number) => {
    const u = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]);
    u.set("page", String(p));
    return `/subastas?${u}`;
  };

  return (
    <div className="container-x grid gap-8 py-8 lg:grid-cols-[260px_1fr]">
      <form className="card h-fit grid gap-4 p-5" aria-label="Filtros">
        <h2 className="font-bold">Filtros</h2>
        <div><label className="label" htmlFor="q">Buscar</label><SearchBox id="q" label="Buscar" defaultValue={sp.q ?? ""} placeholder="Ej. excavadora" /></div>
        <div><label className="label" htmlFor="category">Categoría</label>
          <select id="category" name="category" defaultValue={sp.category ?? ""} className="field">
            <option value="">Todas</option>{cats.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
          </select></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label" htmlFor="min">Precio mín.</label><input id="min" name="min" inputMode="numeric" defaultValue={sp.min} className="field" /></div>
          <div><label className="label" htmlFor="max">Precio máx.</label><input id="max" name="max" inputMode="numeric" defaultValue={sp.max} className="field" /></div>
        </div>
        <div><label className="label" htmlFor="ends">Tiempo restante</label>
          <select id="ends" name="ends" defaultValue={sp.ends ?? ""} className="field">
            <option value="">Cualquiera</option><option value="1h">Menos de 1 hora</option><option value="24h">Menos de 24 horas</option><option value="7d">Menos de 7 días</option>
          </select></div>
        <div><label className="label" htmlFor="sort">Ordenar por</label>
          <select id="sort" name="sort" defaultValue={sp.sort ?? "ending"} className="field">
            <option value="ending">Terminan primero</option><option value="new">Más recientes</option><option value="popular">Más pujas</option>
            <option value="price_asc">Precio: menor a mayor</option><option value="price_desc">Precio: mayor a menor</option>
          </select></div>
        <button className="btn-primary" type="submit">Aplicar</button>
        <Link href="/subastas" className="text-center text-sm font-semibold text-brand hover:underline">Limpiar filtros</Link>
      </form>

      <section>
        <h1 className="text-2xl font-bold">{sp.category ? names[sp.category] ?? "Subastas" : "Todas las subastas"}</h1>
        <p className="mb-5 mt-1 text-sm text-muted">{total} {total === 1 ? "resultado" : "resultados"}{sp.q ? ` para “${sp.q}”` : ""}</p>
        {rangeInvalid && <p role="status" className="mb-4 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">El precio mínimo es mayor que el máximo: corrige el rango para ver resultados.</p>}
        {items.length === 0
          ? <EmptyState title="No encontramos subastas con esos filtros" hint="Prueba quitando algún filtro o publica tú el primer producto." href="/vender" cta="Publicar un producto" />
          : <AuctionGrid items={items} cats={names} />}
        {pages > 1 && (
          <nav className="mt-8 flex items-center justify-center gap-3" aria-label="Paginación">
            {page > 1 && <Link className="btn-ghost" href={link(page - 1)}>← Anterior</Link>}
            <span className="text-sm text-muted">Página {page} de {pages}</span>
            {page < pages && <Link className="btn-ghost" href={link(page + 1)}>Siguiente →</Link>}
          </nav>
        )}
      </section>
    </div>
  );
}
