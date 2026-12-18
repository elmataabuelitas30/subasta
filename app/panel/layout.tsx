import Link from "next/link";

const TABS = [
  { href: "/panel", label: "Resumen" },
  { href: "/panel/vendedor", label: "Mis subastas" },
  { href: "/panel/verificacion", label: "Verificación" },
  { href: "/panel/notificaciones", label: "Notificaciones" },
  { href: "/panel/perfil", label: "Perfil" },
];

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="container-x py-8">
      <h1 className="text-3xl font-bold">Mi panel</h1>
      <nav className="mb-8 mt-4 flex flex-wrap gap-2 border-b border-line pb-3" aria-label="Secciones del panel">
        {TABS.map((t) => <Link key={t.href} href={t.href} className="btn-ghost !min-h-10">{t.label}</Link>)}
        <Link href="/vender" className="btn-primary !min-h-10 ml-auto">+ Publicar producto</Link>
      </nav>
      {children}
    </div>
  );
}
