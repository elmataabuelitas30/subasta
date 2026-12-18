import Link from "next/link";
import { getAccess } from "@/lib/access";

export default async function Layout({ children }: { children: React.ReactNode }) {
  const me = await getAccess();
  const TABS = [
    { href: "/panel", label: "Resumen" },
    { href: "/panel/vendedor", label: "Mis subastas" },
    { href: "/panel/activos", label: "Mis activos" },
    ...(me?.roles.includes("inspector") ? [{ href: "/inspector", label: "Inspecciones" }] : []),
    { href: "/panel/verificacion", label: "Verificación" },
    { href: "/panel/notificaciones", label: "Notificaciones" },
    { href: "/panel/perfil", label: "Perfil" },
  ];
  return (
    <div className="container-x py-8">
      <h1 className="text-3xl font-bold">Mi panel</h1>
      <nav className="mb-8 mt-4 flex flex-wrap gap-2 border-b border-line pb-3" aria-label="Secciones del panel">
        {TABS.map((t) => <Link key={t.href} href={t.href} className="btn-ghost !min-h-10">{t.label}</Link>)}
        <Link href="/vender" className="btn-primary !min-h-10 ml-auto">+ Publicar subasta</Link>
      </nav>
      {children}
    </div>
  );
}
