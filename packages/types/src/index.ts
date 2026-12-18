export interface MenuItem {
  id: number;
  name: string;
  availableFrom: string | null; // "HH:MM" 24h
  availableUntil: string | null;
}

export interface Menu {
  version: number;
  items: MenuItem[];
}

export interface MenuUpdate {
  items: Array<{ name: string; availableFrom: string | null; availableUntil: string | null }>;
}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Returns an error message, or null when the update is valid. */
export function validateMenuUpdate(body: unknown): string | null {
  const items = (body as MenuUpdate | null)?.items;
  if (!Array.isArray(items)) return "items must be an array";
  if (items.length > 200) return "too many items";
  for (const it of items) {
    if (typeof it?.name !== "string" || !it.name.trim() || it.name.length > 80) return "invalid dish name";
    for (const t of [it.availableFrom, it.availableUntil]) {
      if (t !== null && !(typeof t === "string" && HHMM.test(t))) return "invalid time (use HH:MM)";
    }
    if ((it.availableFrom === null) !== (it.availableUntil === null)) return "set both start and end time";
  }
  return null;
}

/** "15:00" -> "3:00 PM" */
export function formatTime12(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${suffix}`;
}

/** "12:00 PM - 3:00 PM" or null when the dish has no time window. */
export function formatWindow(item: Pick<MenuItem, "availableFrom" | "availableUntil">): string | null {
  if (!item.availableFrom || !item.availableUntil) return null;
  return `${formatTime12(item.availableFrom)} – ${formatTime12(item.availableUntil)}`;
}
