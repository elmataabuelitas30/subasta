"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export function NotifBell({ userId, initial }: { userId: string; initial: number }) {
  const [count, setCount] = useState(initial);
  const [toast, setToast] = useState<{ title: string; body: string } | null>(null);

  useEffect(() => setCount(initial), [initial]);
  useEffect(() => {
    const sb = createClient();
    const ch = sb.channel(`notif-${userId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
        (p) => {
          setCount((c) => c + 1);
          setToast({ title: String(p.new.title), body: String(p.new.body) });
          setTimeout(() => setToast(null), 6000);
        })
      .subscribe();
    return () => { sb.removeChannel(ch); };
  }, [userId]);

  return (
    <>
      <Link href="/panel/notificaciones" className="relative rounded-lg px-2 py-2 hover:text-brand" aria-label={`Notificaciones${count ? `, ${count} sin leer` : ""}`}>
        Avisos
        {count > 0 && <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-hot px-1.5 text-center text-[11px] font-bold leading-5 text-white">{count > 9 ? "9+" : count}</span>}
      </Link>
      {toast && (
        <div role="status" className="rise fixed bottom-5 right-5 z-50 max-w-sm rounded-xl border border-line bg-white p-4 shadow-xl">
          <p className="font-semibold">{toast.title}</p>
          <p className="mt-1 text-sm text-muted">{toast.body}</p>
        </div>
      )}
    </>
  );
}
