import Link from "next/link";
import { getCategories, getUser, recommended, searchAuctions, tick } from "@/lib/queries";
import { AuctionGrid, EmptyState } from "@/components/AuctionCard";

function Section({ title, href, children }: { title: string; href?: string; children: React.ReactNode }) {
  return (
    <section className="container-x mt-14">
      <div className="mb-5 flex items-end justify-between gap-4">
        <h2 className="text-2xl font-bold tracking-tight">{title}</h2>
        {href && <Link href={href} className="text-sm font-semibold text-brand hover:underline">Ver todo →</Link>}
      </div>
      {children}
    </section>
  );
}

export default async function Home() {
  await tick();
  const [cats, user, featured, ending, latest, recs] = await Promise.all([
    getCategories(), getUser(),
    searchAuctions({ sort: "popular" }).then((r) => r.items.slice(0, 4)),
    searchAuctions({ sort: "ending" }).then((r) => r.items.slice(0, 4)),
    searchAuctions({ sort: "new" }).then((r) => r.items.slice(0, 8)),
    recommended(4),
  ]);
  const names = Object.fromEntries(cats.map((c) => [c.slug, c.name]));
  const none = !featured.length && !latest.length;

  return (
    <>
      <section className="bg-brand-soft">
        <div className="container-x grid gap-8 py-16 md:grid-cols-[1.3fr_1fr] md:items-center">
          <div>
            <h1 className="text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl">Puja, gana y vende en subastas reales.</h1>
            <p className="mt-4 max-w-xl text-lg text-muted">Tecnología, vehículos, coleccionables, maquinaria y más. Cada puja se valida en el servidor y se actualiza al instante para todos.</p>
            <form action="/subastas" role="search" className="mt-7 flex max-w-xl">
              <label htmlFor="hero-q" className="sr-only">Buscar subastas</label>
              <input id="hero-q" name="q" type="search" placeholder="¿Qué quieres encontrar?" className="field !min-h-12 rounded-r-none" />
              <button className="btn-primary !min-h-12 rounded-l-none px-7" type="submit">Buscar</button>
            </form>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/subastas" className="btn-ghost">Explorar subastas</Link>
              <Link href={user ? "/vender" : "/registro"} className="btn-ghost">{user ? "Publicar un producto" : "Crear cuenta gratis"}</Link>
            </div>
          </div>
          <ol className="card grid gap-4 p-6 text-sm">
            {["Crea tu cuenta y verifica tu correo", "Explora y entra a una subasta", "Haz tu oferta y sigue el cierre en vivo", "Recibe avisos y consulta si ganaste"].map((t, i) => (
              <li key={t} className="flex items-center gap-3"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand font-bold text-white">{i + 1}</span><span className="font-medium">{t}</span></li>
            ))}
          </ol>
        </div>
      </section>

      {none && (
        <section className="container-x mt-14">
          <EmptyState title="Aún no hay subastas activas" hint="Sé el primero en publicar un producto. Aquí aparecerán las subastas destacadas, las que están por terminar y las recomendadas." href="/vender" cta="Publicar el primer producto" />
        </section>
      )}

      {recs.length > 0 && <Section title={user ? "Recomendado para ti" : "Populares ahora"} href="/subastas?sort=popular"><AuctionGrid items={recs} cats={names} /></Section>}
      {featured.length > 0 && <Section title="Subastas destacadas" href="/subastas?sort=popular"><AuctionGrid items={featured} cats={names} /></Section>}
      {ending.length > 0 && <Section title="Por terminar" href="/subastas?ends=24h"><AuctionGrid items={ending} cats={names} /></Section>}

      <Section title="Categorías populares">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {cats.map((c) => (
            <Link key={c.slug} href={`/subastas?category=${c.slug}`} className="card flex min-h-20 items-center px-5 font-semibold transition hover:-translate-y-0.5 hover:border-brand hover:text-brand">{c.name}</Link>
          ))}
        </div>
      </Section>

      {latest.length > 0 && <Section title="Últimas publicaciones" href="/subastas?sort=new"><AuctionGrid items={latest} cats={names} /></Section>}
    </>
  );
}
