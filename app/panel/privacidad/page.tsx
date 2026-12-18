import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getAccess } from "@/lib/access";
import { CONSENT_LABEL, DATA_REQUEST_KIND, DATA_REQUEST_STATUS, DOC_TYPES } from "@/lib/legal";
import { dateTime, money } from "@/lib/format";
import { AiControls, CookieControls, OptionalConsent, RequestForm } from "@/components/PrivacyPanel";

export const metadata: Metadata = { title: "Privacidad y datos personales" };
const ACTION: Record<string, string> = { accept_all: "Aceptó todas", reject_optional: "Rechazó opcionales", custom: "Selección personalizada", withdraw: "Retiró las opcionales" };

export default async function Page() {
  const me = (await getAccess())!;
  const sb = await createClient();
  const [{ data: consents }, { data: cookies }, { data: reqs }, { data: company }] = await Promise.all([
    sb.from("consents").select("id, kind, version, granted, accepted_at").eq("user_id", me.userId).order("accepted_at", { ascending: false }),
    sb.from("cookie_consents").select("id, action, preferences, analytics, marketing, cookie_version, created_at").eq("user_id", me.userId).order("created_at", { ascending: false }).limit(20),
    sb.from("data_requests").select("*").eq("user_id", me.userId).order("created_at", { ascending: false }),
    sb.from("companies").select("legal_name, nit").eq("owner_id", me.userId).maybeSingle(),
  ]);
  const { data: aiProfile } = await sb.rpc("my_ai_profile");
  const { data: prefs } = await sb.from("notification_prefs").select("ai_alerts").eq("user_id", me.userId).maybeSingle();
  const ai = (aiProfile ?? { enabled: false }) as { enabled: boolean; categories?: { name: string; weight: number }[]; brands?: string[]; cities?: string[]; price_min?: number | null; price_max?: number | null; searches?: string[]; activity_30d?: number };
  const state = (kind: string) => (consents ?? []).find((c) => c.kind === kind)?.granted === true;
  const p = me.profile;
  const rows: [string, string][] = [
    ["Nombre", p.full_name], ["Correo", me.email], ["Teléfono", p.phone ?? "—"], ["Ciudad", p.city ?? "—"],
    ["Documento", p.document_number ? `${DOC_TYPES[p.document_type ?? ""] ?? p.document_type ?? ""} ${p.document_number}` : "—"],
    ["Dirección", p.address ?? "—"], ["Tipo de cuenta", p.person_type === "juridica" ? "Empresa" : "Persona natural"],
    ...(company ? [["Empresa", `${company.legal_name} · NIT ${company.nit}`] as [string, string]] : []),
    ["Registro", dateTime(p.created_at)], ["Verificación", p.verification_status],
  ];
  return (
    <div className="grid gap-10">
      <div>
        <h1 className="text-2xl font-semibold">Privacidad y datos personales</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">Consulta tus datos, administra tus autorizaciones y ejerce tus derechos como titular (Ley 1581 de 2012). Textos legales en borrador, sujetos a revisión jurídica.</p>
      </div>

      <section className="card p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Mis datos personales</h2><Link href="/panel/perfil" className="text-sm font-medium text-brand hover:underline">Actualizar información →</Link></div>
        <dl className="grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-[10rem_1fr]">{rows.map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="font-medium">{v}</dd></div>)}</dl>
        <p className="mt-4 text-xs text-muted">Para cambiar el documento o el NIT, radica una solicitud de corrección abajo (requiere validación).</p>
        <a href="/api/privacidad/export" className="btn-ghost mt-4">Descargar una copia de mis datos (JSON)</a>
      </section>

      <section className="card p-5">
        <h2 className="font-semibold">Inteligencia artificial y personalización</h2>
        <p className="mb-3 mt-1 text-sm text-muted">Si lo autorizas, aprendo de tus búsquedas, ofertas y subastas que sigues para recomendarte equipos y avisarte de nuevas subastas afines. Solo se usa tu propia actividad en esta plataforma; nunca se muestra a otros usuarios. Puedes desactivarlo y borrar lo aprendido cuando quieras.</p>
        <AiControls enabled={ai.enabled} alerts={prefs?.ai_alerts ?? true} />
        {ai.enabled && (
          <dl className="mt-4 grid gap-x-6 gap-y-1.5 border-t border-line pt-4 text-sm sm:grid-cols-[12rem_1fr]">
            <dt className="text-muted">Categorías de interés</dt><dd className="font-medium">{ai.categories?.length ? ai.categories.map((c) => c.name).join(", ") : "Aún sin datos"}</dd>
            <dt className="text-muted">Marcas</dt><dd className="font-medium">{ai.brands?.length ? ai.brands.join(", ") : "Aún sin datos"}</dd>
            <dt className="text-muted">Ciudades</dt><dd className="font-medium">{ai.cities?.length ? ai.cities.join(", ") : "Aún sin datos"}</dd>
            <dt className="text-muted">Rango de precios</dt><dd className="font-medium">{ai.price_min != null ? `${money(ai.price_min)} – ${money(ai.price_max ?? 0)}` : "Aún sin datos"}</dd>
            <dt className="text-muted">Búsquedas recientes</dt><dd className="font-medium">{ai.searches?.length ? ai.searches.join(" · ") : "Aún sin datos"}</dd>
            <dt className="text-muted">Actividad (30 días)</dt><dd className="font-medium">{ai.activity_30d ?? 0} acciones</dd>
          </dl>
        )}
      </section>

      <section className="card p-5">
        <h2 className="font-semibold">Autorizaciones</h2>
        <div className="mt-2 divide-y divide-line">
          <OptionalConsent kind="comunicaciones_comerciales" label={CONSENT_LABEL.comunicaciones_comerciales} granted={state("comunicaciones_comerciales")} />
          <OptionalConsent kind="publicidad" label={CONSENT_LABEL.publicidad} granted={state("publicidad")} />
        </div>
        <h3 className="mb-2 mt-6 text-sm font-semibold">Historial</h3>
        <ul className="divide-y divide-line text-sm">
          {(consents ?? []).map((c) => (
            <li key={c.id} className="flex flex-wrap justify-between gap-2 py-2"><span>{CONSENT_LABEL[c.kind] ?? c.kind} · <span className="text-muted">versión {c.version} · {c.granted ? "otorgada" : "retirada"}</span></span><span className="text-muted">{dateTime(c.accepted_at)}</span></li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted">Las autorizaciones obligatorias (términos y tratamiento necesario de datos) solo se revocan solicitando la supresión de la cuenta.</p>
      </section>

      <section className="card p-5">
        <h2 className="font-semibold">Cookies</h2>
        <p className="mb-3 mt-1 text-sm text-muted">Las opcionales están desactivadas salvo que las hayas autorizado. Puedes cambiar tu decisión aquí o con «Preferencias de cookies» en el pie de página.</p>
        <CookieControls />
        <h3 className="mb-2 mt-6 text-sm font-semibold">Historial de tu elección</h3>
        {!cookies?.length ? <p className="text-sm text-muted">Aún no hay elecciones asociadas a tu cuenta.</p> : (
          <ul className="divide-y divide-line text-sm">
            {cookies.map((c) => (
              <li key={c.id} className="flex flex-wrap justify-between gap-2 py-2"><span>{ACTION[c.action]} <span className="text-muted">· preferencias {c.preferences ? "sí" : "no"}, analíticas {c.analytics ? "sí" : "no"}, marketing {c.marketing ? "sí" : "no"} · política {c.cookie_version}</span></span><span className="text-muted">{dateTime(c.created_at)}</span></li>
            ))}
          </ul>
        )}
      </section>

      <section className="card p-5">
        <h2 className="font-semibold">Solicitudes sobre mis datos</h2>
        <div className="mt-4 max-w-xl"><RequestForm /></div>
        {!!reqs?.length && (
          <ul className="mt-6 divide-y divide-line text-sm">
            {reqs.map((r) => (
              <li key={r.id} className="grid gap-1 py-3">
                <div className="flex flex-wrap justify-between gap-2"><span className="font-medium">{DATA_REQUEST_KIND[r.kind]}</span><span className="text-muted">{DATA_REQUEST_STATUS[r.status]} · {dateTime(r.created_at)}</span></div>
                <p className="text-muted">{r.details}</p>
                {r.response && <p className="rounded-lg bg-brand-soft px-3 py-2">Respuesta: {r.response}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
