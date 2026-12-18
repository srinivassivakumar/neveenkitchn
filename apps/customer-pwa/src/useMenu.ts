import { useEffect, useState } from "react";
import type { Menu } from "@nk/types";

export type Connection = "connecting" | "live" | "offline";

/** Loads the published menu, then keeps it fresh over SSE. EventSource reconnects on its own. */
export function useMenu() {
  const [menu, setMenu] = useState<Menu | null>(null);
  const [connection, setConnection] = useState<Connection>("connecting");

  useEffect(() => {
    let closed = false;
    const refetch = () =>
      fetch("/api/menu", { cache: "no-store" })
        .then((r) => r.json())
        .then((m: Menu) => !closed && setMenu(m))
        .catch(() => {});
    refetch();

    const es = new EventSource("/api/menu/events");
    es.onopen = () => setConnection("live");
    es.onerror = () => setConnection("offline");
    es.addEventListener("menu", (e) => {
      setMenu(JSON.parse((e as MessageEvent).data) as Menu);
      setConnection("live");
    });

    const onVisible = () => document.visibilityState === "visible" && refetch();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", refetch);

    return () => {
      closed = true;
      es.close();
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", refetch);
    };
  }, []);

  return { menu, connection };
}
