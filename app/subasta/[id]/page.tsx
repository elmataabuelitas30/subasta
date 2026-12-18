import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAuction, getCategories, tick } from "@/lib/queries";
import { BidPanel } from "@/components/BidPanel";
import { FollowButton, ReportButton, ViewTracker } from "@/components/AuctionActions";
import { Gallery } from "@/components/Gallery";
import { dateTime, money, STATUS_LABEL } from "@/lib/format";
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
  const [cats, { data: seller }, { data: bids }, { data: fol }] = await Promise.all([
    getCategories(),
    sb.from("public_profiles").select("full_name, avatar_url").eq("id", a.seller_id).single(),
    sb.from("bid_history").select("*").eq("auction_id", id).order("amount", { ascending: false }).limit(30),
    userId ? sb.from("follows").select("auction_id").eq("auction_id", id).eq("user_id", userId) : Promise.resolve({ data: [] }),
  ]);
  const cat = cats.find((c) => c.slug === a.category);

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
            <div className="flex justify-between"><span className="text-muted">Precio de reserva</span><span className="font-semibold">{a.reserve_price ? "Sí" : "Sin reserva"}</span></div>
            <div className="flex justify-between"><span className="text-muted">Inicio</span><span className="font-semibold">{dateTime(a.starts_at)}</span></div>
          </div>
          {userId !== a.seller_id && <FollowButton auctionId={a.id} initial={!!fol?.length} loggedIn={!!userId} />}
          {userId !== a.seller_id && <ReportButton auctionId={a.id} loggedIn={!!userId} />}
        </aside>
      </div>
    </div>
  );
}
