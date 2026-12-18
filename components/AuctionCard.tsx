import Link from "next/link";
import type { Auction } from "@/lib/types";
import { money } from "@/lib/format";
import { Countdown } from "./Countdown";

export function AuctionCard({ a, categoryName }: { a: Auction; categoryName?: string }) {
  return (
    <Link href={`/subasta/${a.id}`} className="card rise group flex flex-col overflow-hidden transition duration-200 hover:-translate-y-0.5 hover:border-brand hover:shadow-lg hover:shadow-brand/10">
      <div className="relative aspect-[4/3] overflow-hidden bg-surface">
        {a.images[0] ? (
          <img src={a.images[0]} alt={a.title} loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-muted">Sin foto</div>
        )}
        {a.bid_count === 0 && (
          <span className="absolute left-3 top-3 rounded-full bg-white/95 px-2.5 py-1 text-xs font-semibold text-brand">Sin pujas</span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        {categoryName && <span className="text-xs font-medium text-muted">{categoryName}</span>}
        <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug">{a.title}</h3>
        <div className="mt-auto flex items-end justify-between gap-3 pt-2">
          <div>
            <div className="text-xs text-muted">{a.bid_count ? `${a.bid_count} pujas` : "Precio inicial"}</div>
            <div className="text-lg font-bold">{money(a.current_price)}</div>
          </div>
          <div className="text-right">
            <div className="text-xs text-muted">Termina en</div>
            <Countdown endsAt={a.ends_at} className="text-sm font-semibold" />
          </div>
        </div>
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
    <div className="rounded-2xl border border-dashed border-line bg-surface px-6 py-12 text-center">
      <p className="font-semibold">{title}</p>
      {hint && <p className="mx-auto mt-1 max-w-md text-sm text-muted">{hint}</p>}
      {href && <Link href={href} className="btn-primary mt-5">{cta}</Link>}
    </div>
  );
}
