import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, lt, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./db";
import { sessions, users } from "./schema";

const MAX_AGE_SECONDS = 60 * 60 * 24 * 90;

export type User = Pick<typeof users.$inferSelect, "id" | "email">;

// A __Host- cookie can't be set by a subdomain or over plain HTTP, and needs Secure.
function sessionCookie() {
  const secure = process.env.NODE_ENV === "production" && process.env.COOKIE_SECURE !== "false";
  const options = { httpOnly: true, sameSite: "lax", secure, path: "/" } as const;
  return { name: secure ? "__Host-session" : "session", options };
}

// The database keeps only the hash, so a leaked table contains no usable tokens.
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  await db.delete(sessions).where(lt(sessions.expiresAt, sql`now()`));
  await db.insert(sessions).values({
    tokenHash: hashToken(token),
    userId,
    expiresAt: sql`now() + make_interval(secs => ${MAX_AGE_SECONDS})`,
  });
  const { name, options } = sessionCookie();
  (await cookies()).set(name, token, { ...options, maxAge: MAX_AGE_SECONDS });
}

export async function endSession() {
  const jar = await cookies();
  const { name, options } = sessionCookie();
  const token = jar.get(name)?.value;
  if (token) await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
  // Not jar.delete(), which leaves out Secure: the browser would ignore it for a __Host- cookie.
  jar.set(name, "", { ...options, maxAge: 0 });
}

export async function getUser(): Promise<User | null> {
  const token = (await cookies()).get(sessionCookie().name)?.value;
  if (!token) return null;
  const rows = await db
    .select({ id: users.id, email: users.email })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, sql`now()`)));
  return rows[0] ?? null;
}

export async function requireUser(): Promise<User> {
  return (await getUser()) ?? redirect("/login");
}
