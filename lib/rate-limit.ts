import "server-only";

// This limit is in memory. It is enough for one app instance, and a restart clears it.
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 10;
const attempts = new Map<string, { count: number; resetAt: number }>();

export function tooManyAttempts(key: string, max = MAX_ATTEMPTS) {
  const now = Date.now();
  for (const [name, entry] of attempts) if (entry.resetAt < now) attempts.delete(name);

  const entry = attempts.get(key) ?? { count: 0, resetAt: now + WINDOW_MS };
  entry.count += 1;
  attempts.set(key, entry);
  return entry.count > max;
}

export function clearAttempts(key: string) {
  attempts.delete(key);
}
