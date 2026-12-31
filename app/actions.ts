"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { parseItem } from "@/lib/items";
import { hashPassword, verifyPassword } from "@/lib/password";
import { insertItem, removeItem, updateItem } from "@/lib/queries";
import { clearAttempts, tooManyAttempts } from "@/lib/rate-limit";
import { users } from "@/lib/schema";
import { createSession, endSession, requireUser } from "@/lib/session";

export type AuthState = { error?: string; email?: string };

function readCredentials(form: FormData) {
  return {
    email: String(form.get("email") ?? "")
      .trim()
      .toLowerCase(),
    password: String(form.get("password") ?? ""),
  };
}

export async function signUp(_: AuthState, form: FormData): Promise<AuthState> {
  const { email, password } = readCredentials(form);
  if (process.env.ALLOW_SIGNUPS === "false") return { email, error: "Sign-ups are closed." };
  if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 254) {
    return { email, error: "Enter a valid email address." };
  }
  if (password.length < 10 || password.length > 200) {
    return { email, error: "Use a password of 10 to 200 characters." };
  }

  const rows = await db
    .insert(users)
    .values({ email, passwordHash: await hashPassword(password) })
    .onConflictDoNothing({ target: users.email })
    .returning({ id: users.id });
  if (rows.length === 0) return { email, error: "That email already has an account. Log in instead." };

  await createSession(rows[0].id);
  redirect("/");
}

// Used when the email is unknown, so that the response time does not reveal it.
const dummyHash = hashPassword("no such user");

export async function logIn(_: AuthState, form: FormData): Promise<AuthState> {
  const { email, password } = readCredentials(form);
  if (password.length > 200) return { email, error: "Wrong email or password." };
  if (tooManyAttempts(email)) {
    return { email, error: "Too many attempts. Try again in 15 minutes." };
  }

  const rows = await db
    .select({ id: users.id, passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.email, email));
  const valid = await verifyPassword(password, rows[0]?.passwordHash ?? (await dummyHash));
  if (!rows[0] || !valid) return { email, error: "Wrong email or password." };

  clearAttempts(email);
  await createSession(rows[0].id);
  redirect("/");
}

export async function logOut() {
  await endSession();
  redirect("/login");
}

/** Adds an item, or updates it when an id is given. */
export async function saveItem(id: string | null, form: FormData): Promise<{ error?: string }> {
  const user = await requireUser();
  const result = parseItem(form);
  if ("error" in result) return result;

  if (id === null) {
    await insertItem(user.id, result.item);
  } else if (!(await updateItem(user.id, id, result.item))) {
    return { error: "This item no longer exists." };
  }
  revalidatePath("/");
  return {};
}

export async function deleteItem(id: string) {
  const user = await requireUser();
  await removeItem(user.id, id);
  revalidatePath("/");
}
