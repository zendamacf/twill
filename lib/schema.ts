// The one definition of the database tables. Scripts load this file directly with Node,
// so import only from packages here, and use no TypeScript that needs compiling.
import { sql } from "drizzle-orm";
import {
  check,
  customType,
  date,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

const timestamptz = (name: string) => timestamp(name, { withTimezone: true });
const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
  },
  (table) => [
    unique("users_email_key").on(table.email),
    check("users_email_check", sql`${table.email} = lower(${table.email})`),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    tokenHash: text("token_hash").primaryKey(),
    userId: uuid("user_id").notNull(),
    expiresAt: timestamptz("expires_at").notNull(),
  },
  (table) => [
    foreignKey({ name: "sessions_user_id_fkey", columns: [table.userId], foreignColumns: [users.id] }).onDelete(
      "cascade",
    ),
    index("sessions_user_id_idx").on(table.userId),
  ],
);

export const items = pgTable(
  "items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull(),
    brand: text("brand").notNull(),
    style: text("style").notNull().default(""),
    category: text("category").notNull(),
    colour: text("colour").notNull().default(""),
    size: text("size").notNull().default(""),
    fit: text("fit", { enum: ["small", "true", "large"] }),
    notes: text("notes").notNull().default(""),
    bought_on: date("bought_on", { mode: "string" }),
    tags: text("tags").array().notNull().default([]),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
    updatedAt: timestamptz("updated_at").notNull().defaultNow(),
  },
  (table) => [
    foreignKey({ name: "items_user_id_fkey", columns: [table.userId], foreignColumns: [users.id] }).onDelete("cascade"),
    check("items_fit_check", sql`${table.fit} IN ('small', 'true', 'large')`),
    index("items_user_id_brand_idx").on(table.userId, sql`lower(${table.brand})`),
  ],
);

export const itemPhotos = pgTable(
  "item_photos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    itemId: uuid("item_id").notNull(),
    // The photo with the lowest position is the cover.
    position: integer("position").notNull(),
    image: bytea("image").notNull(),
    thumb: bytea("thumb").notNull(),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
  },
  (table) => [
    foreignKey({ name: "item_photos_item_id_fkey", columns: [table.itemId], foreignColumns: [items.id] }).onDelete(
      "cascade",
    ),
    index("item_photos_item_id_idx").on(table.itemId),
  ],
);
