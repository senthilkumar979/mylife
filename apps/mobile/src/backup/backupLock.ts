/** Serializes backup create/restore/daily jobs so snapshot and temp paths do not race. */

let chain: Promise<unknown> = Promise.resolve();
/** Number of jobs scheduled or running; incremented synchronously before any await. */
let depth = 0;

export async function withBackupLock<T>(work: () => Promise<T>): Promise<T> {
  depth += 1;
  const run = chain.then(async () => {
    try {
      return await work();
    } finally {
      depth -= 1;
    }
  });
  chain = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

export async function tryWithBackupLock<T>(work: () => Promise<T>): Promise<T> {
  if (depth > 0) throw new Error("Another backup or restore is already in progress");
  return withBackupLock(work);
}

export function isBackupLockHeld(): boolean {
  return depth > 0;
}

/** Test-only: clear shared lock state between Vitest cases. */
export function resetBackupLockForTests(): void {
  chain = Promise.resolve();
  depth = 0;
}
