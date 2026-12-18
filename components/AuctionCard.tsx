import Link from "next/link";
import type { Auction } from "@/lib/types";
import { money, STATUS_LABEL } from "@/lib/format";
import { Countdown } from "./Countdown";

const BADGE: Record<string, string> = {
  active: "bg-green-50 text-ok", scheduled: "bg-brand-soft text-brand", pending_award: "bg-amber-50 text-amber-800", ended: "bg-surface text-muted",
};

export function AuctionCard({ a, categoryName }: { a: Auction; categoryName?: string }) {
  return (
    <Link href={`/subasta/${a.id}`} className="card rise group flex flex-col overflow-hidden transition duration-200 hover:border-ink/25 hover:shadow-[0_8px_24px_rgba(15,23,42,.08)]">
      <div className="relative aspect-[4/3] overflow-hidden bg-surface">
        {a.images[0] ? (
          <img src={a.images[0]} alt={a.title} loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-muted">Sin foto</div>
        )}
        <span className={`absolute left-3 top-3 rounded-full px-2.5 py-1 text-xs font-medium ${BADGE[a.status] ?? BADGE.ended}`}>{STATUS_LABEL[a.status] ?? a.status}</span>
      </div>
      <div className="flex flex-1 flex-col gap-1 p-4">
        <span className="text-xs text-muted">{[categoryName, a.location_city].filter(Boolean).join(" · ")}</span>
        <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug">{a.title}</h3>
        <div className="mt-auto flex items-end justify-between gap-3 pt-3">
          <div>
            <div className="text-xs text-muted">{a.bid_count ? "Puja actual" : "Precio inicial"}</div>
            <div className="text-lg font-semibold tracking-tight">{money(a.current_price)}</div>
          </div>
          <div className="text-right">
            <div className="text-xs text-muted">Termina en</div>
            <Countdown endsAt={a.ends_at} className="text-sm font-medium" />
          </div>
        </div>
        <span className="mt-3 inline-flex min-h-9 items-center justify-center rounded-lg border border-line text-sm font-medium transition group-hover:bg-ink group-hover:text-white">Ver y participar</span>
      </div>
    </Link>
  );
}

export function AuctionGrid({ items, cats }: { items: Auction[]; cats?: Record<string, string> }) {
  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {items.map((a) => <AuctionCard key={a.id} a={a} categoryName={cats?.[a.category]} />)}
    </div>
  );
}

export function EmptyState({ title, hint, href, cta }: { title: string; hint?: string; href?: string; cta?: string }) {
  return (
    <div className="rounded-xl border border-dashed border-line bg-surface px-6 py-14 text-center">
      <p className="font-semibold">{title}</p>
      {hint && <p className="mx-auto mt-1 max-w-md text-sm text-muted">{hint}</p>}
      {href && <Link href={href} className="btn-primary mt-5">{cta}</Link>}
    </div>
  );
}
