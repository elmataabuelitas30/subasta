import { notFound } from "next/navigation";
import { getAccess } from "@/lib/access";
import { SidebarShell, type NavGroup } from "@/components/SidebarShell";

export default async function Layout({ children }: { children: React.ReactNode }) {
  const me = await getAccess();
  if (!me || !(me.isAdmin || me.isAuditor)) notFound();
  const groups: NavGroup[] = [
    ...(me.isAdmin ? [
      { items: [{ href: "/admin", label: "Resumen" }] },
      { label: "Operación", items: [{ href: "/admin/operaciones", label: "Operaciones" }, { href: "/admin/activos", label: "Activos e inspecciones" }, { href: "/admin/verificaciones", label: "Verificaciones" }, { href: "/admin/vendedores", label: "Solicitudes de vendedor" }, { href: "/admin/usuarios", label: "Usuarios y roles" }, { href: "/admin/privacidad", label: "Solicitudes de datos" }] },
    ] : []),
    { label: "Plataforma", items: [
      ...(me.isSuper ? [{ href: "/admin/empresa", label: "Datos de la empresa" }, { href: "/admin/legal", label: "Gestión legal" }, { href: "/admin/condiciones", label: "Condiciones de compraventa" }] : []),
      ...(me.isSuper || me.isAuditor ? [{ href: "/admin/auditoria", label: "Auditoría" }, { href: "/admin/accesos", label: "Accesos e IP" }] : []),
    ] },
  ];
  return <SidebarShell title="Administración" subtitle={me.isSuper ? "Administrador general" : me.isAdmin ? "Administrador" : "Auditor"} groups={groups}>{children}</SidebarShell>;
}
