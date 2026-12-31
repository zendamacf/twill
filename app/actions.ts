"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { clientIp } from "@/lib/client-ip";
import { db } from "@/lib/db";
import { download, ImportError } from "@/lib/fetch-remote";
import { ignoredColumns, MAX_IMPORT_BYTES, readTable, type Skipped, TOO_LARGE } from "@/lib/import";
import { MAX_PHOTOS, parseItem } from "@/lib/items";
import { BusyError } from "@/lib/limit";
import { hashPassword, verifyPassword } from "@/lib/password";
import { processPhoto, shrinkPhoto } from "@/lib/photos";
import { type ProductPage, parseProductPage } from "@/lib/product-page";
import {
  getSavedChoices,
  importItems,
  insertItem,
  type PhotoEntry,
  previewImport,
  removeItem,
  updateItem,
} from "@/lib/queries";
import { QuotaError } from "@/lib/quota";
import { clearAttempts, tooManyAttempts } from "@/lib/rate-limit";
import { users } from "@/lib/schema";
import { createSession, endSession, requireUser } from "@/lib/session";
import { signUpsOpen } from "@/lib/signups";

export type AuthState = { error?: string; email?: string };

const MAX_EMAIL = 254;
// Per client address, in 15 minutes. Logins also have a lower limit for each email.
const MAX_LOGINS_PER_IP = 50;
const MAX_SIGNUPS_PER_IP = 10;

const requestIp = async () => clientIp((await headers()).get("x-forwarded-for"));
const tooManyLogins = "Too many attempts. Try again in 15 minutes.";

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
  if (!signUpsOpen()) return { email, error: "Sign-ups are closed." };
  if (!/^\S+@\S+\.\S+$/.test(email) || email.length > MAX_EMAIL) {
    return { email, error: "Enter a valid email address." };
  }
  if (password.length < 10 || password.length > 200) {
    return { email, error: "Use a password of 10 to 200 characters." };
  }
  if (tooManyAttempts(`signup:${await requestIp()}`, MAX_SIGNUPS_PER_IP)) {
    return { email, error: tooManyLogins };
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
  // Checked first, so that an oversized value is never kept as a rate-limit key.
  if (email.length > MAX_EMAIL || password.length > 200) return { error: "Wrong email or password." };
  const ip = await requestIp();
  // Keyed on the address too, so that a stranger cannot lock the owner out.
  const key = `login:${ip}:${email}`;
  if (tooManyAttempts(`login-ip:${ip}`, MAX_LOGINS_PER_IP) || tooManyAttempts(key)) {
    return { email, error: tooManyLogins };
  }

  const rows = await db
    .select({ id: users.id, passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.email, email));
  const valid = await verifyPassword(password, rows[0]?.passwordHash ?? (await dummyHash));
  if (!rows[0] || !valid) return { email, error: "Wrong email or password." };

  clearAttempts(key);
  await createSession(rows[0].id);
  redirect("/");
}

export async function logOut() {
  await endSession();
  redirect("/login");
}

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const MAX_DOWNLOAD = { image: 10 * 1024 * 1024, page: 3 * 1024 * 1024 };
const MAX_IMPORTS = 60;
const MAX_SAVES = 300;

const importLimitReached = (userId: string) => tooManyAttempts(`import:${userId}`, MAX_IMPORTS);
const tooManyImports = { error: "Too many imports. Try again in 15 minutes." };

function importError(error: unknown) {
  if (error instanceof ImportError || error instanceof BusyError) return { error: error.message };
  // The link is left out, because it says what the user is shopping for.
  console.error("Import failed", error);
  return { error: "Couldn't load that link. Copy the image address instead, or upload the photo." };
}

/** Finds the photos and details behind a product page or image link. */
export async function findPhotos(link: string): Promise<ProductPage | { error: string }> {
  const user = await requireUser();
  if (importLimitReached(user.id)) return tooManyImports;
  try {
    const { body, type, url } = await download(String(link), MAX_DOWNLOAD);
    if (type.startsWith("image/")) return { brand: "", name: "", colour: "", images: [url] };
    const page = parseProductPage(body.toString("utf8"), url);
    if (page.images.length === 0) {
      return { error: "No photos found on that page. Copy the image address instead, or upload the photo." };
    }
    return page;
  } catch (error) {
    return importError(error);
  }
}

/** Downloads one photo, so that the form can treat it like an upload. */
export async function fetchPhoto(link: string): Promise<{ photo: Uint8Array } | { error: string }> {
  const user = await requireUser();
  if (importLimitReached(user.id)) return tooManyImports;
  try {
    const { body } = await download(String(link), MAX_DOWNLOAD);
    return { photo: new Uint8Array(await shrinkPhoto(body)) };
  } catch (error) {
    return importError(error);
  }
}

/** Adds an item, or updates it when an id is given. */
export async function saveItem(id: string | null, form: FormData): Promise<{ error?: string }> {
  const user = await requireUser();
  if (tooManyAttempts(`save:${user.id}`, MAX_SAVES)) return { error: "Too many saves. Try again in 15 minutes." };
  const saved = id === null ? undefined : await getSavedChoices(user.id, id);
  const result = parseItem(form, saved);
  if ("error" in result) return result;

  const entries = form.getAll("photo");
  if (entries.length > MAX_PHOTOS) return { error: `Add up to ${MAX_PHOTOS} photos.` };
  const photos: PhotoEntry[] = [];
  for (const entry of entries) {
    if (typeof entry === "string") {
      photos.push(entry);
      continue;
    }
    if (entry.size > MAX_PHOTO_BYTES) return { error: "One of the photos is too large." };
    try {
      photos.push(await processPhoto(Buffer.from(await entry.arrayBuffer())));
    } catch (error) {
      if (error instanceof BusyError) return { error: error.message };
      console.error("Photo processing failed", error);
      return { error: "One of the photos isn't an image Twill can read." };
    }
  }

  try {
    if (id === null) {
      await insertItem(user.id, result.item, photos);
    } else {
      const outcome = await updateItem(user.id, id, result.item, photos, String(form.get("version")));
      if (outcome === "missing") return { error: "This item no longer exists." };
      if (outcome === "conflict")
        return { error: "This item changed somewhere else. Reload the page, then edit again." };
    }
  } catch (error) {
    if (error instanceof QuotaError) return { error: error.message };
    throw error;
  }
  revalidatePath("/");
  return {};
}

const MAX_CSV_UPLOADS = 40;

export type ImportResult =
  { error: string } | { header: string[]; ignored: string[]; added: number; skipped: Skipped[] };

async function readUpload(userId: string, form: FormData) {
  if (tooManyAttempts(`csv:${userId}`, MAX_CSV_UPLOADS)) return tooManyImports;
  const file = form.get("file");
  if (!(file instanceof File)) return { error: "Choose a CSV file." };
  if (file.size > MAX_IMPORT_BYTES) return { error: TOO_LARGE };
  return readTable(await file.text());
}

/** Reports what importing a CSV file would do. */
export async function checkCsv(form: FormData): Promise<ImportResult> {
  const user = await requireUser();
  const table = await readUpload(user.id, form);
  if ("error" in table) return table;
  const plan = await previewImport(user.id, table);
  return {
    header: table.header,
    ignored: ignoredColumns(table.header),
    added: plan.items.length,
    skipped: plan.skipped,
  };
}

export async function importCsv(form: FormData): Promise<ImportResult> {
  const user = await requireUser();
  const table = await readUpload(user.id, form);
  if ("error" in table) return table;
  const plan = await importItems(user.id, table);
  revalidatePath("/");
  return {
    header: table.header,
    ignored: ignoredColumns(table.header),
    added: plan.items.length,
    skipped: plan.skipped,
  };
}

export async function deleteItem(id: string) {
  const user = await requireUser();
  await removeItem(user.id, id);
  revalidatePath("/");
}
