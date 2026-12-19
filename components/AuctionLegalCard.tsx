import Link from "next/link";
import { OWNER_KIND, SALE_MODEL, WHO_DELIVERY, WHO_INVOICE, WHO_PUB, WHO_WARRANTY, type AuctionLegal } from "@/lib/legal";
import { AuctionLegalForm } from "@/components/AuctionLegalForm";

const Pend = () => <span className="rounded bg-amber-50 px-1 text-amber-900">[Pendiente de definir]</span>;
const Row = ({ k, v }: { k: string; v: React.ReactNode }) => <div className="flex justify-between gap-4"><dt className="text-muted">{k}</dt><dd className="text-right font-medium">{v}</dd></div>;

/** Transparencia al comprador: quién vende, quién es el propietario y quién responde de qué. Borrador sujeto a revisión jurídica. */
export function AuctionLegalCard({ auctionId, legal, ownerName, sellerName, sellerId, isAdmin }: {
  auctionId: string; legal: Partial<AuctionLegal> | null; ownerName: string | null; sellerName: string | null; sellerId: string; isAdmin: boolean;
}) {
  const l = legal ?? {};
  const model = l.sale_model ? SALE_MODEL[l.sale_model] : null;
  const v = (m: Record<string, string>, k?: string | null) => (k && m[k] ? m[k] : <Pend />);
  return (
    <section aria-labelledby="quien-vende" className="card p-5 text-sm">
      <h2 id="quien-vende" className="text-lg font-bold">¿Quién vende este activo?</h2>
      <p className="mt-1 text-muted">{model ? model.hint : "La modalidad jurídica de esta operación aún no ha sido definida por INGESERVE."}</p>
      <dl className="mt-4 grid gap-2">
        <Row k="Modalidad" v={model ? model.label : <Pend />} />
        <Row k="Vendedor publicado" v={<Link href={`/vendedor/${sellerId}`} className="text-brand hover:underline">{sellerName ?? "—"}</Link>} />
        <Row k="Propietario del activo" v={<>{v(OWNER_KIND, l.owner_kind)}{l.owner_kind === "other" && ownerName ? ` · ${ownerName}` : ""}</>} />
        <Row k="Responsable de la publicación" v={v(WHO_PUB, l.publication_by)} />
        <Row k="Responsable de la entrega" v={v(WHO_DELIVERY, l.delivery_by)} />
        <Row k="Garantía ofrecida por" v={v(WHO_WARRANTY, l.warranty_by)} />
        {l.warranty_note && <Row k="Condiciones de la garantía" v={l.warranty_note} />}
        <Row k="Responsable de la facturación" v={v(WHO_INVOICE, l.invoicing_by)} />
      </dl>
      <p className="mt-4 text-xs text-muted">El nombre del propietario, cuando es un tercero, solo se muestra al vendedor y al ganador. Información sujeta a revisión jurídica; el compromiso de compraventa recoge estos datos tal como estén al adjudicarse.</p>
      {isAdmin && <AuctionLegalForm auctionId={auctionId} legal={legal} ownerName={ownerName} />}
    </section>
  );
}
