import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/app/actions/auth";
import { NotifBell } from "./NotifBell";

export async function Navbar() {
  const sb = await createClient();
  const { data } = await sb.auth.getUser();
  const user = data.user;
  let unread = 0;
  let name = "";
  let isAdmin = false;
  if (user) {
    const [{ count }, { data: p }] = await Promise.all([
      sb.from("notifications").select("id", { count: "exact", head: true }).eq("read", false),
      sb.from("profiles").select("full_name, role").eq("id", user.id).single(),
    ]);
    const { data: rs } = await sb.from("user_roles").select("role").eq("user_id", user.id);
    const roles = (rs ?? []).map((r) => r.role as string);
    isAdmin = roles.some((r) => ["admin_general", "admin_comercial", "auditor"].includes(r));
    unread = count ?? 0;
    name = p?.full_name ?? "";
    isAdmin = isAdmin || p?.role === "admin";
  }
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white/90 backdrop-blur">
      <div className="container-x flex flex-wrap items-center gap-x-6 gap-y-3 py-3">
        <Link href="/" className="text-xl font-extrabold tracking-tight text-brand">Ingeserve<span className="ml-1 text-xs font-bold text-muted">S.A.S</span></Link>
        <form action="/subastas" className="order-3 flex w-full min-w-0 flex-1 sm:order-none sm:w-auto" role="search">
          <label htmlFor="nav-q" className="sr-only">Buscar subastas</label>
          <input id="nav-q" name="q" type="search" placeholder="Busca celulares, motos, relojes…" className="field rounded-r-none" />
          <button className="btn-primary rounded-l-none" type="submit">Buscar</button>
        </form>
        <nav className="ml-auto flex items-center gap-1 text-sm font-semibold sm:gap-3">
          <Link href="/subastas" className="hidden px-2 py-2 hover:text-brand md:block">Explorar</Link>
          <Link href="/vender" className="px-2 py-2 hover:text-brand">Vender</Link>
          {user ? (
            <>
              <NotifBell key={unread} userId={user.id} initial={unread} />
              {isAdmin && <Link href="/admin" className="hidden px-2 py-2 text-hot hover:underline md:block">Admin</Link>}
              <Link href="/panel" className="btn-ghost !min-h-10 max-w-[10rem] truncate">{name.split(" ")[0] || "Mi panel"}</Link>
              <form action={signOut}><button className="px-2 py-2 text-muted hover:text-ink" type="submit">Salir</button></form>
            </>
          ) : (
            <>
              <Link href="/login" className="px-2 py-2 hover:text-brand">Ingresar</Link>
              <Link href="/registro" className="btn-primary !min-h-10">Crear cuenta</Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
