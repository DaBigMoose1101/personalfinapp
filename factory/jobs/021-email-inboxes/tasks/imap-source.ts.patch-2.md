target: packages/server/src/imap-source.ts
markers: search-inbox, read-message

## Current code

```ts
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
  const uidsResult = await client.search(searchCriteria(query), { uid: true });
  if (!Array.isArray(uidsResult)) {
    throw new EmailError(UNREACHABLE_MESSAGE, 502);
  }

  const total = uidsResult.length;
  const sorted = [...uidsResult].sort((a, b) => b - a);
  const page = sorted.slice(query.offset, query.offset + query.limit);

  if (page.length === 0) {
    return { total, messages: [] };
  }

  const rows = await client.fetchAll(page.join(","), { uid: true, envelope: true, internalDate: true, bodyStructure: true }, { uid: true });

  // Build a set of uids in the page for quick lookup
  const pageUidSet = new Set(page);

  // Filter rows to only those whose uid is in the page, then sort newest first
  const validRows = rows.filter((row) => pageUidSet.has(row.uid));
  validRows.sort((a, b) => b.uid - a.uid);

  const summaries = validRows.map((row) => toSummary(row, String(client.mailbox!.uidValidity)));

  return { total, messages: summaries };
}
// FACTORY:END search-inbox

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
  // Parse messageId
  const dashIdx = messageId.lastIndexOf("-");
  if (dashIdx === -1) {
    throw new EmailError(GONE_MESSAGE, 400);
  }
  const validity = messageId.slice(0, dashIdx);
  const uidStr = messageId.slice(dashIdx + 1);
  const uid = Number(uidStr);

  // Validate validity
  if (validity !== String(client.mailbox.uidValidity)) {
    throw new EmailError(GONE_MESSAGE, 400);
  }

  // Validate uid: must be integer from 1 to 4294967295
  if (!Number.isInteger(uid) || uid < 1 || uid > 4294967295) {
    throw new EmailError(GONE_MESSAGE, 400);
  }

  // Fetch the message with envelope, bodyStructure, etc.
  const message = await client.fetchOne(String(uid), {
    uid: true,
    envelope: true,
    internalDate: true,
    bodyStructure: true,
  }, { uid: true });

  if (!message || message.uid !== uid) {
    throw new EmailError(GONE_MESSAGE, 400);
  }

  // Plan the body
  const plan = message.bodyStructure ? planBody(message.bodyStructure) : { parts: [], attachments: 0, cut: false };

  // Fetch planned parts with shared budget
  let budget = MAX_BODY_BYTES;
  let cut = plan.cut;
  const texts: string[] = [];

  async function fetchText(part: PlannedPart): Promise<string> {
    if (budget <= 0) {
      cut = true;
      return "";
    }

    const section = part.section.toLowerCase();
    const result = await client.fetchOne(String(uid), {
      bodyParts: [{ key: section, start: 0, maxLength: budget + 1 }],
    }, { uid: true });

    if (result === false) {
      throw new EmailError(GONE_MESSAGE, 400);
    }

    const bytes = result.bodyParts?.get(section) ?? Buffer.from([]);
    const kept = bytes.length > budget ? budget : bytes.length;
    budget -= kept;
    if (bytes.length > budget + kept) {
      cut = true;
    }

    const text = decodeBytes(bytes.subarray(0, kept), part.encoding, part.charset);

    if (part.html) {
      const result = htmlToPlain(text);
      if (result.cut) cut = true;
      return result.text;
    }

    return text;
  }

  for (const part of plan.parts) {
    let text = await fetchText(part);

    // If HTML part's text is empty after trim and has a fallback, fetch the fallback
    if (part.html && text.trim() === "" && part.fallback) {
      text = await fetchText(part.fallback);
    }

    if (text) {
      texts.push(text);
    }
  }

  const body = texts.join("\n\n");

  return {
    ...toSummary(message, validity),
    body,
    cut,
  };
}
// FACTORY:END read-message
```

## Failures, diagnosis and fixes
Type check errors (the tests pass except as noted; change no behavior):
```
packages/server/src/imap-source.ts(231,82): error TS2339: Property 'uidValidity' does not exist on type 'false | MailboxObject'.
    > const summaries = validRows.map((row) => toSummary(row, String(client.mailbox!.uidValidity)));
packages/server/src/imap-source.ts(270,42): error TS2339: Property 'uidValidity' does not exist on type 'false | MailboxObject'.
    > if (validity !== String(client.mailbox.uidValidity)) {
```
1. client.mailbox is `false | MailboxObject`: write `String(client.mailbox ? client.mailbox.uidValidity : "")` once into a const and use it.

## Context


## Tests
npm test runs tsc first.

## Constraints
Use only the file's existing imports. Don't add module-level functions, exports or imports (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess. Keep the doc comment above the function.

Do not deliberate at length; apply the numbered fixes and call write_function.
