target: packages/server/src/sample-mail.ts
markers: sample-mail-list

## Current code

```ts
// FACTORY:BEGIN sample-mail-list
/**
 * SAMPLE_MESSAGES as MailBody, in the same order. `today` is "YYYY-MM-DD". Each: messageId
 * `${SAMPLE_VALIDITY}-${uid}`; receivedAt is 12:00:00.000Z on the date daysAgo days before
 * `today`, as toISOString(); body is `text`, or htmlToPlain(html).text; cut is false (or
 * htmlToPlain's cut); attachments, senderName, senderAddress and subject as they are.
 */
export function sampleBodies(today: string): MailBody[] {
  const todayDate = new Date(today + "T00:00:00.000Z");
  return SAMPLE_MESSAGES.map((msg) => {
    const receivedDate = new Date(todayDate.getTime() - msg.daysAgo * 86_400_000);
    const receivedAt = receivedDate.toISOString();
    let body: string;
    let cut: boolean;
    if ("text" in msg) {
      body = msg.text;
      cut = false;
    } else {
      const result = htmlToPlain(msg.html);
      body = result.text;
      cut = result.cut;
    }
    return {
      messageId: `${SAMPLE_VALIDITY}-${msg.uid}`,
      receivedAt,
      attachments: msg.attachments,
      senderName: msg.senderName,
      senderAddress: msg.senderAddress,
      subject: msg.subject,
      body,
      cut,
    };
  });
}
// FACTORY:END sample-mail-list
```

## Failures, diagnosis and fixes
```
sampleBodies("2026-03-31"): message 10 (daysAgo 1) got receivedAt 2026-03-30T00:00:00.000Z, expected 2026-03-30T12:00:00.000Z
```
1. Base the date on noon: new Date(today + "T12:00:00.000Z").
2. Change nothing else.

## Context


## Tests
packages/server/src/sample-mail.test.ts

## Constraints
Use only the file's existing imports. Don't add module-level functions, exports or imports (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess. Keep the doc comment above the function.

Do not deliberate at length; apply the numbered fixes and call write_function.
