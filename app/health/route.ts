import { sql } from "drizzle-orm";
import { connection } from "next/server";
import { db } from "@/lib/db";

/** For health checks. It needs no login and reveals nothing about the data. */
export async function GET() {
  await connection();
  try {
    await db.execute(sql`select 1`);
    return new Response("ok", { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Health check failed", error);
    return new Response("unavailable", { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
