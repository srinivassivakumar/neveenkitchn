import type { Response } from "express";
import type { Menu } from "@nk/types";

const clients = new Set<Response>();

export function addClient(res: Response, current: Menu) {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.write("retry: 3000\n");
  res.write(`event: menu\ndata: ${JSON.stringify(current)}\n\n`);
  clients.add(res);
  res.on("close", () => clients.delete(res));
}

export function broadcast(menu: Menu) {
  const payload = `event: menu\ndata: ${JSON.stringify(menu)}\n\n`;
  for (const c of clients) c.write(payload);
}

/** Comment lines keep proxies (CloudFront/Funnel/Nginx) from closing idle streams. */
export function startHeartbeat(ms = 15000) {
  const timer = setInterval(() => {
    for (const c of clients) c.write(": ping\n\n");
  }, ms);
  timer.unref();
  return timer;
}

export const clientCount = () => clients.size;
