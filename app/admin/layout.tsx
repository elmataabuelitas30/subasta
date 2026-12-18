import Link from "next/link";
import { notFound } from "next/navigation";
import { getAccess } from "@/lib/access";

export default async function Layout({ children }: { children: React.ReactNode }) {
  const me = await getAccess();
  if (!me || !(me.isAdmin || me.isAuditor)) notFound();
  const tabs = [
    me.isAdmin && { href: "/admin", label: "Resumen y moderación" },
    me.isAdmin && { href: "/admin/verificaciones", label: "Verificaciones" },
    me.isAdmin && { href: "/admin/activos", label: "Activos e inspecciones" },
    me.isAdmin && { href: "/admin/usuarios", label: "Usuarios y roles" },
    me.isSuper && { href: "/admin/empresa", label: "Datos de la empresa" },
    (me.isSuper || me.isAuditor) && { href: "/admin/auditoria", label: "Auditoría" },
  ].filter(Boolean) as { href: string; label: string }[];
  return (
    <div className="container-x py-8">
      <nav className="mb-8 flex flex-wrap gap-2 border-b border-line pb-3" aria-label="Administración">
        {tabs.map((t) => <Link key={t.href} href={t.href} className="btn-ghost !min-h-10">{t.label}</Link>)}
      </nav>
      {children}
    </div>
  );
}
