target: packages/server/src/lookup.ts
markers: search-service

## Functions (current code)
```ts
/**
 * One request to the search service (the JSON format of SearXNG). Copies `url`, sets the query
 * parameters q=<query> and format=json (keeping the others), and calls fetch with only the header
 * "Accept: application/json", redirect: "error" and signal: AbortSignal.timeout(timeoutMs).
 * Rejects if the request fails or times out, the status is not 200, the body is over
 * MAX_REPLY_BYTES (count the bytes while reading res.body and stop there), it is not JSON, or it
 * has no array `results`. Otherwise, from `results` in order: skip items that are not objects with
 * a string `title`; title = cleanBankText(title.slice(0, 1000)); snippet the same from `content`,
 * or "" if `content` is not a string; skip items where both are ""; return at most MAX_RESULTS.
 * Nothing else from the reply is returned (no addresses).
 */
export async function searchService(url: URL, query: string, timeoutMs: number): Promise<LookupResult[]> {
  // Copy URL and set query parameters
  const searchUrl = new URL(url);
  searchUrl.searchParams.set("q", query);
  searchUrl.searchParams.set("format", "json");

  const response = await fetch(searchUrl.href, {
    headers: { Accept: "application/json" },
    redirect: "error",
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (response.status !== 200) {
    throw new Error(`HTTP ${response.status}`);
  }

  // Read body and check size
  const reader = response.body!.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    totalBytes += value.length;
    if (totalBytes > MAX_REPLY_BYTES) {
      reader.cancel();
      throw new Error("Reply exceeds MAX_REPLY_BYTES");
    }
    chunks.push(value);
  }

  // Concatenate chunks
  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.length;
  }

  // Parse JSON
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(combined));
  } catch {
    throw new Error("Response is not valid JSON");
  }

  // Check for results array
  if (!parsed || typeof parsed !== "object" || !Array.isArray((parsed as Record<string, unknown>).results)) {
    throw new Error("Response has no results array");
  }

  const results: unknown[] = (parsed as Record<string, unknown>).results;
  const output: LookupResult[] = [];

  for (const item of results) {
    if (output.length >= MAX_RESULTS) break;

    // Skip if not an object with a string title
    if (!item || typeof item !== "object" || !("title" in item) || typeof (item as Record<string, unknown>).title !== "string") {
      continue;
    }

    const title = cleanBankText((item as Record<string, unknown>).title.slice(0, 1000));
    const content = (item as Record<string, unknown>).content;
    const snippet = typeof content === "string" ? content : "";

    // Skip items where both are empty
    if (title === "" && snippet === "") continue;

    output.push({ title, snippet });
  }

  return output;
}
```

## Failure
lookup.test.ts "sends only the query and returns cleaned titles and snippets": the snippet is returned raw (not passed through cleanBankText), so unmasked, unlimited web text reaches the agent.
tsc: line "const results: unknown[] = ..." Type 'unknown' is not assignable to 'unknown[]'; "Object is of type 'unknown'" at .title.slice.

## Fixes
1. snippet = typeof content === "string" ? cleanBankText(content.slice(0, 1000)) : "".
2. After the check, `const results = (parsed as { results: unknown[] }).results;`
3. Cast each item once: `const { title: rawTitle, content } = item as { title?: unknown; content?: unknown };` after checking item is a non-null object, then `if (typeof rawTitle !== "string") continue;`.

## Context
cleanBankText is imported.

## Tests
packages/server/src/lookup.test.ts

## Constraints
Use only the imports already in the file; add none and add no new top-level functions. Keep each signature exactly.
