import { createApp } from "./app.js";
import { openDb, seedOwner } from "./database/db.js";
import { startHeartbeat } from "./services/events.js";

const port = Number(process.env.PORT ?? 3000);
const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret || jwtSecret.length < 16) {
  console.error("JWT_SECRET must be set (16+ chars)");
  process.exit(1);
}

const { db } = openDb(process.env.DB_PATH ?? "./data/kitchen.db");
if (process.env.OWNER_USERNAME && process.env.OWNER_PASSWORD) {
  seedOwner(db, process.env.OWNER_USERNAME, process.env.OWNER_PASSWORD);
}

const app = createApp(db, { jwtSecret, staticDir: process.env.STATIC_DIR, ownerDir: process.env.OWNER_DIR });
startHeartbeat();
const server = app.listen(port, () => console.log(`Naveen's Kitchen API on :${port}`));
server.keepAliveTimeout = 65_000;
process.on("SIGTERM", () => server.close(() => process.exit(0)));
