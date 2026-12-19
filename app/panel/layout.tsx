import { getAccess } from "@/lib/access";
import { SidebarShell, type NavGroup } from "@/components/SidebarShell";

export default async function Layout({ children }: { children: React.ReactNode }) {
  const me = await getAccess();
  const groups: NavGroup[] = [
    { items: [{ href: "/panel", label: "Resumen" }, { href: "/panel/operaciones", label: "Operaciones" }, { href: "/panel/notificaciones", label: "Notificaciones" }, { href: "/panel/favoritos", label: "Favoritos" }, { href: "/panel/solicitudes", label: "Solicitudes" }] },
    ...(me?.canSell || me?.sellerStatus === "suspended" ? [{ label: "Vender", items: [
      { href: "/panel/vendedor", label: "Mis subastas" }, { href: "/panel/activos", label: "Mis activos" },
    ] }] : []),
    ...(me?.roles.includes("inspector") ? [{ label: "Inspección", items: [{ href: "/inspector", label: "Inspecciones" }] }] : []),
    { label: "Cuenta", items: [{ href: "/panel/verificacion", label: "Verificación" }, ...(me?.canSell ? [] : [{ href: "/panel/solicitar-vendedor", label: "Cuenta de vendedor" }]), { href: "/panel/perfil", label: "Perfil" }, { href: "/panel/aceptaciones", label: "Mis aceptaciones" }, { href: "/panel/documentos", label: "Mis documentos" }, { href: "/panel/privacidad", label: "Privacidad y datos" }] },
  ];
  return (
    <SidebarShell title="Mi panel" subtitle={me?.profile.full_name} groups={groups} action={me?.canSell ? { href: "/vender", label: "Publicar subasta" } : { href: "/panel/solicitar-vendedor", label: "Solicitar cuenta de vendedor" }}>
      {children}
    </SidebarShell>
  );
}
