import type { Metadata } from "next";
import Link from "next/link";
import { getCategories } from "@/lib/queries";
import { getAccess } from "@/lib/access";
import { AuctionForm } from "@/components/AuctionForm";

export const metadata: Metadata = { title: "Publicar una subasta" };

export default async function Page() {
  const [me, categories] = await Promise.all([getAccess(), getCategories()]);
  if (!me) return null; // el proxy ya redirige a /login
  const profile = me.profile;
  return (
    <div className="container-x max-w-3xl py-10">
      <h1 className="text-3xl font-bold">Publica tu producto</h1>
      <p className="mb-8 mt-1 text-muted">Completa la ficha y tu subasta aparecerá de inmediato en el catálogo.</p>
      {profile.suspended ? (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 font-medium text-hot">Tu cuenta está suspendida y no puede publicar.</p>
      ) : !me.canSell ? (
        <div className="card p-6">
          <h2 className="text-lg font-bold">Necesitas ser vendedor verificado</h2>
          <p className="mt-2 text-muted">
            {profile.verification_status === "pending" ? "Tu verificación está en revisión. Te avisaremos cuando un administrador la apruebe."
              : profile.verification_status === "approved" ? "Tu identidad está verificada, pero tu cuenta no tiene el rol de vendedor. Escríbenos para habilitarlo."
              : "Para publicar bienes debes verificar tu identidad (y empresa, si aplica) y haber indicado que quieres vender."}
          </p>
          {profile.verification_status !== "pending" && <Link href="/panel/verificacion" className="btn-primary mt-4">Ir a verificación</Link>}
        </div>
      ) : <AuctionForm userId={profile.id} categories={categories} />}
    </div>
  );
}
