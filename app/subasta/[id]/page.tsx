import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAuction, getCategories, tick } from "@/lib/queries";
import { BidPanel } from "@/components/BidPanel";
import { FollowButton, ReportButton, ViewTracker } from "@/components/AuctionActions";
import { Gallery } from "@/components/Gallery";
import { dateTime, money, STATUS_LABEL } from "@/lib/format";
import { CONDITION_LABEL, INSPECTION_RESULT } from "@/lib/legal";
import type { BidRow } from "@/lib/types";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const a = await getAuction((await params).id);
  return { title: a?.title ?? "Subasta" };
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  await tick();
  const a = await getAuction(id);
  if (!a) notFound();
  const sb = await createClient();
  const { data: u } = await sb.auth.getUser();
  const userId = u.user?.id ?? null;
  // Solo «sí/no»: el valor de la reserva es privado. Si la migración 0014 aún no se aplicó, la fila simplemente no se muestra.
  const { data: rs } = await sb.from("auctions").select("has_reserve").eq("id", a.id).maybeSingle();
  const hasReserve = (rs as { has_reserve?: boolean } | null)?.has_reserve;
  const [cats, { data: seller }, { data: bids }, { data: fol }] = await Promise.all([
    getCategories(),
    sb.from("public_profiles").select("full_name, avatar_url").eq("id", a.seller_id).single(),
    sb.from("bid_history").select("*").eq("auction_id", id).order("amount", { ascending: false }).limit(30),
    userId ? sb.from("follows").select("auction_id").eq("auction_id", id).eq("user_id", userId) : Promise.resolve({ data: [] }),
  ]);
  const cat = cats.find((c) => c.slug === a.category);
  const { data: asset } = a.asset_id ? await sb.from("asset_public").select("*").eq("id", a.asset_id).maybeSingle() : { data: null };

  return (
    <div className="container-x py-8">
      <ViewTracker auctionId={a.id} />
      <nav className="mb-5 text-sm text-muted" aria-label="Ruta">
        <Link href="/subastas" className="hover:text-brand">Subastas</Link> / {cat && <Link href={`/subastas?category=${cat.slug}`} className="hover:text-brand">{cat.name}</Link>}
      </nav>
      <div className="grid gap-8 lg:grid-cols-[1.2fr_1fr]">
        <div className="grid content-start gap-8">
          <Gallery images={a.images} title={a.title} />
          <section>
            <h2 className="text-lg font-bold">Descripción</h2>
            <p className="mt-2 whitespace-pre-line leading-relaxed text-muted">{a.description}</p>
          </section>
          {asset && (
            <section>
              <h2 className="text-lg font-bold">Ficha técnica</h2>
              <dl className="card mt-2 grid gap-x-6 gap-y-2 p-5 text-sm sm:grid-cols-2">
                {[["Marca", asset.brand], ["Modelo", asset.model], ["Año", asset.year], ["Estado", CONDITION_LABEL[asset.condition]], ["Ubicación", asset.location_city],
                  ...Object.entries((asset.specs ?? {}) as Record<string, string | number>).map(([k, v]) => {
                    const f = cat?.specs?.find((x) => x.key === k);
                    return [f?.label ?? k, `${v}${f?.unit ? " " + f.unit : ""}`];
                  })].filter(([, v]) => v != null && v !== "").map(([k, v]) => <div key={String(k)} className="flex justify-between gap-3 border-b border-line py-1"><dt className="text-muted">{k}</dt><dd className="font-semibold">{String(v)}</dd></div>)}
              </dl>
              <p className="mt-2 text-sm">{asset.inspection_result
                ? <>Inspección independiente: <strong>{INSPECTION_RESULT[asset.inspection_result]}</strong>.</>
                : <span className="text-muted">Este activo no tiene inspección registrada: los datos son declarados por el vendedor y verificados solo documentalmente.</span>}</p>
            </section>
          )}
        </div>
        <aside className="grid content-start gap-5">
          <div>
            <span className="rounded-full bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand">{STATUS_LABEL[a.status]}</span>
            <h1 className="mt-3 text-3xl font-bold leading-tight">{a.title}</h1>
            <p className="mt-2 text-sm text-muted">
              Vendedor: <strong className="text-ink">{seller?.full_name ?? "—"}</strong> · {a.views} visitas
            </p>
          </div>
          <BidPanel auction={a} userId={userId} initialBids={(bids as BidRow[]) ?? []} />
          <div className="card grid gap-2 p-5 text-sm">
            <div className="flex justify-between"><span className="text-muted">Precio inicial</span><span className="font-semibold">{money(a.start_price)}</span></div>
            <div className="flex justify-between"><span className="text-muted">Incremento mínimo</span><span className="font-semibold">{money(a.min_increment)}</span></div>
            {hasReserve !== undefined && <div className="flex justify-between"><span className="text-muted">Precio de reserva</span><span className="font-semibold">{hasReserve ? "Sí" : "Sin reserva"}</span></div>}
            <div className="flex justify-between"><span className="text-muted">Inicio</span><span className="font-semibold">{dateTime(a.starts_at)}</span></div>
          </div>
          {userId !== a.seller_id && <FollowButton auctionId={a.id} initial={!!fol?.length} loggedIn={!!userId} />}
          {userId !== a.seller_id && <ReportButton auctionId={a.id} loggedIn={!!userId} />}
        </aside>
      </div>
    </div>
  );
}
