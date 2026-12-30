// What the bank routes reply with. Types only, with no imports.

/** One bank the user connected. */
export type ConnectedBank = {
  id: string;
  name: string;
  /** ISO date-time of the last successful sync, or null. */
  syncedAt: string | null;
  /** Accounts of a kind the app doesn't support. */
  skippedAccounts: number;
  error: string | null;
  /** The bank's login expired: it won't update until the user signs in again. */
  needsSignIn: boolean;
};

export type BankState = {
  status: "idle" | "connecting" | "syncing";
  /** What the user must fix before banks can be used, or null. */
  setup: string | null;
  /** The Plaid Hosted Link page, only while connecting. */
  linkUrl: string | null;
  /** The bank a sign-in renewal is under way for, only while connecting; null for a new bank. */
  signInBankId: string | null;
  banks: ConnectedBank[];
  error: string | null;
  /** Plaid's permanent connection slots, or null where they are not counted (the sandbox). */
  slots: SlotUse | null;
};

export type SlotUse = { used: number; limit: 10 };
