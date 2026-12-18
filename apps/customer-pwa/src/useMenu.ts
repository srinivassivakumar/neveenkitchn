import { useEffect, useState } from "react";
import type { Menu } from "@nk/types";

export type Connection = "connecting" | "live" | "offline";

const POLL_MS = 5000;
const OFFLINE_AFTER_MS = 16000;

/**
 * Keeps the published menu fresh by checking every ~5 s. The CDN caches GET /api/menu for 2 s,
 * so any number of customers costs the server only a few requests per second, and a change
 * shows up within roughly 2-7 s. (Long-lived SSE streams don't survive the free tunnel at
 * 100 customers; the server still offers /api/menu/events for direct connections.)
 */
export function useMenu() {
  const [menu, setMenu] = useState<Menu | null>(null);
  const [connection, setConnection] = useState<Connection>("connecting");

  useEffect(() => {
    let closed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let lastOk = 0;

    const tick = async () => {
      if (closed) return;
      try {
        const res = await fetch("/api/menu", { cache: "no-cache" });
        if (!res.ok) throw new Error(String(res.status));
        const next = (await res.json()) as Menu;
        if (closed) return;
        lastOk = Date.now();
        setMenu((cur) => (cur && cur.version === next.version ? cur : next));
        setConnection("live");
      } catch {
        if (!closed && Date.now() - lastOk > OFFLINE_AFTER_MS) setConnection("offline");
      }
      if (!closed) timer = setTimeout(tick, POLL_MS + Math.random() * 1500); // jitter spreads the load
    };

    const restart = () => {
      if (timer) clearTimeout(timer);
      void tick();
    };
    const onVisible = () => document.visibilityState === "visible" && restart();

    void tick();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", restart);
    return () => {
      closed = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", restart);
    };
  }, []);

  return { menu, connection };
}
