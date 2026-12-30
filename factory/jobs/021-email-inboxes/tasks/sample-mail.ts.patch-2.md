target: packages/server/src/sample-mail.ts
markers: create-sample-source

## Current code

```ts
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
  return {
    check: async () => {},
    search: async (account, query, signal) => {
      let dateStr: string;
      try {
        const result = await newestDate();
        dateStr = result ?? new Date().toISOString().slice(0, 10);
      } catch {
        dateStr = new Date().toISOString().slice(0, 10);
      }
      const messages = sampleBodies(dateStr);

      let filtered = messages;

      if (query.text) {
        const searchText = query.text.toLowerCase();
        filtered = filtered.filter(
          (m) =>
            m.senderName.toLowerCase().includes(searchText) ||
            m.senderAddress.toLowerCase().includes(searchText) ||
            m.subject.toLowerCase().includes(searchText) ||
            m.body.toLowerCase().includes(searchText)
        );
      }

      if (query.sender) {
        const senderText = query.sender.toLowerCase();
        filtered = filtered.filter(
          (m) =>
            m.senderName.toLowerCase().includes(senderText) ||
            m.senderAddress.toLowerCase().includes(senderText)
        );
      }

      if (query.from) {
        filtered = filtered.filter((m) => m.receivedAt.slice(0, 10) >= query.from!);
      }

      if (query.to) {
        filtered = filtered.filter((m) => m.receivedAt.slice(0, 10) <= query.to!);
      }

      // Newest (largest uid) first
      filtered.sort((a, b) => {
        const uidA = parseInt(a.messageId.split("-")[1], 10);
        const uidB = parseInt(b.messageId.split("-")[1], 10);
        return uidB - uidA;
      });

      const total = filtered.length;
      const sliced = filtered.slice(query.offset, query.offset + query.limit);

      const summaries = sliced.map((m) => ({
        messageId: m.messageId,
        receivedAt: m.receivedAt,
        attachments: m.attachments,
        senderName: m.senderName,
        senderAddress: m.senderAddress,
        subject: m.subject,
      }));

      return { total, messages: summaries };
    },
    read: async (account, messageId, signal) => {
      let dateStr: string;
      try {
        const result = await newestDate();
        dateStr = result ?? new Date().toISOString().slice(0, 10);
      } catch {
        dateStr = new Date().toISOString().slice(0, 10);
      }
      const messages = sampleBodies(dateStr);

      const msg = messages.find((m) => m.messageId === messageId);
      if (!msg) {
        throw new EmailError(GONE_MESSAGE, 400);
      }
      return msg;
    },
  };
}
// FACTORY:END create-sample-source
```

## Failures, diagnosis and fixes
Type check errors (the tests pass except as noted; change no behavior):
```
packages/server/src/sample-mail.ts(149,31): error TS2345: Argument of type 'string | undefined' is not assignable to parameter of type 'string'.
    > const uidA = parseInt(a.messageId.split("-")[1], 10);
packages/server/src/sample-mail.ts(150,31): error TS2345: Argument of type 'string | undefined' is not assignable to parameter of type 'string'.
    > const uidB = parseInt(b.messageId.split("-")[1], 10);
```
1. msg uid is what follows the '-': use Number(a.messageId.split("-")[1]).

## Context


## Tests
npm test runs tsc first.

## Constraints
Use only the file's existing imports. Don't add module-level functions, exports or imports (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess. Keep the doc comment above the function.

Do not deliberate at length; apply the numbered fixes and call write_function.
