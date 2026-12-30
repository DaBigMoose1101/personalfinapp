target: packages/server/src/imap-source.ts
markers: create-slots, with-inbox

## Current code

```ts
// FACTORY:BEGIN create-slots
/**
 * A limit of `max` holders per key. acquire(key, signal) resolves to a release function as soon
 * as fewer than `max` holders of that key exist, waiting in arrival order otherwise. Different
 * keys don't wait for each other. Calling a release more than once does nothing more. When
 * `signal` is or becomes aborted before a slot is given, acquire rejects (with any Error) and
 * that waiter is removed, taking no slot. Releasing gives the slot straight to the oldest
 * waiter of that key.
 */
export function createSlots(max: number): { acquire(key: string, signal: AbortSignal): Promise<() => void> } {
  const map = new Map<string, { count: number; queue: Array<{ resolve: (release: () => void) => void; reject: (e: unknown) => void; signal: AbortSignal; removed: boolean }> }>();

  function getOrCreate(key: string) {
    let entry = map.get(key);
    if (!entry) {
      entry = { count: 0, queue: [] };
      map.set(key, entry);
    }
    return entry;
  }

  return {
    async acquire(key: string, signal: AbortSignal): Promise<() => void> {
      const entry = getOrCreate(key);

      // If there's room, take it immediately
      if (entry.count < max) {
        entry.count++;
        return () => {
          // release: decrement, then give to next waiter
          if (entry.count < max) {
            entry.count--;
            // Give to oldest waiter
            while (entry.queue.length > 0) {
              const waiter = entry.queue.shift()!;
              if (waiter.removed) continue;
              if (waiter.signal.aborted) continue;
              entry.count++;
              return () => {
                if (entry.count < max) {
                  entry.count--;
                  while (entry.queue.length > 0) {
                    const next = entry.queue.shift()!;
                    if (next.removed) continue;
                    if (next.signal.aborted) continue;
                    entry.count++;
                    return () => {
                      if (entry.count < max) {
                        entry.count--;
                        while (entry.queue.length > 0) {
                          const next2 = entry.queue.shift()!;
                          if (next2.removed) continue;
                          if (next2.signal.aborted) continue;
                          entry.count++;
                          return () => { /* already released */ };
                        }
                      }
                    };
                  }
                }
              };
            }
          }
        };
      }

      // Otherwise, queue up
      return new Promise((resolve, reject) => {
        const waiter = { resolve, reject, signal, removed: false };
        entry.queue.push(waiter);

        // Check if already aborted
        if (signal.aborted) {
          waiter.removed = true;
          reject(new Error("aborted"));
          return;
        }

        // Listen for abort
        const onAbort = () => {
          waiter.removed = true;
          signal.removeEventListener("abort", onAbort);
          reject(new Error("aborted"));
        };
        signal.addEventListener("abort", onAbort);
      });
    },
  };
}
// FACTORY:END create-slots

// FACTORY:BEGIN with-inbox
/**
 * Runs `work` on a signed-in connection with INBOX open read-only, and always closes it.
 *
 * deadline = AbortSignal.timeout(DEADLINE_MS), made first; stop = AbortSignal.any([signal,
 * deadline]). Wait for a slot: release = await slots.acquire(account.id, stop). Then
 * client = new ImapFlow({ host: endpoint.host, port: endpoint.port, secure: true,
 *   auth: { user: imapUser(account), pass: account.password },
 *   tls: { minVersion: "TLSv1.2", rejectUnauthorized: true, ...(endpoint.ca ? { ca: endpoint.ca } : {}) },
 *   logger: false, emitLogs: false, disableAutoIdle: true, disableCompression: true,
 *   disableAutoEnable: true })
 * and at once client.on("error", () => {}) so an error event can never crash the app.
 * The steps: await client.connect(); client.capabilities.delete("WITHIN") (so dates are
 * searched as SINCE and BEFORE); await client.mailboxOpen("INBOX", { readOnly: true });
 * result = await work(client); try { await client.logout() } catch {} (a failed goodbye does not
 * fail the operation). All of these steps race against `stop` aborting (if stop is already
 * aborted, do not start), so a silent server can't hold the call: on abort, reject at once.
 * Finally, in every case: client.close() (destroys the socket), release the slot, and remove
 * the abort listener. No unhandled rejection from the losing promise.
 *
 * Rejects only with a new EmailError (never with the caught error or a cause, which can contain
 * the password):
 * - deadline.aborted: (TOO_SLOW_MESSAGE, 502);
 * - else signal.aborted: (UNREACHABLE_MESSAGE, 502);
 * - else an EmailError thrown by work: that one;
 * - else error.authenticationFailed === true: (REFUSED_MESSAGE, 502);
 * - else (UNREACHABLE_MESSAGE, 502).
 */
export async function withInbox<T>(
  slots: ReturnType<typeof createSlots>,
  endpoint: ImapEndpoint,
  account: MailAccount,
  signal: AbortSignal,
  work: (client: ImapFlow) => Promise<T>,
): Promise<T> {
  // Create deadline first, then stop
  const deadline = AbortSignal.timeout(DEADLINE_MS);
  const stop = AbortSignal.any([signal, deadline]);

  // If stop is already aborted, do not start
  if (stop.aborted) {
    throw new EmailError(signal.aborted ? UNREACHABLE_MESSAGE : TOO_SLOW_MESSAGE, 502);
  }

  // Wait for a slot
  const release = await slots.acquire(account.id, stop);

  // Create client
  const client = new ImapFlow({
    host: endpoint.host,
    port: endpoint.port,
    secure: true,
    auth: { user: imapUser(account), pass: account.password },
    tls: { minVersion: "TLSv1.2", rejectUnauthorized: true, ...(endpoint.ca ? { ca: endpoint.ca } : {}) },
    logger: false,
    emitLogs: false,
    disableAutoIdle: true,
    disableCompression: true,
    disableAutoEnable: true,
  });

  // At once, handle errors silently
  client.on("error", () => {});

  // Create abort promise
  const aborted = new Promise<never>((_, reject) => {
    const onAbort = () => reject(new Error("aborted"));
    stop.addEventListener("abort", onAbort);
  }).catch(() => {});

  // Steps promise
  const steps = (async () => {
    try {
      await client.connect();
    } catch (e) {
      if ((e as { authenticationFailed?: boolean }).authenticationFailed === true) {
        throw new EmailError(REFUSED_MESSAGE, 502);
      }
      throw new EmailError(UNREACHABLE_MESSAGE, 502);
    }
    client.capabilities.delete("WITHIN");
    await client.mailboxOpen("INBOX", { readOnly: true });
    try {
      return await work(client);
    } catch (e) {
      if (e instanceof EmailError) throw e;
      throw new EmailError(UNREACHABLE_MESSAGE, 502);
    } finally {
      try { await client.logout() } catch {}
    }
  })();

  // Race against abort
  let result: T;
  let caught: unknown;
  try {
    result = await Promise.race([steps, aborted]);
  } catch (e) {
    caught = e;
  } finally {
    // Always cleanup
    client.close();
    release();
  }

  // Handle abort
  if (caught) {
    if (deadline.aborted) {
      throw new EmailError(TOO_SLOW_MESSAGE, 502);
    } else {
      throw new EmailError(UNREACHABLE_MESSAGE, 502);
    }
  }

  return result;
}
// FACTORY:END with-inbox
```

## Failures, diagnosis and fixes
```
createSlots "lets 3 of a key in, then one per release": timed out (a waiter is never resolved)
createSlots "drops an aborted waiter": acquire with an already aborted signal resolved; it must reject
withInbox: refused password gives "Couldn't reach..." (502), expected the REFUSED message
withInbox: an EmailError(GONE, 400) thrown by work is replaced by "Couldn't reach..."; it must be passed on
withInbox: a silent server makes it RESOLVE with undefined after 8 s, expected EmailError(TOO_SLOW_MESSAGE, 502)
```
createSlots:
1. Replace the nested release functions with ONE local recursive factory. A release, once (guard with a `done` flag): take the oldest waiter from the queue; if there is one, resolve it with a NEW release from the factory (the count stays); else count--.
2. acquire: first, if signal.aborted, reject. If count < max: count++ and return a new release. Else push a waiter whose resolve also removes its abort listener; on abort, splice the waiter out of the queue and reject. A waiter in the queue is therefore always live.
withInbox:
3. The `aborted` promise must REJECT: `const aborted = new Promise<never>((_, reject) => stop.addEventListener("abort", onAbort)); aborted.catch(() => {});` — never `new Promise(...).catch(...)` as the value raced. Keep onAbort in a variable and remove the listener in the final cleanup.
4. The slot wait must be inside the same try, so its rejection is mapped too; release only if it was acquired; client may not exist.
5. Map errors in ONE place only, the outer catch, in this order: deadline.aborted -> TOO_SLOW; else signal.aborted -> UNREACHABLE; else error instanceof EmailError -> throw that error; else error.authenticationFailed === true -> REFUSED; else UNREACHABLE (all status 502). Remove the inner try/catch blocks except the one around client.logout().
Shape:
```ts
let release: (() => void) | undefined;
let client: ImapFlow | undefined;
try { release = await slots.acquire(...); client = new ImapFlow(...); client.on(...); const steps = (async () => {...; const result = await work(c); try { await c.logout(); } catch {} return result; })(); steps.catch(() => {}); return await Promise.race([steps, aborted]); }
catch (error) { ...map and throw... }
finally { client?.close(); release?.(); stop.removeEventListener("abort", onAbort); }
```
(with `const c = client;` so the closure has a non-undefined type). Check stop.aborted before adding the listener or starting: if already aborted, the acquire rejects and the mapping handles it.

## Context
The full specifications are the doc comments above the stubs.

## Tests
packages/server/src/imap-source.test.ts: describe createSlots, "the IMAP source", "failures (AC9)".

## Constraints
Use only the file's existing imports. Don't add module-level functions, exports or imports (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess. Keep the doc comment above the function.

Do not deliberate at length; apply the numbered fixes and call write_function.
