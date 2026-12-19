"use client";
import { logBid } from "@/app/actions/access";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Countdown, useNow } from "./Countdown";
import { ConfirmButton } from "./ConfirmButton";
import { copInWords, dateTime, digitsOnly, groupDigits, money } from "@/lib/format";
import type { Auction, BidRow } from "@/lib/types";

type Live = Pick<Auction, "current_price" | "bid_count" | "ends_at" | "status" | "award_deadline" | "has_winner">;
type Me = { i_lead: boolean; i_won: boolean };

export function BidPanel({ auction, userId, initialBids }: { auction: Auction; userId: string | null; initialBids: BidRow[] }) {
  const router = useRouter();
  const [live, setLive] = useState<Live>(auction);
  const [me, setMe] = useState<Me>({ i_lead: false, i_won: false });
  const [bids, setBids] = useState<BidRow[]>(initialBids);
  const [amount, setAmount] = useState("");
  const [err, setErr] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState(0);
  const [myMax, setMyMax] = useState<number | null>(null);
  const [maxInput, setMaxInput] = useState("");
  const [autoMsg, setAutoMsg] = useState<{ e?: string; ok?: string }>({});
  const [decMsg, setDecMsg] = useState("");

  const isSeller = userId === auction.seller_id;
  const min = live.bid_count === 0 ? auction.start_price : Number(live.current_price) + Number(auction.min_increment);
  const now = useNow();
  const open = (live.status === "active" || live.status === "scheduled") && (now === 0 || new Date(live.ends_at).getTime() > now);
  const iLead = !!userId && me.i_lead;

  const refresh = useCallback(async () => {
    const sb = createClient();
    const [{ data: a }, { data: b }, { data: m }] = await Promise.all([
      sb.from("auction_live").select("current_price,bid_count,ends_at,status,award_deadline,has_winner").eq("auction_id", auction.id).single(),
      sb.from("bid_history").select("*").eq("auction_id", auction.id).order("amount", { ascending: false }).limit(30),
      userId ? sb.rpc("my_auction_state", { p_auction: auction.id }) : Promise.resolve({ data: null }),
    ]);
    const st = (m as Me[] | null)?.[0];
    if (st) setMe(st);
    if (a) setLive(a as Live);
    if (b) setBids(b as BidRow[]);
  }, [auction.id, userId]);

  // Mi estado en esta subasta (¿voy ganando? ¿gané?): solo yo puedo consultarlo.
  useEffect(() => {
    if (!userId) return;
    let on = true;
    createClient().rpc("my_auction_state", { p_auction: auction.id }).then(({ data }) => { const st = (data as Me[] | null)?.[0]; if (on && st) setMe(st); });
    return () => { on = false; };
  }, [auction.id, userId]);

  // Mi puja automática (solo yo puedo verla).
  const loadMax = useCallback(async () => {
    if (!userId) return;
    const { data } = await createClient().from("auto_bids").select("max_amount").eq("auction_id", auction.id).maybeSingle();
    setMyMax(data ? Number(data.max_amount) : null);
  }, [auction.id, userId]);
  useEffect(() => {
    if (!userId) return;
    let on = true;
    createClient().from("auto_bids").select("max_amount").eq("auction_id", auction.id).maybeSingle()
      .then(({ data }) => { if (on) setMyMax(data ? Number(data.max_amount) : null); });
    return () => { on = false; };
  }, [auction.id, userId]);

  // Tiempo real: cualquier puja o cambio de estado actualiza a todos los participantes.
  useEffect(() => {
    const sb = createClient();
    const ch = sb.channel(`auction-${auction.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "auction_live", filter: `auction_id=eq.${auction.id}` },
        (p) => { setLive(p.new as Live); setFlash((n) => n + 1); refresh(); loadMax(); router.refresh(); /* actualiza también el historial de precios del servidor */ })
      .subscribe();
    return () => { sb.removeChannel(ch); };
  }, [auction.id, refresh, loadMax, router]);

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
    const value = Number(digitsOnly(amount) || min);
    if (value < min) { setErr(`La puja mínima es ${money(min)}.`); return; }
    setBusy(true);
    const { error } = await createClient().rpc("place_bid", { p_auction: auction.id, p_amount: value });
    setBusy(false);
    if (error) { setErr(error.message); refresh(); return; }
    void logBid("bid", auction.id);
    setOkMsg(`Puja de ${money(value)} registrada.`);
    setAmount("");
    refresh();
  }

  async function saveAuto(e: React.FormEvent) {
    e.preventDefault();
    setAutoMsg({});
    const v = Number(digitsOnly(maxInput));
    if (!(v > 0)) return setAutoMsg({ e: "Escribe el máximo que estás dispuesto a pagar." });
    setBusy(true);
    const { data, error } = await createClient().rpc("set_auto_bid", { p_auction: auction.id, p_max: v });
    setBusy(false);
    if (error) { setAutoMsg({ e: error.message }); return; }
    void logBid("auto_bid", auction.id);
    setAutoMsg({ ok: data?.you_lead ? "Puja automática activa. Vas ganando." : "Puja automática activa, pero otro postor tiene un máximo mayor." });
    setMaxInput(""); await loadMax(); refresh();
  }
  async function cancelAuto() {
    setAutoMsg({});
    const { error } = await createClient().rpc("cancel_auto_bid", { p_auction: auction.id });
    if (error) return setAutoMsg({ e: error.message });
    setMyMax(null); setAutoMsg({ ok: "Puja automática cancelada. Tus pujas ya hechas siguen vigentes." });
  }
  async function decide(accept: boolean) {
    setDecMsg("");
    const { error } = await createClient().rpc("award_decide", { p_auction: auction.id, p_accept: accept });
    if (error) setDecMsg(error.message); else refresh();
  }

  const pendingAward = live.status === "pending_award";
  const ended = !open;
  const won = ended && !!userId && me.i_won;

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
            {ended ? <div className="text-2xl font-bold">{pendingAward ? "En adjudicación" : "Finalizada"}</div> : <Countdown endsAt={live.ends_at} className="text-2xl font-bold" />}
            <div className="mt-1 text-xs text-muted">{dateTime(live.ends_at)}</div>
          </div>
        </div>

        <div className="mt-5 border-t border-line pt-5">
          {pendingAward ? (
            isSeller ? (
              <div className="grid gap-3">
                <p className="rounded-lg bg-brand-soft px-4 py-3 text-sm font-semibold text-brand">
                  La mejor oferta ({money(live.current_price)}) no alcanzó tu precio mínimo. Decide antes del {live.award_deadline ? dateTime(live.award_deadline) : "plazo"}; si no respondes, no habrá venta.</p>
                <div className="flex flex-wrap gap-2">
                  <ConfirmButton className="btn-accent" label="Aceptar oferta" confirmText={`¿Adjudicar por ${money(live.current_price)}?`} onConfirm={() => decide(true)} />
                  <ConfirmButton className="btn-danger" label="Rechazar" confirmText="¿Terminar sin venta?" onConfirm={() => decide(false)} />
                </div>
                {decMsg && <p role="alert" className="text-sm font-medium text-hot">{decMsg}</p>}
              </div>
            ) : iLead ? (
              <p className="rounded-lg bg-brand-soft px-4 py-3 text-sm font-semibold text-brand">Tu oferta es la mejor, pero está pendiente de la aprobación del vendedor. Te avisaremos su decisión.</p>
            ) : <p className="text-sm text-muted">La subasta cerró y el vendedor está decidiendo sobre la mejor oferta.</p>
          ) : won ? (
            <div>
            <p className="rounded-lg bg-green-50 px-4 py-3 font-semibold text-ok">¡Ganaste esta subasta! Revisa y acepta el compromiso de compraventa para continuar.</p>
            <Link href="/panel/operaciones" className="btn-accent mt-3 w-full">Ir al compromiso de compra</Link>
            </div>
          ) : ended ? (
            <p className="text-sm text-muted">{live.has_winner ? "Esta subasta ya tiene ganador." : "Esta subasta terminó sin venta."}</p>
          ) : !userId ? (
            <Link href={`/login?next=/subasta/${auction.id}`} className="btn-primary w-full">Ingresa para pujar</Link>
          ) : isSeller ? (
            <p className="text-sm text-muted">Esta es tu subasta. No puedes pujar en ella.</p>
          ) : (
            <form onSubmit={submit} className="grid gap-3" noValidate>
              {iLead && <p className="rounded-lg bg-brand-soft px-3.5 py-2.5 text-sm font-semibold text-brand">Vas ganando. Te avisaremos si te superan.</p>}
              <label htmlFor="bid" className="label !mb-0">Tu puja (mínimo {money(min)})</label>
              <div className="flex gap-2">
                <input id="bid" inputMode="numeric" className="field" placeholder={groupDigits(String(min))} value={groupDigits(amount)} onChange={(e) => setAmount(digitsOnly(e.target.value))} disabled={iLead} />
                <button className="btn-primary shrink-0" disabled={busy || iLead} type="submit">{busy ? "Enviando…" : "Pujar"}</button>
              </div>
              {amount && <p className="text-sm font-medium text-muted" aria-live="polite">{copInWords(Number(amount))}</p>}
              <button type="button" className="btn-ghost" disabled={busy || iLead} onClick={() => setAmount(String(min))}>Usar la puja mínima · {money(min)}</button>
              {err && <p role="alert" className="text-sm font-medium text-hot">{err}</p>}
              {okMsg && <p role="status" className="text-sm font-medium text-ok">{okMsg}</p>}
              <p className="text-xs text-muted">Las pujas son vinculantes y no se pueden retirar.</p>
            </form>
          )}
          {open && !!userId && !isSeller && (
            <form onSubmit={saveAuto} className="mt-5 grid gap-2 border-t border-line pt-5" noValidate>
              <label htmlFor="automax" className="label !mb-0">Puja automática: tu máximo</label>
              <p className="text-xs text-muted">Pujamos por ti lo mínimo necesario, hasta tu máximo. Nadie ve tu máximo.</p>
              {myMax != null && <p className="text-sm font-semibold text-brand">Tu máximo actual: {money(myMax)}{iLead ? " · vas ganando" : ""}</p>}
              <div className="flex gap-2">
                <input id="automax" inputMode="numeric" className="field" placeholder="Ej. 5.000.000" value={groupDigits(maxInput)} onChange={(e) => setMaxInput(digitsOnly(e.target.value))} />
                <button className="btn-ghost shrink-0" disabled={busy} type="submit">{myMax != null ? "Cambiar" : "Activar"}</button>
              </div>
              {maxInput && <p className="text-sm font-medium text-muted" aria-live="polite">{copInWords(Number(maxInput))}</p>}
              {myMax != null && <button type="button" className="text-left text-sm text-hot hover:underline" onClick={cancelAuto}>Cancelar mi puja automática</button>}
              {autoMsg.e && <p role="alert" className="text-sm font-medium text-hot">{autoMsg.e}</p>}
              {autoMsg.ok && <p role="status" className="text-sm font-medium text-ok">{autoMsg.ok}</p>}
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
                <span className={b.is_mine ? "font-semibold text-brand" : ""}>{b.is_mine ? "Tú" : b.bidder_alias}{b.is_auto && " · automática"}{i === 0 && " · va ganando"}</span>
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
