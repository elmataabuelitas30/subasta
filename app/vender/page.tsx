import type { Metadata } from "next";
import Link from "next/link";
import { getCategories } from "@/lib/queries";
import { getAccess } from "@/lib/access";
import { AuctionForm } from "@/components/AuctionForm";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Publicar una subasta" };

export default async function Page({ searchParams }: { searchParams: Promise<{ asset?: string }> }) {
  const { asset: assetId } = await searchParams;
  const [me, categories] = await Promise.all([getAccess(), getCategories()]);
  if (!me) return null; // el proxy ya redirige a /login
  const profile = me.profile;
  // Solo se subastan activos aprobados que no tengan ya una subasta vigente.
  const sb = await createClient();
  const { data: approved } = me.canSell ? await sb.from("assets").select("id,title,description,category,images,location_city").eq("owner_id", me.userId).eq("status", "approved") : { data: [] };
  const { data: busy } = await sb.from("auctions").select("asset_id").eq("seller_id", me.userId).in("status", ["scheduled", "active"]).not("asset_id", "is", null);
  const busyIds = new Set((busy ?? []).map((b) => b.asset_id));
  const available = (approved ?? []).filter((a) => !busyIds.has(a.id));
  const chosen = available.find((a) => a.id === assetId);
  return (
    <div className="container-x max-w-3xl py-10">
      <h1 className="text-3xl font-bold">Publica tu producto</h1>
      <p className="mb-8 mt-1 text-muted">Elige un activo aprobado y define precios y fechas; la subasta aparece de inmediato en el catálogo.</p>
      {profile.suspended ? (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 font-medium text-hot">Tu cuenta está suspendida y no puede publicar.</p>
      ) : !me.canSell ? (
        <div className="card p-6">
          <h2 className="text-lg font-bold">{me.sellerStatus === "suspended" ? "Tus permisos de publicación están suspendidos" : "Necesitas una cuenta de vendedor autorizada"}</h2>
          <p className="mt-2 text-muted">
            {me.sellerStatus === "suspended" ? "Un administrador suspendió tu publicación. Revisa el motivo en tu panel o escríbenos."
              : me.sellerStatus === "pending" ? "Tu solicitud está en revisión. Te avisaremos cuando INGESERVE la resuelva."
              : "Todas las cuentas empiezan como comprador. Para publicar maquinaria o crear subastas, solicita la cuenta de vendedor; INGESERVE la revisa y la aprueba expresamente."}
          </p>
          <Link href="/panel/solicitar-vendedor" className="btn-primary mt-4">{me.sellerStatus === "suspended" || me.sellerStatus === "pending" ? "Ver mi solicitud" : "Solicitar cuenta de vendedor"}</Link>
        </div>
      ) : chosen ? <AuctionForm userId={profile.id} categories={categories} asset={chosen} />
      : (
        <div className="grid gap-3">
          <h2 className="text-lg font-bold">¿Qué activo vas a subastar?</h2>
          {available.length === 0 && (
            <p className="card p-6 text-muted">No tienes activos aprobados disponibles. <Link href="/panel/activos" className="font-semibold text-brand hover:underline">Registra un activo y envíalo a revisión</Link>.</p>
          )}
          {available.map((a) => (
            <Link key={a.id} href={`/vender?asset=${a.id}`} className="card p-4 hover:border-brand"><strong>{a.title}</strong><span className="block text-sm text-muted">{a.location_city}</span></Link>
          ))}
        </div>
      )}
    </div>
  );
}
