import { money, dateTime } from "@/lib/format";

type Pt = { amount: number; at: string };

/** Evolución del precio de esta subasta (pujas reales). Sin pujas no se dibuja nada inventado. */
export function PriceHistory({ start, points }: { start: number; points: Pt[] }) {
  if (!points.length) return <p className="text-sm text-muted">Aún no hay pujas: el precio inicial es {money(start)}.</p>;
  const pts = [...points].sort((a, b) => +new Date(a.at) - +new Date(b.at));
  const W = 560, H = 140, P = 8;
  const t0 = +new Date(pts[0].at), t1 = +new Date(pts[pts.length - 1].at) || t0 + 1;
  const lo = Math.min(start, pts[0].amount), hi = Math.max(...pts.map((p) => p.amount));
  const x = (t: number) => P + (t1 === t0 ? (W - 2 * P) / 2 : ((t - t0) / (t1 - t0)) * (W - 2 * P));
  const y = (v: number) => H - P - (hi === lo ? (H - 2 * P) / 2 : ((v - lo) / (hi - lo)) * (H - 2 * P));
  const d = pts.map((p, i) => `${i ? "L" : "M"}${x(+new Date(p.at)).toFixed(1)},${y(p.amount).toFixed(1)}`).join(" ");
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Precio de ${money(pts[0].amount)} a ${money(hi)} en ${pts.length} pujas`}>
        <path d={d} fill="none" stroke="var(--c-brand)" strokeWidth="2" strokeLinejoin="round" />
        {pts.map((p, i) => <circle key={i} cx={x(+new Date(p.at))} cy={y(p.amount)} r="3" fill="var(--c-brand)"><title>{`${money(p.amount)} · ${dateTime(p.at)}`}</title></circle>)}
      </svg>
      <figcaption className="mt-1 flex justify-between text-xs text-muted"><span>Primera puja {money(pts[0].amount)}</span><span>{pts.length} {pts.length === 1 ? "puja" : "pujas"} · actual {money(hi)}</span></figcaption>
    </figure>
  );
}
