import { describe, it, expect, beforeEach } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { openDb, seedOwner } from "../src/database/db.js";
import { liveMeal, nextMeal, windowsOverlap, type MealSetting } from "@nk/types";
import Database from "better-sqlite3";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getMenu } from "../src/services/menu.js";

function setup() {
  const { db } = openDb(":memory:");
  seedOwner(db, "naveen", "secret-pass-1");
  return createApp(db, { jwtSecret: "test-secret-0123456789" });
}

async function login(app: ReturnType<typeof setup>) {
  const { body } = await request(app).post("/api/auth/login").send({ username: "naveen", password: "secret-pass-1" });
  return body.token as string;
}

describe("API", () => {
  let app: ReturnType<typeof setup>;
  beforeEach(() => {
    app = setup();
  });

  it("health works", async () => {
    const r = await request(app).get("/api/health");
    expect(r.body.status).toBe("ok");
  });

  it("rejects bad login and unauthenticated PUT", async () => {
    expect((await request(app).post("/api/auth/login").send({ username: "naveen", password: "x" })).status).toBe(401);
    expect((await request(app).put("/api/menu").send({ items: [] })).status).toBe(401);
  });

  it("publishes menu, bumps version, serves it publicly", async () => {
    const token = await login(app);
    const put = await request(app)
      .put("/api/menu")
      .set("Authorization", `Bearer ${token}`)
      .send({
        items: [
          { name: "Veg Meals", meals: ["lunch"] },
          { name: "Tea", meals: ["breakfast", "lunch", "snacks", "dinner"] },
        ],
      });
    expect(put.status).toBe(200);
    expect(put.body.version).toBe(1);
    const get = await request(app).get("/api/menu");
    expect(get.body.items.map((i: { name: string }) => i.name)).toEqual(["Veg Meals", "Tea"]);
    expect(get.body.items[1].meals).toEqual(["breakfast", "lunch", "snacks", "dinner"]);
    expect(get.body.meals).toHaveLength(4);
  });

  it("validates input", async () => {
    const token = await login(app);
    const r = await request(app)
      .put("/api/menu")
      .set("Authorization", `Bearer ${token}`)
      .send({ items: [{ name: "", meals: ["lunch"] }] });
    expect(r.status).toBe(400);
  });

  it("changes password", async () => {
    const token = await login(app);
    const r = await request(app)
      .post("/api/auth/password")
      .set("Authorization", `Bearer ${token}`)
      .send({ currentPassword: "secret-pass-1", newPassword: "another-pass-2" });
    expect(r.status).toBe(200);
    const again = await request(app).post("/api/auth/login").send({ username: "naveen", password: "another-pass-2" });
    expect(again.status).toBe(200);
  });

  const settings = (over: Partial<Record<string, Partial<MealSetting>>>): MealSetting[] =>
    (["breakfast", "lunch", "snacks", "dinner"] as const).map((meal) => ({
      meal,
      active: false,
      from: null,
      until: null,
      ...over[meal],
    }));

  it("saves per-meal times and rejects overlapping or incomplete ones", async () => {
    const token = await login(app);
    const put = (body: object) => request(app).put("/api/menu").set("Authorization", `Bearer ${token}`).send(body);
    const ok = await put({
      items: [{ name: "Idli", meals: ["breakfast"] }],
      meals: settings({ breakfast: { active: true, from: "07:00", until: "10:00" }, lunch: { active: true, from: "12:00", until: "15:00" } }),
    });
    expect(ok.status).toBe(200);
    expect(ok.body.meals[0]).toEqual({ meal: "breakfast", active: true, from: "07:00", until: "10:00" });

    const clash = await put({
      items: [],
      meals: settings({ breakfast: { active: true, from: "07:00", until: "11:00" }, lunch: { active: true, from: "10:30", until: "15:00" } }),
    });
    expect(clash.status).toBe(400);
    expect(clash.body.error).toMatch(/overlaps/);

    expect((await put({ items: [], meals: settings({ dinner: { active: true } }) })).status).toBe(400);
    expect((await put({ items: [{ name: "X", meals: [] }] })).status).toBe(400);
  });

  it("old apps that send no meals keep the saved meal setup", async () => {
    const token = await login(app);
    const put = (body: object) => request(app).put("/api/menu").set("Authorization", `Bearer ${token}`).send(body);
    await put({
      items: [{ name: "Idli", meals: ["breakfast"] }],
      meals: settings({ breakfast: { active: true, from: "07:00", until: "10:00" } }),
    });
    const r = await put({
      items: [
        { name: "Idli", availableFrom: null, availableUntil: null },
        { name: "Biryani", availableFrom: "12:00", availableUntil: "15:00" },
      ],
    });
    expect(r.status).toBe(200);
    expect(r.body.items.map((i: { meals: string[] }) => i.meals)).toEqual([["breakfast"], ["lunch"]]);
    expect(r.body.meals[0].active).toBe(true);
  });

  it("upgrades a database created before meals existed", () => {
    const dir = mkdtempSync(join(tmpdir(), "nk-"));
    const file = join(dir, "old.db");
    const old = new Database(file);
    old.exec(`CREATE TABLE menu_items (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, available_from TEXT,
      available_until TEXT, display_order INTEGER NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
      INSERT INTO menu_items (name, display_order, created_at, updated_at) VALUES ('Egg Puff', 0, 'x', 'x');`);
    old.close();
    const { db, sqlite } = openDb(file);
    const menu = getMenu(db);
    expect(menu.items[0]).toMatchObject({ name: "Egg Puff", meals: ["lunch"] });
    expect(menu.meals).toHaveLength(4);
    sqlite.close();
    rmSync(dir, { recursive: true, force: true });
  });
});

describe("meal clock", () => {
  const at = (h: number, m = 0) => new Date(2026, 0, 5, h, m);
  const s = (over: Parameters<typeof mk>[0]) => mk(over);
  function mk(over: Record<string, { from: string; until: string }>): MealSetting[] {
    return (["breakfast", "lunch", "snacks", "dinner"] as const).map((meal) => ({
      meal,
      active: !!over[meal],
      from: over[meal]?.from ?? null,
      until: over[meal]?.until ?? null,
    }));
  }
  const day = s({
    breakfast: { from: "07:00", until: "10:00" },
    lunch: { from: "12:00", until: "15:00" },
    dinner: { from: "22:00", until: "00:30" },
  });

  it("picks the live meal and handles midnight", () => {
    expect(liveMeal(day, at(8))).toBe("breakfast");
    expect(liveMeal(day, at(10))).toBeNull();
    expect(liveMeal(day, at(23, 59))).toBe("dinner");
    expect(liveMeal(day, at(0, 15))).toBe("dinner");
    expect(liveMeal(day, at(0, 30))).toBeNull();
  });

  it("finds the next meal, wrapping past midnight", () => {
    expect(nextMeal(day, at(10, 30))).toBe("lunch");
    expect(nextMeal(day, at(23))).toBe("breakfast");
  });

  it("detects overlaps", () => {
    expect(windowsOverlap({ from: "07:00", until: "10:00" }, { from: "09:59", until: "12:00" })).toBe(true);
    expect(windowsOverlap({ from: "07:00", until: "10:00" }, { from: "10:00", until: "12:00" })).toBe(false);
    expect(windowsOverlap({ from: "22:00", until: "01:00" }, { from: "00:30", until: "02:00" })).toBe(true);
  });
});
