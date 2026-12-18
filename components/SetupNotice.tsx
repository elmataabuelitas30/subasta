export function SetupNotice() {
  return (
    <main className="container-x flex flex-1 items-center justify-center py-20">
      <div className="card max-w-xl p-8">
        <h1 className="text-2xl font-bold">Falta conectar Supabase</h1>
        <p className="mt-3 text-muted">
          Copia <code className="rounded bg-surface px-1.5 py-0.5">.env.example</code> a{" "}
          <code className="rounded bg-surface px-1.5 py-0.5">.env.local</code>, pega la URL y la anon key de tu
          proyecto, aplica las migraciones de <code className="rounded bg-surface px-1.5 py-0.5">supabase/migrations</code>{" "}
          y reinicia <code className="rounded bg-surface px-1.5 py-0.5">npm run dev</code>. Los pasos completos están en el README.
        </p>
      </div>
    </main>
  );
}
