import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { markAllRead } from "@/app/actions/auctions";
import { EmptyState } from "@/components/AuctionCard";
import { dateTime } from "@/lib/format";
import type { Notification } from "@/lib/types";

export const metadata: Metadata = { title: "Notificaciones" };

export default async function Page() {
  const sb = await createClient();
  const { data } = await sb.from("notifications").select("*").order("created_at", { ascending: false }).limit(100);
  const items = (data as Notification[]) ?? [];
  const unread = items.filter((n) => !n.read).length;
  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-xl font-bold">Notificaciones {unread > 0 && <span className="ml-1 text-sm font-semibold text-hot">({unread} sin leer)</span>}</h2>
        {unread > 0 && <form action={markAllRead}><button className="btn-ghost !min-h-10" type="submit">Marcar todas como leídas</button></form>}
      </div>
      {!items.length ? <EmptyState title="No tienes notificaciones" hint="Te avisaremos cuando superen tu puja, ganes una subasta o una subasta que sigues esté por terminar." /> : (
        <ul className="card divide-y divide-line">
          {items.map((n) => (
            <li key={n.id} className={n.read ? "" : "bg-brand-soft/50"}>
              <Link href={n.auction_id ? `/subasta/${n.auction_id}` : n.type === "asset_review_pending" ? "/admin/activos" : "/panel"} className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 hover:bg-surface">
                <span><strong>{n.title}</strong><span className="block text-sm text-muted">{n.body}</span></span>
                <span className="text-xs text-muted">{dateTime(n.created_at)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
