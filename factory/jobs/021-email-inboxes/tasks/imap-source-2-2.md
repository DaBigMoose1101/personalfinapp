target: packages/server/src/imap-source.ts
markers: with-inbox, create-imap-source

## Functions

```ts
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
  throw new Error("not implemented");
}
// FACTORY:END with-inbox

// FACTORY:BEGIN create-imap-source
/**
 * The MailSource over IMAP. `endpoints` exists for tests only. One createSlots(MAX_CONNECTIONS)
 * per source. Each method uses withInbox(slots, endpoints[account.provider], account, signal,
 * work): check's work does nothing; search's is searchInbox(client, query); read's is
 * readMessage(client, messageId).
 */
export function createImapSource(endpoints: ImapEndpoints = PROVIDER_ENDPOINTS): MailSource {
  throw new Error("not implemented");
}
// FACTORY:END create-imap-source
```

## Context
imapflow is not readable by you; this is the part of its API to use (all methods are on the `client: ImapFlow`):
```ts
new ImapFlow({ host: string, port: number, secure: true, auth: { user: string, pass: string }, tls: { minVersion: "TLSv1.2", rejectUnauthorized: true, ca?: string }, logger: false, emitLogs: false, disableAutoIdle: true, disableCompression: true, disableAutoEnable: true })
client.on("error", (error: Error) => void)
client.connect(): Promise<void>          // rejects on TLS, network or login failure; a refused login has error.authenticationFailed === true
client.capabilities: Map<string, boolean | number>
client.mailboxOpen(path: string, options: { readOnly: true }): Promise<unknown>   // EXAMINE
client.mailbox: false | { uidValidity: bigint }     // the open mailbox
client.search(query: SearchObject, options: { uid: true }): Promise<number[] | false>
client.fetchAll(range: string, query: { uid: true, envelope: true, internalDate: true, bodyStructure: true }, options: { uid: true }): Promise<FetchMessageObject[]>
client.fetchOne(range: string, query: { uid?: true, envelope?: true, internalDate?: true, bodyStructure?: true, bodyParts?: { key: string, start: number, maxLength: number }[] }, options: { uid: true }): Promise<FetchMessageObject | false | undefined>
client.logout(): Promise<void>
client.close(): void                     // destroys the socket at once; safe at any time
type FetchMessageObject = { seq: number; uid: number; internalDate?: Date | string; envelope?: { subject?: string; from?: { name?: string; address?: string }[] }; bodyStructure?: MimeNode-like; bodyParts?: Map<string, Buffer> }
```
Other types: packages/server/src/mail-source.ts (MailAccount, MailQuery, MailSummary, MailBody, MailPage, MailSource, EmailError and messages). planBody, decodeBytes, htmlToPlain, MAX_BODY_BYTES and PlannedPart are in packages/server/src/mime-text.ts. imapUser, createSlots, searchCriteria, toSummary and searchInbox are in this file (read it).
To race a step against the abort: one promise that rejects on stop's "abort" event (give it a .catch(() => {}) so it is never unhandled), then Promise.race([steps, aborted]); give the steps promise a .catch(() => {}) too.

Do not deliberate at length: the doc comments are complete. Where something is not said, choose the simplest reading and write the function with write_function.

## Tests
packages/server/src/imap-source.test.ts.

## Constraints
Use only the file's existing imports. Don't add functions, exports or imports at module level (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess. No console output. 
