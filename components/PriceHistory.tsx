import { money } from "@/lib/format";

type Pt = { amount: number; at: string };

const TZ = "America/Bogota";
const dayHour = (t: number) =>
  new Intl.DateTimeFormat("es-CO", { timeZone: TZ, day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(t));
const hourOnly = (t: number) =>
  new Intl.DateTimeFormat("es-CO", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(t));
const sameDay = (a: number, b: number) =>
  new Intl.DateTimeFormat("es-CO", { timeZone: TZ, dateStyle: "short" }).format(new Date(a)) === new Intl.DateTimeFormat("es-CO", { timeZone: TZ, dateStyle: "short" }).format(new Date(b));
/** Precio abreviado para el eje: $95 M, $1.250 M, $850 mil. */
const short = (v: number) => (v >= 1e6 ? `$${(v / 1e6).toLocaleString("es-CO", { maximumFractionDigits: 1 })} M` : `$${Math.round(v / 1e3).toLocaleString("es-CO")} mil`);

/**
 * Evolución del precio de esta subasta con las pujas reales: eje vertical = precio, eje horizontal = hora de cada puja.
 * El precio se mantiene hasta que llega la siguiente puja, por eso la línea es escalonada. Sin pujas no se dibuja nada inventado.
 */
export function PriceHistory({ start, points }: { start: number; points: Pt[] }) {
  if (!points.length) return <p className="text-sm text-muted">Aún no hay pujas: el precio inicial es {money(start)}.</p>;
  const pts = [...points].sort((a, b) => +new Date(a.at) - +new Date(b.at));
  const times = pts.map((p) => +new Date(p.at));
  const W = 600, H = 230, L = 62, R = 16, T = 14, B = 44;
  const t0 = times[0], t1 = times[times.length - 1];
  const span = t1 - t0;
  const lo = Math.min(start, ...pts.map((p) => p.amount));
  const hi = Math.max(...pts.map((p) => p.amount));
  const pad = hi === lo ? Math.max(hi * 0.05, 1) : (hi - lo) * 0.08;
  const vMin = lo - pad > 0 ? lo - pad : lo, vMax = hi + pad;
  const x = (t: number) => (span === 0 ? L + (W - L - R) / 2 : L + ((t - t0) / span) * (W - L - R));
  const y = (v: number) => T + (1 - (v - vMin) / (vMax - vMin)) * (H - T - B);

  // Línea escalonada: el precio sube en el instante de cada puja y se mantiene hasta la siguiente.
  let d = `M${x(times[0]).toFixed(1)},${y(pts[0].amount).toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) d += ` L${x(times[i]).toFixed(1)},${y(pts[i - 1].amount).toFixed(1)} L${x(times[i]).toFixed(1)},${y(pts[i].amount).toFixed(1)}`;

  const yTicks = Array.from({ length: 4 }, (_, i) => vMin + ((vMax - vMin) * i) / 3);
  const nT = span === 0 ? 1 : Math.min(4, pts.length);
  const tTicks = nT === 1 ? [t0] : Array.from({ length: nT }, (_, i) => t0 + (span * i) / (nT - 1));
  const multiDay = !sameDay(t0, t1);
  const last = pts[pts.length - 1];

  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img"
        aria-label={`Precio de ${money(pts[0].amount)} a ${money(hi)} en ${pts.length} pujas, entre ${dayHour(t0)} y ${dayHour(t1)}`}>
        {yTicks.map((v, i) => (
          <g key={i}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--c-line)" strokeWidth="1" />
            <text x={L - 8} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--c-muted)">{short(v)}</text>
          </g>
        ))}
        {start !== pts[0].amount && start >= vMin && start <= vMax && (
          <g>
            <line x1={L} x2={W - R} y1={y(start)} y2={y(start)} stroke="var(--c-muted)" strokeWidth="1" strokeDasharray="4 4" />
            <text x={W - R} y={y(start) - 4} textAnchor="end" fontSize="10" fill="var(--c-muted)">Precio inicial</text>
          </g>
        )}
        <path d={d} fill="none" stroke="var(--c-brand)" strokeWidth="2" strokeLinejoin="round" />
        {pts.map((p, i) => (
          <circle key={i} cx={x(times[i])} cy={y(p.amount)} r="4" fill="var(--c-brand)">
            <title>{`${money(p.amount)} · ${dayHour(times[i])}`}</title>
          </circle>
        ))}
        <text x={Math.min(x(times[times.length - 1]), W - R)} y={y(last.amount) - 10} textAnchor={span === 0 ? "middle" : "end"} fontSize="11" fontWeight="600" fill="var(--c-ink)">{money(last.amount)}</text>
        {tTicks.map((t, i) => (
          <g key={i}>
            <line x1={x(t)} x2={x(t)} y1={H - B} y2={H - B + 4} stroke="var(--c-muted)" />
            <text x={x(t)} y={H - B + 18} textAnchor={nT === 1 ? "middle" : i === 0 ? "start" : i === nT - 1 ? "end" : "middle"} fontSize="11" fill="var(--c-muted)">{multiDay ? dayHour(t) : hourOnly(t)}</text>
          </g>
        ))}
        <text x={L + (W - L - R) / 2} y={H - 4} textAnchor="middle" fontSize="10" fill="var(--c-muted)">
          {multiDay ? "Fecha y hora de cada puja (hora de Colombia)" : `Hora de cada puja · ${new Intl.DateTimeFormat("es-CO", { timeZone: TZ, dateStyle: "medium" }).format(new Date(t0))} (hora de Colombia)`}
        </text>
      </svg>
      <figcaption className="mt-1 flex justify-between text-xs text-muted">
        <span>Primera puja {money(pts[0].amount)} · {dayHour(t0)}</span>
        <span>{pts.length} {pts.length === 1 ? "puja" : "pujas"} · actual {money(hi)}</span>
      </figcaption>
    </figure>
  );
}
