import Link from "next/link";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { getCategories, getUser, searchAuctions, tick } from "@/lib/queries";
import { aiRecommended } from "@/lib/ai";
import { AuctionCard, AuctionGrid, EmptyState } from "@/components/AuctionCard";
import { CategoryIcon } from "@/components/CategoryIcon";

function Section({ eyebrow, title, href, children }: { eyebrow?: string; title: string; href?: string; children: React.ReactNode }) {
  return (
    <section className="container-x mt-20">
      <div className="mb-8 flex items-end justify-between gap-4">
        <div>
          {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
          <h2 className="text-2xl font-semibold sm:text-3xl">{title}</h2>
        </div>
        {href && <Link href={href} className="text-sm font-medium text-brand hover:underline">Ver todas →</Link>}
      </div>
      {children}
    </section>
  );
}

const STEPS = [
  ["Verifica tu cuenta", "Registra tu identidad o empresa una sola vez."],
  ["Elige un activo", "Cada equipo tiene ficha técnica y documentos revisados."],
  ["Puja en tiempo real", "Puja a mano o fija un máximo automático."],
  ["Cierra con respaldo", "El resultado queda registrado de forma auditable."],
];

export default async function Home() {
  await tick();
  const [cats, user, featured, ending, recs] = await Promise.all([
    getCategories(), getUser(),
    searchAuctions({ sort: "popular" }).then((r) => r.items.slice(0, 4)),
    searchAuctions({ sort: "ending" }).then((r) => r.items.slice(0, 4)),
    aiRecommended(4),
  ]);
  const names = Object.fromEntries(cats.map((c) => [c.slug, c.name.split(" (")[0]]));
  const none = !featured.length;
  // La imagen del hero la aporta la empresa: public/hero.jpg. Si no existe, se muestra un fondo neutro (nunca una foto inventada).
  const hasHero = existsSync(join(process.cwd(), "public", "hero.jpg"));

  return (
    <>
      <section className="relative overflow-hidden border-b border-line bg-surface">
        {hasHero && <img src="/hero.jpg" alt="Maquinaria industrial" className="absolute inset-0 h-full w-full object-cover" />}
        {hasHero && <div className="absolute inset-0 bg-gradient-to-r from-paper via-paper/85 to-paper/10" aria-hidden />}
        <div className="container-x relative py-20 sm:py-28">
          <div className="max-w-2xl">
            <p className="eyebrow mb-4">Subastas de activos industriales</p>
            <h1 className="text-4xl font-semibold leading-[1.08] sm:text-6xl">Maquinaria y equipos, con respaldo verificado.</h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted">Compra y vende excavadoras, camiones, generadores y equipos industriales en subastas transparentes, con documentos revisados y registro auditable.</p>
            <form action="/subastas" role="search" className="mt-9 flex max-w-xl gap-2">
              <label htmlFor="hero-q" className="sr-only">Buscar subastas</label>
              <input id="hero-q" name="q" type="search" placeholder="¿Qué equipo necesitas?" className="field !min-h-12 !rounded-xl text-base" />
              <button className="btn-primary !min-h-12 !rounded-xl px-6" type="submit">Buscar</button>
            </form>
            <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm">
              <Link href="/subastas" className="font-medium text-brand hover:underline">Explorar subastas →</Link>
              <Link href={user ? "/vender" : "/registro"} className="font-medium text-muted hover:text-ink">{user ? "Vender un activo" : "Crear una cuenta"}</Link>
            </div>
          </div>
        </div>
      </section>

      <section className="container-x mt-14" aria-label="Categorías">
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {cats.map((c) => (
            <li key={c.slug}>
              <Link href={`/subastas?category=${c.slug}`} className="flex h-full flex-col items-center gap-3 rounded-xl border border-line bg-paper px-3 py-5 text-center text-sm font-medium transition hover:border-ink/25 hover:shadow-[0_8px_24px_rgba(15,23,42,.06)]">
                <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-surface text-ink"><CategoryIcon slug={c.slug} /></span>
                <span className="leading-snug">{names[c.slug]}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {none && (
        <section className="container-x mt-20">
          <EmptyState title="Aún no hay subastas activas" hint="Cuando un vendedor verificado publique un activo aprobado, aparecerá aquí." href={user ? "/vender" : "/registro"} cta={user ? "Vender un activo" : "Crear una cuenta"} />
        </section>
      )}

      {user && recs.items.length > 0 && (
        <Section eyebrow={recs.personalized ? "Según tus intereses" : "Para ti"} title="Oportunidades para ti" href="/oportunidades">
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {recs.items.map(({ a, reason }) => <div key={a.id}><AuctionCard a={a} categoryName={names[a.category]} /><p className="mt-2 text-xs font-medium text-brand">{reason}</p></div>)}
          </div>
          {!recs.personalized && <p className="mt-4 text-sm text-muted">Son subastas populares. <Link href="/panel/privacidad" className="font-medium text-brand underline">Activa la personalización</Link> para ajustarlas a tus intereses; tú decides y puedes retirarla cuando quieras.</p>}
        </Section>
      )}
      {featured.length > 0 && <Section eyebrow="Destacadas" title="Subastas en curso" href="/subastas?sort=popular"><AuctionGrid items={featured} cats={names} /></Section>}
      {ending.length > 0 && <Section eyebrow="Cierran pronto" title="Últimas horas" href="/subastas?ends=24h"><AuctionGrid items={ending} cats={names} /></Section>}

      <section className="container-x mt-24">
        <p className="eyebrow mb-2">Cómo funciona</p>
        <h2 className="max-w-xl text-2xl font-semibold sm:text-3xl">Cuatro pasos, sin letra pequeña.</h2>
        <ol className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(([t, d], i) => (
            <li key={t} className="border-t border-line pt-5">
              <span className="text-sm font-medium text-brand">0{i + 1}</span>
              <h3 className="mt-2 font-semibold">{t}</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted">{d}</p>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
