target: packages/server/src/queue.ts
markers: enqueue, current-revision

## Functions

### enqueue

```ts
/**
 * Runs `task` after every task queued before it has settled, one at a time, and resolves or
 * rejects exactly as `task` does. A rejected task does not stop later ones: set `queue` to a
 * promise that never rejects. `revision` goes up by 1 when the task settles, whether it
 * resolved or rejected (also if `task` throws synchronously), and it has already gone up when
 * the returned promise settles (for example: const result = queue.then(task).finally(...)).
 * No rejection is left unhandled.
 */
export function enqueue<T>(task: () => Promise<T>): Promise<T> {
  throw new Error("not implemented");
}
```

### current-revision

```ts
/** The current revision: 1 at start, plus 1 for every queued task that has settled. */
export function currentRevision(): number {
  throw new Error("not implemented");
}
```

## Context

`queue` and `revision` are module variables declared above the stubs.

## Tests

packages/server/src/queue.test.ts

## Constraints

- Use only what is already imported in the target file and the functions listed here. No new imports, functions at module level, or constants. Local arrow callbacks are fine.
- Strict TypeScript with noUncheckedIndexedAccess. No `any`, no casts to hide errors.

