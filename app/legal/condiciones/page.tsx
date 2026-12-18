import type { Metadata } from "next";
import Link from "next/link";
import { DraftNotice, getCompany, Pending } from "@/components/LegalDraft";

export const metadata: Metadata = { title: "Condiciones generales de venta y pago" };

const SECTIONS = ["Identificación de INGESERVE", "Objeto de la plataforma", "Definiciones", "Naturaleza de la intermediación", "Identificación del vendedor", "Identificación del comprador", "Responsabilidad sobre los activos", "Modalidades de comercialización", "Registro de usuarios", "Verificación de identidad", "Inspección de bienes", "Condiciones de publicación", "Reglas de ofertas", "Carácter vinculante de las ofertas", "Adjudicación", "Ofertas condicionadas", "Garantías de seriedad", "Pagos", "Comisiones", "Gastos administrativos", "Facturación", "Entrega de bienes", "Retiro de maquinaria", "Transporte", "Documentación", "Incumplimientos", "Cláusulas penales", "Cancelaciones", "Controversias", "Protección de datos personales", "Prevención de fraude", "Aceptación electrónica", "Registro de operaciones", "Uso de Blockchain"];

export default async function Page() {
  const c = await getCompany();
  return (
    <article className="container-x max-w-3xl py-12 leading-relaxed">
      <h1 className="text-3xl font-bold">Condiciones generales de venta y pago — <Pending v={c.legal_name} label="razón social" /></h1>
      <p className="mb-6 mt-1 text-sm text-muted">Versión: borrador · Estructura del documento</p>
      <DraftNotice />
      <p className="mb-6"><Link href="/documento/politica/condiciones" className="btn-ghost">Ver y descargar en PDF</Link></p>
      <p className="mb-4">El texto de cada cláusula se redactará en la fase de condiciones comerciales y será revisado por un abogado colombiano antes de publicarse. Estas son las secciones que contendrá:</p>
      <ol className="grid list-decimal gap-1 pl-6 sm:grid-cols-2">{SECTIONS.map((s) => <li key={s}>{s}</li>)}</ol>
      <p className="mt-6 text-sm text-muted">Cada subasta tendrá además sus propias condiciones particulares de venta (precio mínimo, garantía, comisiones, plazos de pago, inspección, ubicación y retiro).</p>
    </article>
  );
}
