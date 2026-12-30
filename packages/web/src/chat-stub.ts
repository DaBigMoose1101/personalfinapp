// Test support only: answers the dashboard's chat and email requests with nothing in them, for
// tests that are about something else, and passes everything else to their own fetch.
type Fetch = (input: string, init: RequestInit) => Promise<Response>;

const IDLE: Record<string, unknown> = {
  "/api/chat": { agent: "claude", status: "idle", messages: [], error: null },
  "/api/email": { sample: false, checking: false, setup: null, inboxes: [] },
};

export function withIdleChat(fetchFn: Fetch): Fetch {
  return (input, init) => (input in IDLE ? Promise.resolve(new Response(JSON.stringify(IDLE[input]))) : fetchFn(input, init));
}
