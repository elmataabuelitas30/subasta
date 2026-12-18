import type { Metadata } from "next";
import Link from "next/link";
import { getCategories, getUser } from "@/lib/queries";
import { aiRecommended } from "@/lib/ai";
import { AuctionCard } from "@/components/AuctionCard";

export const metadata: Metadata = { title: "Oportunidades para ti" };

export default async function Page() {
  const [user, cats, { items, personalized }] = await Promise.all([getUser(), getCategories(), aiRecommended(12)]);
  const names = Object.fromEntries(cats.map((c) => [c.slug, c.name.split(" (")[0]]));
  return (
    <div className="container-x py-10">
      <h1 className="text-2xl font-semibold sm:text-3xl">Oportunidades para ti</h1>
      <p className="mb-8 mt-1 max-w-2xl text-sm text-muted">
        {personalized ? "Subastas activas elegidas según tus búsquedas, ofertas y favoritos. Cada tarjeta explica por qué la ves."
          : user ? <>Ahora ves subastas populares y próximas a cerrar. <Link href="/panel/privacidad" className="font-medium text-brand underline">Activa la personalización</Link> para que aprenda de tus intereses; es voluntario y puedes retirarla cuando quieras.</>
          : <>Subastas populares y próximas a cerrar. <Link href="/login?next=/oportunidades" className="font-medium text-brand underline">Inicia sesión</Link> para recomendaciones personalizadas.</>}
      </p>
      {items.length === 0 ? <p className="rounded-xl border border-dashed border-line p-10 text-center text-muted">No hay subastas activas por ahora.</p> : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {items.map(({ a, reason }) => <div key={a.id}><AuctionCard a={a} categoryName={names[a.category]} /><p className="mt-2 text-xs font-medium text-brand">{reason}</p></div>)}
        </div>
      )}
    </div>
  );
}
