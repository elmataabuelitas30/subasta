/** Se ejecuta antes de pintar: evita el parpadeo. Para usuarios con sesión manda la preferencia guardada en Supabase; para invitados, la local. */
export function ThemeScript({ dbPref }: { dbPref: string | null }) {
  const code = `(function(){try{var d=${JSON.stringify(dbPref)};var k="ingeserve-theme";var p=d||localStorage.getItem(k)||"system";if(p!=="light"&&p!=="dark"&&p!=="system")p="system";if(d){try{localStorage.setItem(k,d)}catch(e){}}var dark=p==="dark"||(p==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);var r=document.documentElement;if(dark)r.classList.add("dark");r.dataset.theme=p}catch(e){}})();`;
  return <script dangerouslySetInnerHTML={{ __html: code }} />;
}
