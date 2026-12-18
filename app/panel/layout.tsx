import { getAccess } from "@/lib/access";
import { SidebarShell, type NavGroup } from "@/components/SidebarShell";

export default async function Layout({ children }: { children: React.ReactNode }) {
  const me = await getAccess();
  const groups: NavGroup[] = [
    { items: [{ href: "/panel", label: "Resumen" }, { href: "/panel/operaciones", label: "Operaciones" }, { href: "/panel/notificaciones", label: "Notificaciones" }] },
    { label: "Vender", items: [
      { href: "/panel/vendedor", label: "Mis subastas" }, { href: "/panel/activos", label: "Mis activos" },
      ...(me?.roles.includes("inspector") ? [{ href: "/inspector", label: "Inspecciones" }] : []),
    ] },
    { label: "Cuenta", items: [{ href: "/panel/verificacion", label: "Verificación" }, { href: "/panel/perfil", label: "Perfil" }, { href: "/panel/documentos", label: "Mis documentos" }, { href: "/panel/privacidad", label: "Privacidad y datos" }] },
  ];
  return (
    <SidebarShell title="Mi panel" subtitle={me?.profile.full_name} groups={groups} action={{ href: "/vender", label: "Publicar subasta" }}>
      {children}
    </SidebarShell>
  );
}
