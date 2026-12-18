import express from "express";
import cors from "cors";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { eq } from "drizzle-orm";
import { validateMenuUpdate } from "@nk/types";
import { Db, users } from "./database/db.js";
import { getMenu, publishMenu } from "./services/menu.js";
import { addClient, broadcast, clientCount } from "./services/events.js";
import { requireOwner } from "./middleware/auth.js";

export interface AppConfig {
  jwtSecret: string;
  staticDir?: string;
  /** Built owner app, served at /owner for trying the owner view in a browser. */
  ownerDir?: string;
}

export function createApp(db: Db, cfg: AppConfig) {
  const app = express();
  app.set("trust proxy", true);
  app.use(cors());
  app.use(express.json({ limit: "100kb" }));

  // Simple per-IP login throttle: 10 attempts / 15 min.
  const attempts = new Map<string, { n: number; reset: number }>();

  app.post("/api/auth/login", (req, res) => {
    const ip = req.ip ?? "?";
    const now = Date.now();
    const a = attempts.get(ip);
    if (a && a.reset > now && a.n >= 10) return res.status(429).json({ error: "too many attempts" });
    const rec = a && a.reset > now ? a : { n: 0, reset: now + 15 * 60_000 };
    rec.n++;
    attempts.set(ip, rec);

    const { username, password } = req.body ?? {};
    const user =
      typeof username === "string" ? db.select().from(users).where(eq(users.username, username)).get() : undefined;
    if (!user || typeof password !== "string" || !bcrypt.compareSync(password, user.passwordHash)) {
      return res.status(401).json({ error: "invalid credentials" });
    }
    attempts.delete(ip);
    const token = jwt.sign({ sub: user.id }, cfg.jwtSecret, { expiresIn: "30d" });
    res.json({ token });
  });

  app.post("/api/auth/logout", requireOwner(cfg.jwtSecret), (_req, res) => res.json({ ok: true }));

  app.post("/api/auth/password", requireOwner(cfg.jwtSecret), (req, res) => {
    const { currentPassword, newPassword } = req.body ?? {};
    const user = db.select().from(users).get();
    if (!user || typeof currentPassword !== "string" || !bcrypt.compareSync(currentPassword, user.passwordHash)) {
      return res.status(401).json({ error: "invalid credentials" });
    }
    if (typeof newPassword !== "string" || newPassword.length < 8) {
      return res.status(400).json({ error: "password must be at least 8 characters" });
    }
    db.update(users).set({ passwordHash: bcrypt.hashSync(newPassword, 10) }).where(eq(users.id, user.id)).run();
    res.json({ ok: true });
  });

  app.get("/api/menu", (_req, res) => {
    // Browsers always revalidate; a CDN may serve the same copy for 2 s so hundreds of
    // customers polling cost the origin only a handful of requests per second.
    res.set("Cache-Control", "public, max-age=0, s-maxage=2");
    res.json(getMenu(db));
  });

  app.put("/api/menu", requireOwner(cfg.jwtSecret), (req, res) => {
    const err = validateMenuUpdate(req.body);
    if (err) return res.status(400).json({ error: err });
    const menu = publishMenu(db, req.body);
    broadcast(menu);
    res.json(menu);
  });

  app.get("/api/menu/events", (_req, res) => addClient(res, getMenu(db)));

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", version: getMenu(db).version, liveClients: clientCount(), uptime: process.uptime() });
  });

  // App shell files must revalidate so CloudFront/browsers pick up new deploys; hashed assets can cache.
  const staticOpts = {
    maxAge: "1h",
    setHeaders: (res: express.Response, filePath: string) => {
      // app shell, manifest and the root-level icons (hashed files under /assets/ stay long-cached)
      if (/(\.html|sw\.js|registerSW\.js|\.webmanifest|[\\/](icon-[^\\/]+|favicon|apple-touch-icon)\.png)$/.test(filePath)) {
        res.setHeader("Cache-Control", "no-cache");
      }
    },
  };

  if (cfg.ownerDir) {
    app.use("/owner", express.static(cfg.ownerDir, staticOpts));
    app.get(/^\/owner(\/.*)?$/, (_req, res) => res.sendFile("index.html", { root: cfg.ownerDir }));
  }

  if (cfg.staticDir) {
    app.use(express.static(cfg.staticDir, staticOpts));
    app.get(/^\/(?!api).*/, (_req, res) => {
      res.setHeader("Cache-Control", "no-cache");
      res.sendFile("index.html", { root: cfg.staticDir });
    });
  }
  return app;
}
