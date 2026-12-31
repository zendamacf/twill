export class BusyError extends Error {}

/** Runs at most `running` tasks at once and keeps at most `waiting` more in line. */
export function limiter(running: number, waiting: number) {
  let active = 0;
  const queue: (() => void)[] = [];

  return async <T>(task: () => Promise<T>): Promise<T> => {
    if (active < running) active += 1;
    else if (queue.length >= waiting) throw new BusyError("The server is busy. Try again in a moment.");
    // The task that finishes hands its place on, so `active` stays the same.
    else await new Promise<void>((resolve) => queue.push(resolve));

    try {
      return await task();
    } finally {
      const next = queue.shift();
      if (next) next();
      else active -= 1;
    }
  };
}
