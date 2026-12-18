"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Countdown, useNow } from "./Countdown";
import { dateTime, money } from "@/lib/format";
import type { Auction, BidRow } from "@/lib/types";

type Live = Pick<Auction, "current_price" | "bid_count" | "ends_at" | "status" | "leader_id" | "winner_id">;

export function BidPanel({ auction, userId, initialBids }: { auction: Auction; userId: string | null; initialBids: BidRow[] }) {
  const [live, setLive] = useState<Live>(auction);
  const [bids, setBids] = useState<BidRow[]>(initialBids);
  const [amount, setAmount] = useState("");
  const [err, setErr] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState(0);

  const isSeller = userId === auction.seller_id;
  const min = live.bid_count === 0 ? auction.start_price : Number(live.current_price) + Number(auction.min_increment);
  const now = useNow();
  const open = (live.status === "active" || live.status === "scheduled") && (now === 0 || new Date(live.ends_at).getTime() > now);
  const iLead = !!userId && live.leader_id === userId;

  const refresh = useCallback(async () => {
    const sb = createClient();
    const [{ data: a }, { data: b }] = await Promise.all([
      sb.from("auctions").select("current_price,bid_count,ends_at,status,leader_id,winner_id").eq("id", auction.id).single(),
      sb.from("bid_history").select("*").eq("auction_id", auction.id).order("amount", { ascending: false }).limit(30),
    ]);
    if (a) setLive(a as Live);
    if (b) setBids(b as BidRow[]);
  }, [auction.id]);

  // Tiempo real: cualquier puja o cambio de estado actualiza a todos los participantes.
  useEffect(() => {
    const sb = createClient();
    const ch = sb.channel(`auction-${auction.id}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "auctions", filter: `id=eq.${auction.id}` },
        (p) => { setLive(p.new as Live); setFlash((n) => n + 1); refresh(); })
      .subscribe();
    return () => { sb.removeChannel(ch); };
  }, [auction.id, refresh]);

  // Al llegar a 0: pedimos el cierre y leemos el resultado (no dependemos solo del cron).
  useEffect(() => {
    const wait = new Date(live.ends_at).getTime() - Date.now();
    if (live.status !== "active" && live.status !== "scheduled") return;
    const t = setTimeout(async () => { await createClient().rpc("tick_auctions"); refresh(); }, Math.max(wait, 0) + 1200);
    return () => clearTimeout(t);
  }, [live.ends_at, live.status, refresh]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(""); setOkMsg("");
    const value = Number(amount.replace(/[^\d.]/g, "") || min);
    if (value < min) { setErr(`La puja mínima es ${money(min)}.`); return; }
    setBusy(true);
    const { error } = await createClient().rpc("place_bid", { p_auction: auction.id, p_amount: value });
    setBusy(false);
    if (error) { setErr(error.message); refresh(); return; }
    setOkMsg(`¡Puja de ${money(value)} registrada! Vas ganando.`);
    setAmount("");
    refresh();
  }

  const ended = !open;
  const won = ended && !!userId && live.winner_id === userId;

  return (
    <div className="grid gap-5">
      <div className="card p-5" aria-live="polite">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div key={flash} className={flash ? "flash rounded-lg" : ""}>
            <div className="text-sm text-muted">{live.bid_count ? "Puja actual" : "Precio inicial"}</div>
            <div className="text-4xl font-extrabold tracking-tight">{money(live.current_price)}</div>
            <div className="mt-1 text-sm text-muted">{live.bid_count} {live.bid_count === 1 ? "puja" : "pujas"}</div>
          </div>
          <div className="text-right">
            <div className="text-sm text-muted">{ended ? "Estado" : "Termina en"}</div>
            {ended ? <div className="text-2xl font-bold">Finalizada</div> : <Countdown endsAt={live.ends_at} className="text-2xl font-bold" />}
            <div className="mt-1 text-xs text-muted">{dateTime(live.ends_at)}</div>
          </div>
        </div>

        <div className="mt-5 border-t border-line pt-5">
          {won ? (
            <p className="rounded-lg bg-green-50 px-4 py-3 font-semibold text-ok">¡Ganaste esta subasta! El vendedor se pondrá en contacto contigo.</p>
          ) : ended ? (
            <p className="text-sm text-muted">{live.winner_id ? "Esta subasta ya tiene ganador." : "Esta subasta terminó sin venta."}</p>
          ) : !userId ? (
            <Link href={`/login?next=/subasta/${auction.id}`} className="btn-primary w-full">Ingresa para pujar</Link>
          ) : isSeller ? (
            <p className="text-sm text-muted">Esta es tu subasta. No puedes pujar en ella.</p>
          ) : (
            <form onSubmit={submit} className="grid gap-3" noValidate>
              {iLead && <p className="rounded-lg bg-brand-soft px-3.5 py-2.5 text-sm font-semibold text-brand">Vas ganando. Te avisaremos si te superan.</p>}
              <label htmlFor="bid" className="label !mb-0">Tu puja (mínimo {money(min)})</label>
              <div className="flex gap-2">
                <input id="bid" inputMode="numeric" className="field" placeholder={String(min)} value={amount} onChange={(e) => setAmount(e.target.value)} disabled={iLead} />
                <button className="btn-primary shrink-0" disabled={busy || iLead} type="submit">{busy ? "Enviando…" : "Pujar"}</button>
              </div>
              <button type="button" className="btn-ghost" disabled={busy || iLead} onClick={() => setAmount(String(min))}>Usar la puja mínima · {money(min)}</button>
              {err && <p role="alert" className="text-sm font-medium text-hot">{err}</p>}
              {okMsg && <p role="status" className="text-sm font-medium text-ok">{okMsg}</p>}
              <p className="text-xs text-muted">Las pujas son vinculantes y no se pueden retirar.</p>
            </form>
          )}
        </div>
      </div>

      <div className="card p-5">
        <h2 className="font-bold">Historial de pujas</h2>
        {bids.length === 0 ? <p className="mt-2 text-sm text-muted">Aún no hay pujas. ¡Sé el primero!</p> : (
          <ul className="mt-3 divide-y divide-line">
            {bids.map((b, i) => (
              <li key={b.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <span className={b.is_mine ? "font-semibold text-brand" : ""}>{b.is_mine ? "Tú" : b.bidder_alias}{i === 0 && " · va ganando"}</span>
                <span className="text-muted">{dateTime(b.created_at)}</span>
                <span className="font-semibold">{money(b.amount)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
