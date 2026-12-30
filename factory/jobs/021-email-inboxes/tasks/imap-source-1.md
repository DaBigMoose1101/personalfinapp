target: packages/server/src/imap-source.ts
markers: imap-user, create-slots, search-criteria, to-summary, search-inbox

## Functions

```ts
// FACTORY:BEGIN imap-user
/**
 * The IMAP user name: the full address, except for iCloud, where it is the part before the "@"
 * (Apple's documented form).
 */
export function imapUser(account: MailAccount): string {
  throw new Error("not implemented");
}
// FACTORY:END imap-user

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
  throw new Error("not implemented");
}
// FACTORY:END create-slots

// FACTORY:BEGIN search-criteria
/**
 * The imapflow search for a query; the criteria are combined with AND by IMAP:
 * text -> { text }, sender -> { from: sender }, from -> { since: new Date(`${from}T00:00:00.000Z`) },
 * to -> { before: the day AFTER `to` at 00:00:00.000Z }. With none of them: { all: true }.
 * limit and offset are not part of it.
 */
export function searchCriteria(query: MailQuery): SearchObject {
  throw new Error("not implemented");
}
// FACTORY:END search-criteria

// FACTORY:BEGIN to-summary
/**
 * One fetched message (uid, envelope, internalDate, bodyStructure) as a MailSummary:
 * messageId `${uidValidity}-${message.uid}`; receivedAt is internalDate (a Date or a string) as
 * toISOString(), or new Date(0).toISOString() when missing or invalid; attachments is
 * planBody(bodyStructure).attachments, or 0 without a structure; senderName and senderAddress
 * come from envelope.from[0] (name, address) and subject from envelope.subject, each "" when
 * missing or not a string. Never throws for missing fields.
 */
export function toSummary(message: FetchMessageObject, uidValidity: string): MailSummary {
  throw new Error("not implemented");
}
// FACTORY:END to-summary

// FACTORY:BEGIN search-inbox
/**
 * The search, on a client whose INBOX is already open read-only.
 * uids = await client.search(searchCriteria(query), { uid: true }). If that is not an array (the
 * server refused), throw new EmailError(UNREACHABLE_MESSAGE, 502). total = uids.length; sort
 * descending (newest first) and take slice(offset, offset + limit). An empty page: no fetch,
 * { total, messages: [] }. Else rows = await client.fetchAll(page.join(","), { uid: true,
 * envelope: true, internalDate: true, bodyStructure: true }, { uid: true }). Return the
 * summaries (toSummary with String(client.mailbox.uidValidity)) of the rows whose uid is in the
 * page, newest (largest uid) first. Fetch nothing else.
 */
export async function searchInbox(client: ImapFlow, query: MailQuery): Promise<MailPage> {
  throw new Error("not implemented");
}
// FACTORY:END search-inbox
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
Other types: packages/server/src/mail-source.ts (MailAccount, MailQuery, MailSummary, MailBody, MailPage, MailSource, EmailError and messages). planBody is in packages/server/src/mime-text.ts.

## Tests
packages/server/src/imap-source.test.ts: describe blocks imapUser, createSlots, searchCriteria, toSummary; and "search (AC6)" (needs the other stubs of this file, written next).

## Constraints
Use only the file's existing imports. Don't add functions, exports or imports at module level (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess. No console output. 
