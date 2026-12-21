import { eq } from "drizzle-orm";
import { MEALS, type Meal, type MealSetting, type Menu, type MenuUpdate } from "@nk/types";
import { Db, mealSettings, menuItems, menuMetadata } from "../database/db.js";

const parseMeals = (csv: string): Meal[] => MEALS.filter((m) => csv.split(",").includes(m));

function getSettings(db: Db): MealSetting[] {
  const rows = db.select().from(mealSettings).all();
  return MEALS.map((meal) => {
    const r = rows.find((x) => x.meal === meal);
    return { meal, active: !!r?.active, from: r?.fromTime ?? null, until: r?.untilTime ?? null };
  });
}

export function getMenu(db: Db): Menu {
  const meta = db.select().from(menuMetadata).where(eq(menuMetadata.id, 1)).get();
  const items = db.select().from(menuItems).orderBy(menuItems.displayOrder).all();
  return {
    version: meta?.version ?? 0,
    items: items.map((i) => ({
      id: i.id,
      name: i.name,
      meals: parseMeals(i.meals),
      availableFrom: null,
      availableUntil: null,
    })),
    meals: getSettings(db),
  };
}

/** Replaces the whole menu in one transaction and bumps the version. */
export function publishMenu(db: Db, update: MenuUpdate): Menu {
  db.transaction((tx) => {
    const now = new Date().toISOString();
    // Apps installed before meals existed send no meals: keep a known dish where it is, else put it in lunch.
    const known = new Map(tx.select().from(menuItems).all().map((i) => [i.name, i.meals]));
    tx.delete(menuItems).run();
    update.items.forEach((it, index) => {
      tx.insert(menuItems)
        .values({
          name: it.name.trim(),
          meals: it.meals?.join(",") ?? known.get(it.name.trim()) ?? "lunch",
          availableFrom: null,
          availableUntil: null,
          displayOrder: index,
          createdAt: now,
          updatedAt: now,
        })
        .run();
    });
    if (update.meals) {
      for (const s of update.meals) {
        tx.update(mealSettings)
          .set({ active: s.active ? 1 : 0, fromTime: s.from, untilTime: s.until })
          .where(eq(mealSettings.meal, s.meal))
          .run();
      }
    }
    const meta = tx.select().from(menuMetadata).where(eq(menuMetadata.id, 1)).get();
    tx.update(menuMetadata)
      .set({ version: (meta?.version ?? 0) + 1, lastPublishedAt: now })
      .where(eq(menuMetadata.id, 1))
      .run();
  });
  return getMenu(db);
}
