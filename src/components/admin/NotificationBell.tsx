"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

export function NotificationBell() {
  const [count, setCount] = useState(0);
  const pathname = usePathname();
  useEffect(() => {
    const controller = new AbortController();
    const refresh = async () => {
      try {
        const response = await fetch("/api/admin/notifications", { cache: "no-store", signal: controller.signal });
        if (response.ok) setCount((await response.json()).count);
      } catch { /* Retry on next poll. */ }
    };
    void refresh();
    const timer = setInterval(() => { if (!document.hidden) void refresh(); }, 30000);
    return () => { clearInterval(timer); controller.abort(); };
  }, [pathname]);
  return <Link href="/admin/notifications" aria-label={`Notifications, ${count} unread`} className="relative ml-auto inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-3 text-sm text-marine-900 hover:bg-marine-50">
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4" /></svg>
    <span className="rounded-full bg-gold-400 px-1.5 text-xs font-semibold" aria-live="polite">{count > 99 ? "99+" : count}</span>
  </Link>;
}
