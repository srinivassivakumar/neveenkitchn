// Simulates N customers watching the live menu while the owner publishes changes.
//
//   OWNER_USER=naveen OWNER_PASS=... node scripts/load-test.mjs https://host 100 [publishes=3] [holdSeconds=0]
//
// Each simulated customer opens GET /api/menu/events (like the PWA does), reads SSE frames,
// and records how long each published version took to reach it. Publishes REAL menu changes
// as the owner, then restores the original menu at the end.
const [base, nArg, pubArg, holdArg] = process.argv.slice(2);
if (!base || !nArg) {
  console.error("usage: node scripts/load-test.mjs <baseUrl> <clients> [publishes] [holdSeconds]");
  process.exit(1);
}
const N = Number(nArg);
const PUBLISHES = Number(pubArg ?? 3);
const HOLD = Number(holdArg ?? 0);
const RAMP = Number(process.env.RAMP_MS ?? 20); // ms between new customers
const { OWNER_USER, OWNER_PASS } = process.env;
if (!OWNER_USER || !OWNER_PASS) {
  console.error("set OWNER_USER and OWNER_PASS");
  process.exit(1);
}

const sent = new Map(); // version -> publish timestamp
const clients = Array.from({ length: N }, (_, i) => ({ id: i, connected: false, dropped: 0, seen: new Map(), pings: 0, bytes: 0 }));

const MODE = process.env.MODE ?? "sse"; // "sse" = long-lived streams, "poll" = what the customer app does

async function pollClient(c, signal) {
  while (!signal.aborted) {
    try {
      const res = await fetch(`${base}/api/menu`, { signal, headers: { "Cache-Control": "no-cache" } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const v = (await res.json()).version;
      c.connected = true;
      if (!c.seen.has(v)) c.seen.set(v, Date.now());
    } catch {
      if (signal.aborted) return;
      c.connected = false;
      c.dropped++; // a failed poll counts as a drop
    }
    await new Promise((r) => setTimeout(r, 5000 + Math.random() * 1500));
  }
}

async function openClient(c, signal) {
  if (MODE === "poll") return pollClient(c, signal);
  for (;;) {
    try {
      const res = await fetch(`${base}/api/menu/events`, { signal, headers: { Accept: "text/event-stream" } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      c.connected = true;
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        c.bytes += value.length;
        buf += dec.decode(value, { stream: true });
        let idx;
        while ((idx = buf.indexOf("\n\n")) >= 0) {
          const frame = buf.slice(0, idx);
          buf = buf.slice(idx + 2);
          if (frame.startsWith(": ping")) c.pings++;
          const m = /^data: (.*)$/m.exec(frame);
          if (m) {
            const v = JSON.parse(m[1]).version;
            if (!c.seen.has(v)) c.seen.set(v, Date.now());
          }
        }
      }
      c.connected = false;
      c.dropped++;
    } catch (e) {
      if (signal.aborted) return;
      c.connected = false;
      c.dropped++;
    }
    await new Promise((r) => setTimeout(r, 1000)); // EventSource-style reconnect
  }
}

const api = async (path, opts = {}, token) => {
  const r = await fetch(base + path, {
    ...opts,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  if (!r.ok) throw new Error(`${path} -> HTTP ${r.status}`);
  return r.json();
};

const pct = (arr, p) => arr.sort((a, b) => a - b)[Math.min(arr.length - 1, Math.floor((p / 100) * arr.length))];

const ac = new AbortController();
const t0 = Date.now();
clients.forEach((c, i) => setTimeout(() => openClient(c, ac.signal), i * RAMP)); // ramp between connects

await new Promise((r) => setTimeout(r, N * RAMP + 6000));
const connected = clients.filter((c) => c.connected).length;
console.log(`connected: ${connected}/${N} after ${((Date.now() - t0) / 1000).toFixed(1)}s`);

const { token } = await api("/api/auth/login", { method: "POST", body: JSON.stringify({ username: OWNER_USER, password: OWNER_PASS }) });
const original = await api("/api/menu");
const originalItems = original.items.map(({ name, meals }) => ({ name, meals }));
const originalMeals = original.meals;

const lat = [];
let missed = 0;
for (let k = 1; k <= PUBLISHES; k++) {
  const items = [
    ...originalItems,
    { name: `Load test dish ${k}`, meals: k % 2 ? ["lunch"] : ["breakfast", "dinner"] },
  ];
  const ts = Date.now();
  const menu = await api("/api/menu", { method: "PUT", body: JSON.stringify({ items, meals: originalMeals }) }, token);
  sent.set(menu.version, ts);
  await new Promise((r) => setTimeout(r, MODE === "poll" ? 11000 : 4000));
  for (const c of clients) {
    const got = c.seen.get(menu.version);
    if (got) lat.push(got - ts);
    else if (c.connected) missed++;
  }
  console.log(`publish ${k} (v${menu.version}): delivered to ${clients.filter((c) => c.seen.has(menu.version)).length}/${connected} connected clients`);
}

if (HOLD > 0) {
  console.log(`holding ${N} streams for ${HOLD}s ...`);
  await new Promise((r) => setTimeout(r, HOLD * 1000));
}

await api("/api/menu", { method: "PUT", body: JSON.stringify({ items: originalItems, meals: originalMeals }) }, token); // restore
await new Promise((r) => setTimeout(r, 3000));
ac.abort();

const dropped = clients.reduce((a, c) => a + c.dropped, 0);
const pings = clients.reduce((a, c) => a + c.pings, 0);
console.log("--- result");
console.log(`clients: ${N}, connected at publish time: ${connected}`);
console.log(`updates expected: ${connected * PUBLISHES}, delivered: ${lat.length}, missed: ${missed}`);
if (lat.length) console.log(`delivery latency ms  p50=${pct(lat, 50)}  p95=${pct(lat, 95)}  max=${Math.max(...lat)}`);
console.log(`stream drops/reconnects: ${dropped}, keep-alive pings received: ${pings}`);
console.log(`menu restored to version ${(await api("/api/menu")).version}`);
process.exit(missed === 0 && dropped === 0 && connected === N ? 0 : 2);
