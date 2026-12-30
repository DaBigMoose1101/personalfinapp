// Test support only: answers the dashboard's chat request with an empty chat, for tests that
// are about something else, and passes everything else to their own fetch.
type Fetch = (input: string, init: RequestInit) => Promise<Response>;

export function withIdleChat(fetchFn: Fetch): Fetch {
  return (input, init) =>
    input === "/api/chat"
      ? Promise.resolve(new Response(JSON.stringify({ agent: "claude", status: "idle", messages: [], error: null })))
      : fetchFn(input, init);
}
