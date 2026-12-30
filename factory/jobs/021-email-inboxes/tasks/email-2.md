target: packages/server/src/email.ts
markers: email-find, email-search, email-read, email-close, create-email

## Functions

```ts
  // FACTORY:BEGIN email-find
  /** The account with that id, else throws EmailError(UNKNOWN_INBOX_MESSAGE, 404). */
  private find(inboxId: string): MailAccount {
    throw new Error("not implemented");
  }
  // FACTORY:END email-find

  // FACTORY:BEGIN email-search
  /**
   * account = this.find(input.inboxId), then this.run with source.search(account, { text,
   * sender, from, to, limit, offset } taken from input (no inboxId), signal).
   */
  async search(input: SearchEmailInput): Promise<MailPage> {
    throw new Error("not implemented");
  }
  // FACTORY:END email-search

  // FACTORY:BEGIN email-read
  /** account = this.find(input.inboxId), then this.run with source.read(account, input.messageId, signal). */
  async read(input: ReadEmailInput): Promise<MailBody> {
    throw new Error("not implemented");
  }
  // FACTORY:END email-read

  // FACTORY:BEGIN email-close
  /**
   * Marks closed, aborts this.closing (which stops every operation), and resolves once
   * everything in this.running has settled (Promise.allSettled). Safe to call twice.
   */
  async close(): Promise<void> {
    throw new Error("not implemented");
  }
  // FACTORY:END email-close

// FACTORY:BEGIN create-email
/**
 * Sample mode: new EmailManager(options, [SAMPLE_ACCOUNT], null): no file is read. Otherwise
 * const { inboxes, setup } = await loadEmailInboxes(options.configDir, options.fileName) and
 * new EmailManager(options, inboxes, setup). Contacts no source.
 */
export async function createEmail(options: EmailOptions): Promise<Email> {
  throw new Error("not implemented");
}
// FACTORY:END create-email
```

## Context
Read packages/server/src/email.ts: the class fields, and this.run which the other methods use. Other types: packages/server/src/mail-source.ts (MailAccount, MailQuery, MailSummary, MailBody, MailPage, MailSource, EmailError and messages). loadEmailInboxes: packages/server/src/email-files.ts. SAMPLE_ACCOUNT: sample-mail.ts.

## Tests
packages/server/src/email.test.ts

## Constraints
Use only the file's existing imports. Don't add functions, exports or imports at module level (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess. No console output. 
