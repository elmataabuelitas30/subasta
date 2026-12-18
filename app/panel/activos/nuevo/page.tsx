import type { Metadata } from "next";
import Link from "next/link";
import { getAccess } from "@/lib/access";
import { getCategories, getPlaces } from "@/lib/queries";
import { AssetForm } from "@/components/AssetForm";

export const metadata: Metadata = { title: "Registrar activo" };

export default async function Page() {
  const [me, categories, places] = await Promise.all([getAccess(), getCategories(), getPlaces()]);
  if (!me) return null;
  if (!me.canSell) return <p className="card p-6 text-muted">Registrar activos requiere una cuenta de vendedor autorizada. <Link href="/panel/solicitar-vendedor" className="font-semibold text-brand hover:underline">Solicitar cuenta de vendedor</Link></p>;
  return (
    <div className="max-w-3xl">
      <h2 className="mb-1 text-2xl font-bold">Registrar un activo</h2>
      <p className="mb-6 text-muted">Primero los datos; en el siguiente paso subes los documentos y lo envías a revisión.</p>
      <AssetForm userId={me.userId} categories={categories} places={places} />
    </div>
  );
}
