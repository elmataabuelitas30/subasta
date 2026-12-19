// Centro documental: formato de los textos (editable como texto simple) y utilidades compartidas.
export type LBlock = { t: "heading"; text: string } | { t: "p"; text: string } | { t: "bullets"; items: string[] };

export type LegalDocRow = {
  id: string; slug: string; title: string; kind: string; audience: string; requires_acceptance: boolean; current_version_id: string | null;
};
export type LegalVersionRow = {
  id: string; document_id: string; version: number; label: string; title: string; body: LBlock[]; status: "draft" | "published" | "retired";
  body_sha256: string | null; reviewed_by: string | null; reviewed_on: string | null; published_at: string | null; retired_at: string | null; created_at: string;
};

export const KIND_LABEL: Record<string, string> = {
  terminos: "Términos y condiciones", privacidad: "Política de privacidad", autorizacion_datos: "Autorización de datos", cookies: "Cookies",
  ia: "Inteligencia artificial", seguridad: "Seguridad de la información", subastas: "Reglamento de subastas", compraventa: "Compraventa",
  vendedor: "Acuerdo de vendedores", comprador: "Acuerdo de compradores", propiedad_intelectual: "Propiedad intelectual", pagos: "Pagos", otro: "Otro",
};
export const AUDIENCE_LABEL: Record<string, string> = { all: "Todos los usuarios", buyer: "Compradores", seller: "Vendedores" };
export const STATUS_LABEL: Record<string, string> = { draft: "Borrador", published: "Vigente", retired: "Retirada" };

/** Texto simple → bloques. «# Título» = encabezado; «- ítem» = lista; el resto, párrafos separados por línea en blanco. */
export function parseBody(text: string): LBlock[] {
  const out: LBlock[] = [];
  for (const chunk of text.replace(/\r/g, "").split(/\n\s*\n/)) {
    const lines = chunk.split("\n").map((l) => l.trimEnd()).filter((l) => l.trim());
    let para: string[] = [], items: string[] = [];
    const flushP = () => { if (para.length) out.push({ t: "p", text: para.join(" ").trim() }); para = []; };
    const flushL = () => { if (items.length) out.push({ t: "bullets", items }); items = []; };
    for (const l of lines) {
      if (/^#\s+/.test(l)) { flushP(); flushL(); out.push({ t: "heading", text: l.replace(/^#\s+/, "").trim() }); }
      else if (/^[-•]\s+/.test(l)) { flushP(); items.push(l.replace(/^[-•]\s+/, "").trim()); }
      else { flushL(); para.push(l.trim()); }
    }
    flushP(); flushL();
  }
  return out.filter((b) => (b.t === "bullets" ? b.items.length : b.text.length));
}

export function blocksToText(blocks: LBlock[]): string {
  return blocks.map((b) => (b.t === "heading" ? `# ${b.text}` : b.t === "bullets" ? b.items.map((i) => `- ${i}`).join("\n") : b.text)).join("\n\n");
}

export const shortHash = (h: string | null) => (h ? `${h.slice(0, 12)}…${h.slice(-6)}` : "—");
