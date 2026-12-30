// Made-up mail for sample mode: one Gmail inbox of receipts. Every name is invented. Opens no
// connection and reads no inbox file.
import {
  EmailError,
  GONE_MESSAGE,
  type MailAccount,
  type MailBody,
  type MailSource,
} from "./mail-source.ts";
import { htmlToPlain } from "./mime-text.ts";

export const SAMPLE_ACCOUNT: MailAccount = {
  id: "00000000-0000-4000-8000-000000000001",
  provider: "gmail",
  address: "receipts@example.com",
  password: "sample",
};

/** The UIDVALIDITY of the sample inbox. */
export const SAMPLE_VALIDITY = 1;

export type SampleMessage = {
  uid: number;
  /** Days before the anchor date that it arrived. */
  daysAgo: number;
  senderName: string;
  senderAddress: string;
  subject: string;
  attachments: number;
} & ({ text: string } | { html: string });

/** Oldest first: a larger uid is newer. */
export const SAMPLE_MESSAGES: readonly SampleMessage[] = [
  { uid: 1, daysAgo: 41, senderName: "Lumen Cinema", senderAddress: "tickets@lumencinema.example", subject: "Your tickets", attachments: 1,
    text: "Thanks for booking.\n\n2 x Adult ticket  $24.00\nBooking fee  $1.50\nTotal paid  $25.50\nCard ending 4242" },
  { uid: 2, daysAgo: 33, senderName: "StreamBox", senderAddress: "billing@streambox.example", subject: "Your monthly receipt", attachments: 0,
    text: "StreamBox Standard, monthly plan\nAmount charged: $15.99\nNext payment in one month." },
  { uid: 3, daysAgo: 27, senderName: "Harbor Books", senderAddress: "orders@harborbooks.example", subject: "Receipt for your order", attachments: 0,
    html: "<html><head><style>td{color:red}</style></head><body><h1>Harbor Books</h1><img src=\"https://harborbooks.example/pixel.gif\"><table><tr><td>The Quiet Tide</td><td>$18.00</td></tr><tr><td>Shipping</td><td>$4.99</td></tr><tr><td>Order total</td><td>$22.99</td></tr></table><p><a href=\"https://harborbooks.example/o/88\">View order</a></p></body></html>" },
  { uid: 4, daysAgo: 21, senderName: "Sam Rivera", senderAddress: "sam.rivera@example.com", subject: "Fwd: Your Green Basket receipt", attachments: 0,
    text: "---------- Forwarded message ---------\nFrom: Green Basket <receipts@greenbasket.example>\nDate: the week before\nSubject: Your Green Basket receipt\n\nMilk  $3.49\nApples  $5.20\nBread  $4.10\nTotal  $12.79" },
  { uid: 5, daysAgo: 16, senderName: "City Power", senderAddress: "no-reply@citypower.example", subject: "Payment received", attachments: 1,
    text: "We received your electricity payment of $84.12. The bill is attached." },
  { uid: 6, daysAgo: 12, senderName: "Trailhead Outfitters", senderAddress: "help@trailhead.example", subject: "Your refund is on its way", attachments: 0,
    text: "We've refunded $39.95 for the returned rain jacket. It can take a few days to show on your card." },
  { uid: 7, daysAgo: 9, senderName: "Papierladen Nord", senderAddress: "shop@papierladen.example", subject: "Order confirmation", attachments: 0,
    text: "Thank you for your order.\n\nNotebook set  EUR 16.00\nShipping  EUR 6.50\nTotal  EUR 22.50\nYour bank converts this to US dollars." },
  { uid: 8, daysAgo: 6, senderName: "Corner Coffee", senderAddress: "receipts@cornercoffee.example", subject: "Your receipt", attachments: 0,
    html: "<div><p>Corner Coffee</p><p>Latte $5.25</p><p>Total $5.25</p></div>" },
  { uid: 9, daysAgo: 3, senderName: "Harbor Books", senderAddress: "news@harborbooks.example", subject: "New arrivals this week", attachments: 0,
    html: "<p>This week's picks, from $9.00. <a href=\"https://harborbooks.example/new\">Browse</a></p>" },
  { uid: 10, daysAgo: 1, senderName: "QuickRide", senderAddress: "receipts@quickride.example", subject: "Your trip receipt", attachments: 0,
    text: "Trip fare  $13.40\nTip  $2.00\nTotal  $15.40" },
];

// FACTORY:BEGIN sample-mail-list
/**
 * SAMPLE_MESSAGES as MailBody, in the same order. `today` is "YYYY-MM-DD". Each: messageId
 * `${SAMPLE_VALIDITY}-${uid}`; receivedAt is 12:00:00.000Z on the date daysAgo days before
 * `today`, as toISOString(); body is `text`, or htmlToPlain(html).text; cut is false (or
 * htmlToPlain's cut); attachments, senderName, senderAddress and subject as they are.
 */
export function sampleBodies(today: string): MailBody[] {
  const todayDate = new Date(today + "T12:00:00.000Z");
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
        const uidA = Number(a.messageId.split("-")[1]);
        const uidB = Number(b.messageId.split("-")[1]);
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
