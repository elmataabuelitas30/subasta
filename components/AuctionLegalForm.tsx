"use client";
import { useActionState, useState } from "react";
import { saveAuctionLegal } from "@/app/actions/legal";
import { OWNER_KIND, SALE_MODEL, WHO_DELIVERY, WHO_INVOICE, WHO_PUB, WHO_WARRANTY, type AuctionLegal } from "@/lib/legal";

const Sel = ({ id, label, opts, v, onChange }: { id: string; label: string; opts: Record<string, string>; v: string; onChange?: (x: string) => void }) => (
  <div><label className="label" htmlFor={id}>{label}</label>
    <select id={id} name={id} className="field" defaultValue={v} onChange={(e) => onChange?.(e.target.value)}>
      <option value="">Pendiente de definir</option>
      {Object.entries(opts).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
    </select></div>
);

/** Solo administradores. Nada se inventa: cada campo puede quedar «pendiente». */
export function AuctionLegalForm({ auctionId, legal, ownerName }: { auctionId: string; legal: Partial<AuctionLegal> | null; ownerName: string | null }) {
  const [s, action, pending] = useActionState(saveAuctionLegal.bind(null, auctionId), undefined);
  const [kind, setKind] = useState(legal?.owner_kind ?? "");
  return (
    <form action={action} className="mt-4 grid gap-3 rounded-lg border border-dashed border-line p-4">
      <p className="text-sm font-semibold">Definir ficha jurídica (solo administradores)</p>
      <Sel id="sale_model" label="Modalidad de la operación" v={legal?.sale_model ?? ""} opts={Object.fromEntries(Object.entries(SALE_MODEL).map(([k, x]) => [k, x.label]))} />
      <Sel id="owner_kind" label="Propietario del activo" v={legal?.owner_kind ?? ""} opts={OWNER_KIND} onChange={setKind} />
      {kind === "other" && <div><label className="label" htmlFor="owner_name">Nombre del propietario (tercero)</label><input id="owner_name" name="owner_name" className="field" defaultValue={ownerName ?? ""} /></div>}
      <Sel id="publication_by" label="Responsable de la publicación" v={legal?.publication_by ?? ""} opts={WHO_PUB} />
      <Sel id="delivery_by" label="Responsable de la entrega" v={legal?.delivery_by ?? ""} opts={WHO_DELIVERY} />
      <Sel id="warranty_by" label="Garantía expresamente ofrecida por" v={legal?.warranty_by ?? ""} opts={WHO_WARRANTY} />
      <div><label className="label" htmlFor="warranty_note">Condiciones de la garantía (si la hay)</label><textarea id="warranty_note" name="warranty_note" rows={2} maxLength={500} className="field" defaultValue={legal?.warranty_note ?? ""} /></div>
      <Sel id="invoicing_by" label="Responsable de la facturación" v={legal?.invoicing_by ?? ""} opts={WHO_INVOICE} />
      {s?.error && <p role="alert" className="font-medium text-hot">{s.error}</p>}
      {s?.ok && <p role="status" className="font-medium text-ok">{s.ok}</p>}
      <button className="btn-primary justify-self-start" disabled={pending}>{pending ? "Guardando…" : "Guardar ficha"}</button>
    </form>
  );
}
