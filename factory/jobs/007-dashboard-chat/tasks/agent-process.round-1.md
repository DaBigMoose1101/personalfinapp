target: packages/server/src/agent-process.ts
markers: kill-group

## Functions
```ts
// FACTORY:BEGIN kill-group
/**
 * Ends the child and everything it started (it leads its own process group). Never rejects.
 * If child.pid is undefined (the spawn failed), resolves at once. Otherwise:
 * process.kill(-pid, "SIGTERM"), then check every 50 ms with process.kill(-pid, 0) until it
 * throws (the group is gone) — then resolve. If the group is still there after KILL_AFTER_MS,
 * process.kill(-pid, "SIGKILL") and resolve once it is gone (or after one more second).
 * Every process.kill is in try/catch. Once it resolves, no timer or interval is left: the group
 * id may be reused, so nothing may signal it later.
 */
export function killGroup(child: ChildProcess): Promise<void> {
  return new Promise<void>((resolve) => {
    if (child.pid === undefined) {
      resolve();
      return;
    }

    const pid = child.pid;

    try {
      process.kill(-pid, "SIGTERM");
    } catch {
      // ignore
    }

    const check = setInterval(() => {
      try {
        process.kill(-pid, 0);
      } catch {
        clearInterval(check);
        resolve();
        return;
      }
    }, 50);

    setTimeout(() => {
      clearInterval(check);
      try {
        process.kill(-pid, "SIGKILL");
      } catch {
        resolve();
        return;
      }
      setTimeout(() => {
        resolve();
      }, 1000);
    }, KILL_AFTER_MS);
  });
}
// FACTORY:END kill-group
```

## Output
```
x killGroup never signals the group again once it is gone: process.kill was called again after the promise resolved
```

## Diagnosis and fixes
1. The SIGKILL setTimeout is not cleared when the interval sees the group is gone. Keep both handles and clear BOTH (and any later timer) on every path that resolves.

## Context
KILL_AFTER_MS: top of the same file.

## Tests
packages/server/src/agent-process.test.ts: describe 'killGroup'.

## Constraints
Keep all other behaviour, and follow the doc comments, which are updated. No new functions at module level, no new imports, no `any`.
