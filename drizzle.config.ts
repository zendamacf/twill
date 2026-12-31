import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "./lib/schema.ts",
  out: "./db/migrations",
  dbCredentials: {
    host: process.env.PGHOST ?? "localhost",
    port: Number(process.env.PGPORT ?? 5432),
    user: process.env.PGUSER,
    password: process.env.PGPASSWORD,
    // biome-ignore lint/style/noNonNullAssertion: a missing name fails when drizzle-kit connects.
    database: process.env.PGDATABASE!,
    ssl: false,
  },
});
