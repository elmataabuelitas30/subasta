"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { clearAiProfile, createDataRequest, resolveDataRequest, setAiAlerts, setAiPersonalization, setOptionalConsent } from "@/app/actions/privacy";
import { persistConsent } from "./CookieConsent";
import { saveLocal, OPEN_EVENT } from "@/lib/consent";
import { DATA_REQUEST_KIND } from "@/lib/legal";

type Msg = { e?: string; ok?: string };
const Note = ({ m }: { m: Msg }) => m.e ? <p role="alert" className="text-sm font-medium text-hot">{m.e}</p> : m.ok ? <p role="status" className="text-sm font-medium text-ok">{m.ok}</p> : null;

export function OptionalConsent({ kind, label, granted }: { kind: "comunicaciones_comerciales" | "publicidad"; label: string; granted: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [m, setM] = useState<Msg>({});
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div><p className="text-sm font-medium">{label}</p><p className="text-xs text-muted">{granted ? "Autorizada" : "No autorizada"} · voluntaria, puedes cambiarla cuando quieras</p></div>
      <div className="flex items-center gap-3">
        <Note m={m} />
        <button className={granted ? "btn-danger !min-h-9" : "btn-ghost !min-h-9"} disabled={pending}
          onClick={() => start(async () => { const r = await setOptionalConsent(kind, !granted); setM({ e: r?.error, ok: r?.ok }); if (r?.ok) router.refresh(); })}>
          {granted ? "Retirar autorización" : "Otorgar autorización"}
        </button>
      </div>
    </div>
  );
}

export function CookieControls() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex flex-wrap gap-2">
      <button className="btn-ghost" onClick={() => window.dispatchEvent(new Event(OPEN_EVENT))}>Modificar mis preferencias de cookies</button>
      <button className="btn-danger" disabled={busy} onClick={async () => {
        setBusy(true); const c = { preferences: false, analytics: false, marketing: false };
        saveLocal(c); await persistConsent(c, "withdraw"); setBusy(false); router.refresh();
      }}>Retirar todas las cookies opcionales</button>
    </div>
  );
}

export function RequestForm() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [m, setM] = useState<Msg>({});
  const [kind, setKind] = useState("consulta");
  const [details, setDetails] = useState("");
  return (
    <form className="grid gap-3" onSubmit={(e) => {
      e.preventDefault();
      start(async () => { const r = await createDataRequest(kind, details); setM({ e: r?.error, ok: r?.ok }); if (r?.ok) { setDetails(""); router.refresh(); } });
    }}>
      <div><label className="label" htmlFor="rq-kind">Tipo de solicitud</label>
        <select id="rq-kind" className="field" value={kind} onChange={(e) => setKind(e.target.value)}>{Object.entries(DATA_REQUEST_KIND).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></div>
      {kind === "supresion" && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">La supresión procede cuando legalmente corresponda. No se pueden borrar los registros que la ley o un contrato obligan a conservar (por ejemplo, operaciones de compraventa y auditoría).</p>}
      <div><label className="label" htmlFor="rq-details">Detalle</label><textarea id="rq-details" className="field min-h-24 py-2" value={details} onChange={(e) => setDetails(e.target.value)} maxLength={2000} /></div>
      <div className="flex flex-wrap items-center gap-3"><button className="btn-primary" disabled={pending} type="submit">{pending ? "Enviando…" : "Radicar solicitud"}</button><Note m={m} /></div>
    </form>
  );
}

export function ResolveForm({ id }: { id: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [m, setM] = useState<Msg>({});
  const [resp, setResp] = useState("");
  const go = (status: string) => start(async () => { const r = await resolveDataRequest(id, status, resp); setM({ e: r?.error, ok: r?.ok }); if (r?.ok) router.refresh(); });
  return (
    <div className="grid gap-2">
      <textarea aria-label="Respuesta al titular" className="field min-h-20 py-2" placeholder="Respuesta para el titular" value={resp} onChange={(e) => setResp(e.target.value)} maxLength={2000} />
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn-ghost !min-h-9" disabled={pending} onClick={() => go("in_progress")}>En trámite</button>
        <button className="btn-primary !min-h-9" disabled={pending} onClick={() => go("resolved")}>Resolver</button>
        <button className="btn-danger !min-h-9" disabled={pending} onClick={() => go("rejected")}>No procede</button>
        <Note m={m} />
      </div>
    </div>
  );
}

export function AiControls({ enabled, alerts }: { enabled: boolean; alerts: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [m, setM] = useState<Msg>({});
  const run = (f: () => Promise<{ error?: string; ok?: string } | undefined>) => start(async () => { const r = await f(); setM({ e: r?.error, ok: r?.ok }); if (r?.ok) router.refresh(); });
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><p className="text-sm font-medium">Personalización con inteligencia artificial</p><p className="text-xs text-muted">{enabled ? "Activada" : "Desactivada"} · voluntaria; no es requisito para usar la plataforma</p></div>
        <button className={enabled ? "btn-danger !min-h-9" : "btn-ghost !min-h-9"} disabled={pending} onClick={() => run(() => setAiPersonalization(!enabled))}>{enabled ? "Desactivar y borrar mi perfil" : "Activar personalización"}</button>
      </div>
      {enabled && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
          <p className="text-sm">Alertas inteligentes (nuevas subastas afines a mis intereses): <strong>{alerts ? "activas" : "apagadas"}</strong></p>
          <div className="flex gap-2">
            <button className="btn-ghost !min-h-9" disabled={pending} onClick={() => run(() => setAiAlerts(!alerts))}>{alerts ? "Apagar alertas" : "Activar alertas"}</button>
            <button className="btn-ghost !min-h-9" disabled={pending} onClick={() => run(() => clearAiProfile())}>Borrar lo aprendido</button>
          </div>
        </div>
      )}
      <Note m={m} />
    </div>
  );
}
