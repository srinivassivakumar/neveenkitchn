import { eq } from "drizzle-orm";
import type { Menu, MenuUpdate } from "@nk/types";
import { Db, menuItems, menuMetadata } from "../database/db.js";

export function getMenu(db: Db): Menu {
  const meta = db.select().from(menuMetadata).where(eq(menuMetadata.id, 1)).get();
  const items = db.select().from(menuItems).orderBy(menuItems.displayOrder).all();
  return {
    version: meta?.version ?? 0,
    items: items.map((i) => ({
      id: i.id,
      name: i.name,
      availableFrom: i.availableFrom,
      availableUntil: i.availableUntil,
    })),
  };
}

/** Replaces the whole menu in one transaction and bumps the version. */
export function publishMenu(db: Db, update: MenuUpdate): Menu {
  db.transaction((tx) => {
    const now = new Date().toISOString();
    tx.delete(menuItems).run();
    update.items.forEach((it, index) => {
      tx.insert(menuItems)
        .values({
          name: it.name.trim(),
          availableFrom: it.availableFrom,
          availableUntil: it.availableUntil,
          displayOrder: index,
          createdAt: now,
          updatedAt: now,
        })
        .run();
    });
    const meta = tx.select().from(menuMetadata).where(eq(menuMetadata.id, 1)).get();
    tx.update(menuMetadata)
      .set({ version: (meta?.version ?? 0) + 1, lastPublishedAt: now })
      .where(eq(menuMetadata.id, 1))
      .run();
  });
  return getMenu(db);
}
