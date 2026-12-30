// The read-only email inboxes: what the dashboard and the server share. No zod.

/** The providers an inbox can be connected to, in the order they are shown. */
export const EMAIL_PROVIDERS = [
  { id: "gmail", label: "Gmail" },
  { id: "icloud", label: "iCloud" },
  { id: "yahoo", label: "Yahoo" },
  { id: "fastmail", label: "Fastmail" },
] as const;

export type EmailProviderId = (typeof EMAIL_PROVIDERS)[number]["id"];
export type InboxStatus = "unchecked" | "ok" | "refused" | "unreachable";

export type EmailInbox = {
  id: string;
  /** The provider's label, then " 2", " 3" for later inboxes of the same provider. */
  name: string;
  provider: EmailProviderId;
  address: string;
  status: InboxStatus;
  checkedAt: string | null;
};

export type EmailState = { sample: boolean; checking: boolean; setup: string | null; inboxes: EmailInbox[] };
