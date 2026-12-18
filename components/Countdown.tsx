"use client";
import { useEffect, useState } from "react";
import { remaining } from "@/lib/format";

export function Countdown({ endsAt, className = "" }: { endsAt: string; className?: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [endsAt]);
  if (now === null) return <span className={className} aria-hidden>--:--:--</span>;
  const r = remaining(endsAt, now);
  return (
    <time dateTime={endsAt} className={`${className} tabular-nums ${r.urgent && !r.done ? "text-hot" : ""}`}>
      {r.label}
    </time>
  );
}
