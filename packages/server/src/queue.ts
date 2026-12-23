// The one queue every change to the data runs through, and the revision it advances.

/** Settles when the last queued change has finished; never rejects. */
let queue: Promise<unknown> = Promise.resolve();
/** How many queued tasks have settled, plus 1. */
let revision = 1;

// FACTORY:BEGIN enqueue
/**
 * Runs `task` after every task queued before it has settled, one at a time, and resolves or
 * rejects exactly as `task` does. A rejected task does not stop later ones: set `queue` to a
 * promise that never rejects. `revision` goes up by 1 when the task settles, whether it
 * resolved or rejected (also if `task` throws synchronously), and it has already gone up when
 * the returned promise settles (for example: const result = queue.then(task).finally(...)).
 * No rejection is left unhandled.
 */
export function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const p = queue.then(async () => {
    const result = await task();
    revision++;
    return result;
  }).catch((e) => {
    revision++;
    throw e;
  });

  queue = p.catch(() => {});

  return p;
}
// FACTORY:END enqueue

// FACTORY:BEGIN current-revision
/** The current revision: 1 at start, plus 1 for every queued task that has settled. */
export function currentRevision(): number {
  return revision;
}
// FACTORY:END current-revision
