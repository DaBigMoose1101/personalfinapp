target: packages/server/src/imap-source.ts
markers: read-message

## Functions

```ts
// FACTORY:BEGIN read-message
/**
 * One message, on a client whose INBOX is already open read-only.
 * messageId is "<validity>-<uid>". Throw new EmailError(GONE_MESSAGE, 400) when validity is not
 * String(client.mailbox.uidValidity), when uid is not from 1 to 4294967295, or when
 * await client.fetchOne(String(uid), { uid: true, envelope: true, internalDate: true,
 * bodyStructure: true }, { uid: true }) gives false/undefined or a message with another uid.
 *
 * plan = planBody(bodyStructure) (no structure: no parts). Fetch the planned parts one at a time,
 * in order, with a budget that starts at MAX_BODY_BYTES encoded bytes for the whole message.
 * Fetching a part: if the budget is 0, set cut and skip it. Else
 * client.fetchOne(String(uid), { bodyParts: [{ key: section, start: 0, maxLength: budget + 1 }] },
 * { uid: true }); the bytes are result.bodyParts.get(section.toLowerCase()) (nothing: empty; a
 * false result: GONE). If there are more bytes than the budget, keep budget bytes and set cut.
 * Subtract what was kept. Text = decodeBytes(bytes, encoding, charset); for an HTML part use
 * htmlToPlain(text) (its cut sets cut). When an HTML part's text is empty (after trim) and it
 * has a fallback, fetch the fallback the same way and use its text.
 *
 * body is the non-empty texts joined with "\n\n" ("" if none). cut is also plan.cut. Returns
 * { ...toSummary(message, validity), body, cut }. Fetches nothing but planned parts and their
 * fallbacks: never an attachment, never the whole message.
 */
export async function readMessage(client: ImapFlow, messageId: string): Promise<MailBody> {
  throw new Error("not implemented");
}
// FACTORY:END read-message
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
The budget is shared by all fetches, fallbacks included. A local arrow function `fetchText(part)` inside readMessage keeps it simple.

Do not deliberate at length: the doc comments are complete. Where something is not said, choose the simplest reading and write the function with write_function.

## Tests
packages/server/src/imap-source.test.ts, describe "read (AC7)".

## Constraints
Use only the file's existing imports. Don't add functions, exports or imports at module level (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess. No console output. 
