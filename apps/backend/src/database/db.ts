import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import bcrypt from "bcryptjs";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  username: text("username").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  createdAt: text("created_at").notNull(),
});

export const menuItems = sqliteTable("menu_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  availableFrom: text("available_from"),
  availableUntil: text("available_until"),
  displayOrder: integer("display_order").notNull(),
  /** Comma-separated meals the dish is served in, e.g. "breakfast,snacks". */
  meals: text("meals").notNull().default("lunch"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const mealSettings = sqliteTable("meal_settings", {
  meal: text("meal").primaryKey(),
  active: integer("active").notNull().default(0),
  fromTime: text("from_time"),
  untilTime: text("until_time"),
});

export const menuMetadata = sqliteTable("menu_metadata", {
  id: integer("id").primaryKey(),
  version: integer("version").notNull(),
  lastPublishedAt: text("last_published_at"),
});

export function openDb(path: string) {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const sqlite = new Database(path);
  sqlite.pragma("journal_mode = WAL");
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS menu_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      available_from TEXT,
      available_until TEXT,
      display_order INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS menu_metadata (
      id INTEGER PRIMARY KEY,
      version INTEGER NOT NULL,
      last_published_at TEXT
    );
    CREATE TABLE IF NOT EXISTS meal_settings (
      meal TEXT PRIMARY KEY,
      active INTEGER NOT NULL DEFAULT 0,
      from_time TEXT,
      until_time TEXT
    );
    INSERT OR IGNORE INTO menu_metadata (id, version, last_published_at) VALUES (1, 0, NULL);
    INSERT OR IGNORE INTO meal_settings (meal) VALUES ('breakfast'), ('lunch'), ('snacks'), ('dinner');
  `);
  // Databases created before meals existed: dishes land in lunch until Naveen moves them.
  const cols = sqlite.prepare("PRAGMA table_info(menu_items)").all() as { name: string }[];
  if (!cols.some((c) => c.name === "meals")) {
    sqlite.exec("ALTER TABLE menu_items ADD COLUMN meals TEXT NOT NULL DEFAULT 'lunch'");
  }
  return { sqlite, db: drizzle(sqlite) };
}

export type Db = ReturnType<typeof openDb>["db"];

/** Creates the owner account on first start; never overwrites an existing one. */
export function seedOwner(db: Db, username: string, password: string) {
  const existing = db.select().from(users).all();
  if (existing.length > 0) return;
  db.insert(users)
    .values({ username, passwordHash: bcrypt.hashSync(password, 10), createdAt: new Date().toISOString() })
    .run();
}
