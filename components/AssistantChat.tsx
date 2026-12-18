"use client";
import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { askAssistant, compareAuctions, type Answer, type Card, type Comparison } from "@/app/actions/assistant";
import { money } from "@/lib/format";

type Msg = { from: "me" | "ai"; text: string; cards?: Card[]; links?: Answer["links"]; table?: Comparison };
const EXAMPLES = ["Busco una retroexcavadora por menos de 150 millones", "Muéstrame maquinaria Caterpillar", "¿Qué maquinaria industrial tienes disponible?", "¿Hay alguna subasta próxima de excavadoras?", "Recomiéndame maquinaria agrícola"];

export function AssistantChat({ loggedIn }: { loggedIn: boolean }) {
  const [msgs, setMsgs] = useState<Msg[]>([{ from: "ai", text: "Hola, soy el asistente de INGESERVE. Consulto las subastas reales de la plataforma: no invento productos, precios ni características. ¿Qué equipo buscas?" }]);
  const [text, setText] = useState("");
  const [sel, setSel] = useState<Card[]>([]);
  const [pending, start] = useTransition();
  const end = useRef<HTMLDivElement>(null);
  const scroll = () => setTimeout(() => end.current?.scrollIntoView({ behavior: "smooth", block: "end" }), 50);

  const send = (q: string) => {
    const m = q.trim(); if (!m || pending) return;
    setText(""); setMsgs((x) => [...x, { from: "me", text: m }]); scroll();
    start(async () => { const a = await askAssistant(m); setMsgs((x) => [...x, { from: "ai", ...a }]); scroll(); });
  };
  const toggle = (c: Card) => setSel((s) => s.some((x) => x.id === c.id) ? s.filter((x) => x.id !== c.id) : s.length >= 2 ? [s[1], c] : [...s, c]);
  const compare = () => {
    if (sel.length !== 2) return;
    const [a, b] = sel;
    start(async () => { const r = await compareAuctions(a.id, b.id); setMsgs((x) => [...x, { from: "ai", text: r.error ?? `Comparación de «${a.title}» y «${b.title}» con datos reales de sus fichas. «—» significa que la ficha no lo informa.`, table: r.error ? undefined : r }]); scroll(); });
  };

  return (
    <div className="grid gap-4">
      <div className="card flex max-h-[62vh] min-h-[22rem] flex-col gap-4 overflow-y-auto p-4 sm:p-5" aria-live="polite">
        {msgs.map((m, i) => (
          <div key={i} className={m.from === "me" ? "ml-auto max-w-[85%]" : "max-w-full"}>
            <p className={`whitespace-pre-line rounded-2xl px-4 py-2.5 text-sm ${m.from === "me" ? "bg-ink text-white" : "bg-surface"}`}>{m.text}</p>
            {!!m.cards?.length && (
              <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                {m.cards.map((c) => (
                  <li key={c.id} className="card flex gap-3 p-3">
                    {c.image ? <img src={c.image} alt="" loading="lazy" className="size-20 shrink-0 rounded-lg object-cover" /> : <div className="size-20 shrink-0 rounded-lg bg-surface" aria-hidden />}
                    <div className="min-w-0 text-sm">
                      <Link href={`/subasta/${c.id}`} className="line-clamp-2 font-semibold hover:text-brand">{c.title}</Link>
                      <p className="mt-0.5 font-semibold">{money(c.price)}</p>
                      <p className="text-xs text-muted">{c.status === "scheduled" ? `Inicia ${new Date(c.startsAt).toLocaleDateString("es-CO")}` : `Cierra ${new Date(c.endsAt).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" })}`} · {c.bids} {c.bids === 1 ? "puja" : "pujas"}{c.city ? ` · ${c.city}` : ""}</p>
                      {c.reason && <p className="mt-1 text-xs font-medium text-brand">{c.reason}</p>}
                      <label className="mt-1.5 flex items-center gap-1.5 text-xs text-muted"><input type="checkbox" className="size-3.5 accent-[#2447d6]" checked={sel.some((x) => x.id === c.id)} onChange={() => toggle(c)} />Comparar</label>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {m.table?.rows && (
              <div className="mt-3 overflow-x-auto rounded-xl border border-line"><table className="w-full text-left text-sm"><thead className="bg-surface text-xs text-muted"><tr><th className="p-2.5 font-medium">Dato</th><th className="p-2.5 font-medium">{m.table.titles?.[0]}</th><th className="p-2.5 font-medium">{m.table.titles?.[1]}</th></tr></thead>
                <tbody className="divide-y divide-line">{m.table.rows.map(([k, a, b]) => <tr key={k}><td className="p-2.5 text-muted">{k}</td><td className="p-2.5">{a}</td><td className="p-2.5">{b}</td></tr>)}</tbody></table></div>
            )}
            {!!m.links?.length && <p className="mt-2 flex flex-wrap gap-2">{m.links.map((l) => <Link key={l.href} href={l.href} className="btn-ghost !min-h-9">{l.label}</Link>)}</p>}
          </div>
        ))}
        {pending && <p role="status" className="text-sm text-muted">Consultando la base de datos…</p>}
        <div ref={end} />
      </div>

      {sel.length === 2 && <div className="flex flex-wrap items-center gap-3 rounded-xl bg-brand-soft px-4 py-3 text-sm"><span>Seleccionados: <strong>{sel[0].title}</strong> y <strong>{sel[1].title}</strong></span><button className="btn-primary !min-h-9" onClick={compare} disabled={pending}>Comparar seleccionados</button></div>}

      <div className="flex flex-wrap gap-2">{EXAMPLES.map((e) => <button key={e} type="button" onClick={() => send(e)} className="rounded-full border border-line px-3 py-1.5 text-xs text-muted hover:border-ink hover:text-ink">{e}</button>)}</div>
      <form onSubmit={(e) => { e.preventDefault(); send(text); }} className="flex gap-2">
        <label htmlFor="ai-q" className="sr-only">Pregunta al asistente</label>
        <input id="ai-q" className="field" value={text} onChange={(e) => setText(e.target.value)} maxLength={300} placeholder="Ej.: busco una excavadora por menos de 200 millones" autoComplete="off" />
        <button className="btn-primary shrink-0" disabled={pending} type="submit">Preguntar</button>
      </form>
      <p className="text-xs text-muted">Entiendo preguntas por categoría, marca, precio, «próximas», recomendaciones y comparaciones. No soy un modelo de lenguaje: respondo con búsquedas sobre datos reales. {loggedIn ? "Tus búsquedas solo se usan para personalizar si lo autorizaste en «Privacidad y datos»." : "Inicia sesión para recomendaciones personalizadas."}</p>
    </div>
  );
}
