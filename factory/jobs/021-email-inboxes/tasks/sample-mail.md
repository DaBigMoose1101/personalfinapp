target: packages/server/src/sample-mail.ts
markers: sample-mail-list, create-sample-source

## Functions

```ts
// FACTORY:BEGIN sample-mail-list
/**
 * SAMPLE_MESSAGES as MailBody, in the same order. `today` is "YYYY-MM-DD". Each: messageId
 * `${SAMPLE_VALIDITY}-${uid}`; receivedAt is 12:00:00.000Z on the date daysAgo days before
 * `today`, as toISOString(); body is `text`, or htmlToPlain(html).text; cut is false (or
 * htmlToPlain's cut); attachments, senderName, senderAddress and subject as they are.
 */
export function sampleBodies(today: string): MailBody[] {
  throw new Error("not implemented");
}
// FACTORY:END sample-mail-list

// FACTORY:BEGIN create-sample-source
/**
 * The sample MailSource. `newestDate()` gives the date of the newest stored sample transaction
 * ("YYYY-MM-DD") or null; it is asked on every search and read; null or a rejection means
 * today (new Date().toISOString().slice(0, 10)). The messages are sampleBodies(that date).
 * check: resolves. search: keeps the messages matching every given filter, ignoring case:
 * `text` is in the senderName, senderAddress, subject or body; `sender` is in the senderName or
 * senderAddress; the date receivedAt.slice(0, 10) is >= `from` and <= `to`. Newest (largest
 * uid) first; total counts all matches; messages is slice(offset, offset + limit), as
 * MailSummary objects WITHOUT body and cut. read: the message with that messageId, else reject
 * with new EmailError(GONE_MESSAGE, 400).
 */
export function createSampleSource(newestDate: () => Promise<string | null>): MailSource {
  throw new Error("not implemented");
}
// FACTORY:END create-sample-source
```

## Context
SAMPLE_MESSAGES and types are above the stubs. Other types: packages/server/src/mail-source.ts (MailAccount, MailQuery, MailSummary, MailBody, MailPage, MailSource, EmailError and messages). htmlToPlain(html): { text, cut } is in mime-text.ts.

## Tests
packages/server/src/sample-mail.test.ts

## Constraints
Use only the file's existing imports. Don't add functions, exports or imports at module level (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess. No console output. 
