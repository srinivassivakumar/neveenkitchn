import { describe, it, expect, beforeEach } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { openDb, seedOwner } from "../src/database/db.js";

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
          { name: "Veg Meals", availableFrom: "12:00", availableUntil: "15:00" },
          { name: "Samosa", availableFrom: null, availableUntil: null },
        ],
      });
    expect(put.status).toBe(200);
    expect(put.body.version).toBe(1);
    const get = await request(app).get("/api/menu");
    expect(get.body.items.map((i: { name: string }) => i.name)).toEqual(["Veg Meals", "Samosa"]);
  });

  it("validates input", async () => {
    const token = await login(app);
    const r = await request(app)
      .put("/api/menu")
      .set("Authorization", `Bearer ${token}`)
      .send({ items: [{ name: "", availableFrom: null, availableUntil: null }] });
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
});
