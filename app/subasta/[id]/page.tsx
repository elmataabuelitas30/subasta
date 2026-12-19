import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAuction, getCategories, tick } from "@/lib/queries";
import { BidPanel } from "@/components/BidPanel";
import { AdultNotice } from "@/components/AdultNotice";
import { AuctionLegalCard } from "@/components/AuctionLegalCard";
import { getAccess } from "@/lib/access";
import { FollowButton, ReportButton, ViewTracker } from "@/components/AuctionActions";
import { Gallery } from "@/components/Gallery";
import { dateTime, money, STATUS_LABEL } from "@/lib/format";
import { CONDITION_LABEL, INSPECTION_RESULT, type AuctionLegal } from "@/lib/legal";
import type { Auction, BidRow, PublicGeo } from "@/lib/types";
import { AUCTION_COLS } from "@/lib/queries";
import { CompareToggle } from "@/components/CompareControls";
import { ShareButton } from "@/components/ShareButton";
import { CostCalculator } from "@/components/CostCalculator";
import { PriceHistory } from "@/components/PriceHistory";
import { LocationSection } from "@/components/LocationSection";
import { InquiryForm, VisitForm } from "@/components/ContactForms";
import { AuctionGrid } from "@/components/AuctionCard";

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
  const [{ data: costs }, { data: stats }, { data: sim }, { data: sp }, { data: allBids }] = await Promise.all([
    sb.rpc("public_costs"),
    sb.rpc("category_price_stats", { p_category: a.category }),
    sb.rpc("similar_auctions", { p_id: a.id, p_limit: 4 }),
    sb.rpc("seller_public_profile", { p_seller: a.seller_id }),
    sb.from("bid_history").select("amount, created_at").eq("auction_id", id).order("created_at", { ascending: true }).limit(200),
  ]);
  const market = ((stats as { n: number; min_price: number; avg_price: number; max_price: number }[] | null) ?? [])[0];
  const simRows = (sim as { auction_id: string; reason: string }[] | null) ?? [];
  const { data: simAuctions } = simRows.length ? await sb.from("auctions").select(AUCTION_COLS).in("id", simRows.map((r) => r.auction_id)) : { data: [] };
  const simOrdered = simRows.map((r) => ((simAuctions as unknown as Auction[]) ?? []).find((x) => x.id === r.auction_id)).filter(Boolean) as Auction[];
  const sellerVerified = !!(sp as { verified?: boolean } | null)?.verified;
  const [{ data: legalRow }, { data: ownerRow }, { data: adultRow }] = await Promise.all([
    sb.from("auction_legal").select("*").eq("auction_id", a.id).maybeSingle(),
    sb.from("auction_legal_private").select("owner_name").eq("auction_id", a.id).maybeSingle(),
    userId ? sb.rpc("has_adult_declaration", { p_user: userId }) : Promise.resolve({ data: true }),
  ]);
  const me = await getAccess();
  const { data: geoRows } = a.asset_id ? await sb.rpc("auction_geo", { p_auction: a.id }) : { data: null };
  const geo = ((geoRows as PublicGeo[] | null) ?? [])[0] ?? null;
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
          <AuctionLegalCard auctionId={a.id} legal={legalRow as Partial<AuctionLegal> | null} ownerName={(ownerRow as { owner_name?: string } | null)?.owner_name ?? null} sellerName={seller?.full_name ?? null} sellerId={a.seller_id} isAdmin={!!me?.isAdmin} />
          <section>
            <h2 className="text-lg font-bold">Historial de precios</h2>
            <div className="card mt-2 p-5">
              <PriceHistory start={Number(a.start_price)} points={((allBids as { amount: number; created_at: string }[]) ?? []).map((b) => ({ amount: Number(b.amount), at: b.created_at }))} />
              {market && market.n > 0 && <p className="mt-3 border-t border-line pt-3 text-sm text-muted">Referencia en INGESERVE: {market.n} {market.n === 1 ? "subasta cerrada" : "subastas cerradas"} en esta categoría con precios entre <strong className="text-ink">{money(market.min_price)}</strong> y <strong className="text-ink">{money(market.max_price)}</strong> (promedio {money(market.avg_price)}).</p>}
            </div>
          </section>
          {geo && <LocationSection geo={geo} title={a.title} />}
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
              Vendedor: <Link href={`/vendedor/${a.seller_id}`} className="font-semibold text-ink hover:text-brand">{seller?.full_name ?? "—"}</Link>{sellerVerified && <span className="ml-1.5 rounded-full bg-green-50 px-2 py-0.5 text-xs font-semibold text-ok">Verificado</span>} · {a.views} visitas
            </p>
          </div>
          {userId && adultRow === false && <AdultNotice />}
          <BidPanel auction={a} userId={userId} initialBids={(bids as BidRow[]) ?? []} />
          <div className="card grid gap-2 p-5 text-sm">
            <div className="flex justify-between"><span className="text-muted">Precio inicial</span><span className="font-semibold">{money(a.start_price)}</span></div>
            <div className="flex justify-between"><span className="text-muted">Incremento mínimo</span><span className="font-semibold">{money(a.min_increment)}</span></div>
            {hasReserve !== undefined && <div className="flex justify-between"><span className="text-muted">Precio de reserva</span><span className="font-semibold">{hasReserve ? "Sí" : "Sin reserva"}</span></div>}
            <div className="flex justify-between"><span className="text-muted">Inicio</span><span className="font-semibold">{dateTime(a.starts_at)}</span></div>
          </div>
          {userId !== a.seller_id && <FollowButton auctionId={a.id} initial={!!fol?.length} loggedIn={!!userId} />}
          <div className="grid grid-cols-2 gap-2"><CompareToggle id={a.id} /><ShareButton title={a.title} /></div>
          <details className="card group p-4 text-sm"><summary className="cursor-pointer font-semibold">Calcular costo de adquisición</summary><div className="mt-3"><CostCalculator base={Number(a.current_price) + (a.bid_count > 0 ? Number(a.min_increment) : 0)} costs={costs as never} /></div></details>
          {userId !== a.seller_id && ["active", "scheduled"].includes(a.status) && (
            userId ? (
              <details className="card p-4 text-sm"><summary className="cursor-pointer font-semibold">Preguntar al vendedor o agendar visita</summary>
                <div className="mt-4 grid gap-6"><InquiryForm auctionId={a.id} />{a.status === "active" && <div className="border-t border-line pt-5"><p className="mb-3 font-medium">Agendar visita de inspección</p><VisitForm auctionId={a.id} /></div>}</div>
              </details>
            ) : <p className="text-sm text-muted"><Link href={`/login?next=/subasta/${a.id}`} className="font-medium text-brand underline">Inicia sesión</Link> para preguntar al vendedor o agendar una visita.</p>
          )}
          {userId !== a.seller_id && <ReportButton auctionId={a.id} loggedIn={!!userId} />}
        </aside>
      </div>
      {simOrdered.length > 0 && (
        <section className="mt-12">
          <h2 className="mb-4 text-lg font-bold">Equipos similares</h2>
          <AuctionGrid items={simOrdered} />
        </section>
      )}
    </div>
  );
}
