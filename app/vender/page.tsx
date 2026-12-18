import type { Metadata } from "next";
import { getCategories, getProfile } from "@/lib/queries";
import { AuctionForm } from "@/components/AuctionForm";

export const metadata: Metadata = { title: "Publicar una subasta" };

export default async function Page() {
  const [profile, categories] = await Promise.all([getProfile(), getCategories()]);
  if (!profile) return null; // el proxy ya redirige a /login
  return (
    <div className="container-x max-w-3xl py-10">
      <h1 className="text-3xl font-bold">Publica tu producto</h1>
      <p className="mb-8 mt-1 text-muted">Completa la ficha y tu subasta aparecerá de inmediato en el catálogo.</p>
      {profile.suspended
        ? <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 font-medium text-hot">Tu cuenta está suspendida y no puede publicar.</p>
        : <AuctionForm userId={profile.id} categories={categories} />}
    </div>
  );
}
