import "server-only";

// This limit is in memory. It is enough for one app instance, and a restart clears it.
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 10;
// Bounds the memory that a flood of different keys can take.
export const MAX_KEYS = 10_000;
const attempts = new Map<string, { count: number; resetAt: number }>();

export function tooManyAttempts(key: string, max = MAX_ATTEMPTS) {
  const now = Date.now();
  // A Map keeps the order keys were added, so the ones that expire first are at the front.
  for (const [name, entry] of attempts) {
    if (entry.resetAt >= now) break;
    attempts.delete(name);
  }

  let entry = attempts.get(key);
  if (!entry) {
    if (attempts.size >= MAX_KEYS) attempts.delete(attempts.keys().next().value as string);
    entry = { count: 0, resetAt: now + WINDOW_MS };
    attempts.set(key, entry);
  }
  entry.count += 1;
  return entry.count > max;
}

export function clearAttempts(key: string) {
  attempts.delete(key);
}
