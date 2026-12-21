export const MEALS = ["breakfast", "lunch", "snacks", "dinner"] as const;
export type Meal = (typeof MEALS)[number];

export const MEAL_LABEL: Record<Meal, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  snacks: "Snacks",
  dinner: "Dinner",
};

/** One serving window per meal. A meal goes live by itself while the clock is inside its window. */
export interface MealSetting {
  meal: Meal;
  active: boolean;
  from: string | null; // "HH:MM" 24h
  until: string | null;
}

export interface MenuItem {
  id: number;
  name: string;
  meals: Meal[];
  /** Always null now; kept so apps installed before meals existed keep working. */
  availableFrom: null;
  availableUntil: null;
}

export interface Menu {
  version: number;
  items: MenuItem[];
  meals: MealSetting[];
}

export interface MenuUpdate {
  items: Array<{ name: string; meals?: Meal[] }>;
  /** Omitted by apps installed before meals existed; the saved meal settings are then kept. */
  meals?: MealSetting[];
}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

/** True when minute-of-day `t` is inside [from, until). Windows may cross midnight (22:00-00:30). */
function inside(t: number, from: number, until: number) {
  return from < until ? t >= from && t < until : t >= from || t < until;
}

type Window = Pick<MealSetting, "from" | "until">;

/** Two windows overlap when one of them starts inside the other. */
export function windowsOverlap(a: Window, b: Window): boolean {
  if (!a.from || !a.until || !b.from || !b.until) return false;
  const [a1, a2, b1, b2] = [minutes(a.from), minutes(a.until), minutes(b.from), minutes(b.until)];
  return inside(a1, b1, b2) || inside(b1, a1, a2);
}

/** The first active meal that overlaps `setting`, or null. */
export function findOverlap(settings: MealSetting[], setting: MealSetting): MealSetting | null {
  if (!setting.active) return null;
  return settings.find((s) => s.meal !== setting.meal && s.active && windowsOverlap(s, setting)) ?? null;
}

/** Returns an error message, or null when the update is valid. */
export function validateMenuUpdate(body: unknown): string | null {
  const b = body as MenuUpdate | null;
  const items = b?.items;
  if (!Array.isArray(items)) return "items must be an array";
  if (items.length > 200) return "too many items";
  for (const it of items) {
    if (typeof it?.name !== "string" || !it.name.trim() || it.name.length > 80) return "invalid dish name";
    if (it.meals !== undefined) {
      if (!Array.isArray(it.meals) || it.meals.length === 0) return "each dish needs at least one meal";
      if (it.meals.some((m) => !MEALS.includes(m)) || new Set(it.meals).size !== it.meals.length) return "invalid meal";
    }
  }
  if (b?.meals !== undefined) {
    const s = b.meals;
    if (!Array.isArray(s) || s.length !== MEALS.length) return "meals must list all four meals";
    if (MEALS.some((m) => s.filter((x) => x?.meal === m).length !== 1)) return "meals must list each meal once";
    for (const x of s) {
      for (const t of [x.from, x.until]) {
        if (t !== null && !(typeof t === "string" && HHMM.test(t))) return "invalid time (use HH:MM)";
      }
      if ((x.from === null) !== (x.until === null)) return "set both start and end time";
      if (x.from !== null && x.from === x.until) return "start and end time must differ";
      if (typeof x.active !== "boolean") return "invalid meal setting";
      if (x.active && x.from === null) return `set a time for ${MEAL_LABEL[x.meal]}`;
    }
    for (const x of s) {
      const clash = findOverlap(s, x);
      if (clash) return `${MEAL_LABEL[x.meal]} overlaps ${MEAL_LABEL[clash.meal]}`;
    }
  }
  return null;
}

const nowMinutes = (now: Date) => now.getHours() * 60 + now.getMinutes();

/** The meal being served right now, or null. */
export function liveMeal(settings: MealSetting[], now: Date): Meal | null {
  const t = nowMinutes(now);
  const hit = settings.find((s) => s.active && s.from && s.until && inside(t, minutes(s.from), minutes(s.until)));
  return hit?.meal ?? null;
}

/** The active meal that starts soonest after now (wrapping past midnight), or null. */
export function nextMeal(settings: MealSetting[], now: Date): Meal | null {
  const t = nowMinutes(now);
  let best: { meal: Meal; wait: number } | null = null;
  for (const s of settings) {
    if (!s.active || !s.from || !s.until) continue;
    const wait = (minutes(s.from) - t + 1440) % 1440;
    if (wait > 0 && (!best || wait < best.wait)) best = { meal: s.meal, wait };
  }
  return best?.meal ?? null;
}

/** "15:00" -> "3:00 PM" */
export function formatTime12(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${suffix}`;
}

/** "12:00 PM – 3:00 PM" or null when the meal has no time window. */
export function formatWindow(s: Window): string | null {
  if (!s.from || !s.until) return null;
  return `${formatTime12(s.from)} – ${formatTime12(s.until)}`;
}
