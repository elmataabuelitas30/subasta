import { MobileMenu } from "./MobileMenu";
import { SearchBox } from "./SearchBox";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/app/actions/auth";
import { NotifBell } from "./NotifBell";
import { ThemeToggle } from "./ThemeControls";

export function Logo({ className = "" }: { className?: string }) {
  return (
    <Link href="/" className={`flex items-center gap-2 ${className}`} aria-label="Ingeserve S.A.S, inicio">
      <span className="flex h-7 w-7 items-center justify-center rounded-md bg-ink text-sm font-bold text-paper">I</span>
      <span className="text-[17px] font-semibold tracking-tight">Ingeserve<span className="ml-1 hidden text-xs font-medium text-muted sm:inline">S.A.S</span></span>
    </Link>
  );
}

export async function Navbar() {
  const sb = await createClient();
  const { data } = await sb.auth.getUser();
  const user = data.user;
  let unread = 0;
  let name = "";
  let isAdmin = false;
  if (user) {
    const [{ count }, { data: p }, { data: rs }] = await Promise.all([
      sb.from("notifications").select("id", { count: "exact", head: true }).eq("read", false),
      sb.from("profiles").select("full_name, role").eq("id", user.id).single(),
      sb.from("user_roles").select("role").eq("user_id", user.id),
    ]);
    const roles = (rs ?? []).map((r) => r.role as string);
    isAdmin = roles.some((r) => ["admin_general", "admin_comercial", "auditor"].includes(r)) || p?.role === "admin";
    unread = count ?? 0;
    name = p?.full_name ?? "";
  }
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper/85 backdrop-blur-md">
      <div className="container-x flex h-16 items-center gap-2 sm:gap-4 lg:gap-8">
        <Logo />
        <form action="/subastas" className="hidden min-w-0 max-w-md flex-1 md:block" role="search">
          <div className="relative">
            <svg aria-hidden className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
            <SearchBox id="nav-q" placeholder="Buscar excavadoras, generadores, camiones…" inputClassName="field !min-h-9 bg-surface pl-9 shadow-none" />
          </div>
        </form>
        <nav className="ml-auto flex items-center gap-0.5 whitespace-nowrap text-[13px] sm:gap-2 sm:text-sm" aria-label="Principal">
          <Link href="/subastas" className="hidden rounded-md px-2 py-2 font-medium text-muted hover:bg-surface hover:text-ink sm:block sm:px-3">Subastas</Link>
          <Link href="/mapa" className="hidden rounded-md px-3 py-2 font-medium text-muted hover:bg-surface hover:text-ink xl:block">Mapa</Link>
          <Link href="/calendario" className="hidden rounded-md px-3 py-2 font-medium text-muted hover:bg-surface hover:text-ink xl:block">Calendario</Link>
          <Link href="/asistente" className="hidden rounded-md px-3 py-2 font-medium text-muted hover:bg-surface hover:text-ink xl:block">Asistente</Link>
          <ThemeToggle loggedIn={!!user} />
          {user ? (
            <>
              <Link href="/vender" className="hidden rounded-md px-3 py-2 font-medium text-muted hover:bg-surface hover:text-ink xl:block">Vender</Link>
              <NotifBell key={unread} userId={user.id} initial={unread} />
              {isAdmin && <Link href="/admin" className="hidden rounded-md px-3 py-2 font-medium text-muted hover:bg-surface hover:text-ink xl:block">Administración</Link>}
              <Link href="/panel" className="btn-ghost !min-h-9 max-w-[5.5rem] truncate sm:max-w-[9rem]">{name.split(" ")[0] || "Mi panel"}</Link>
              <form action={signOut} className="hidden sm:block"><button className="rounded-md px-2 py-2 text-muted hover:text-ink sm:px-3" type="submit">Salir</button></form>
            </>
          ) : (
            <>
              <Link href="/login" className="rounded-md px-2 py-2 font-medium text-muted hover:bg-surface hover:text-ink sm:px-3">Ingresar</Link>
              <Link href="/registro" className="btn-primary !min-h-9 !px-3" aria-label="Crear cuenta"><span className="sm:hidden">Registro</span><span className="hidden sm:inline">Crear cuenta</span></Link>
            </>
          )}
          <MobileMenu
            links={[{ href: "/subastas", label: "Subastas" }, { href: "/mapa", label: "Mapa" }, { href: "/calendario", label: "Calendario" }, { href: "/asistente", label: "Asistente" }, ...(user ? [{ href: "/vender", label: "Vender" }] : []), ...(isAdmin ? [{ href: "/admin", label: "Administración" }] : [])]}
            signOut={user ? <form action={signOut}><button className="w-full rounded-lg px-3 py-2.5 text-left text-sm font-medium text-hot hover:bg-surface" type="submit">Salir</button></form> : undefined}
          />
        </nav>
      </div>
    </header>
  );
}
