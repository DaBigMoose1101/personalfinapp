// Test support only: a stand-in for the Gemini API on 127.0.0.1 that records every request and
// answers with scripted streams, including tool calls the model was never offered.
import { createServer, type ServerResponse } from "node:http";
import type { FakeApi, Recorded } from "./fake-anthropic.ts";

export type Part = { text: string } | { functionCall: { id: string; name: string; args: unknown } };
export type GeminiRequest = {
  contents: { role: string; parts: Record<string, unknown>[] }[];
  tools?: { functionDeclarations?: { name: string }[] }[];
};
export type GeminiReply = { parts: Part[] } | { status: number; message: string } | "hang";

const response = (parts: Part[]) => ({
  candidates: [{ content: { role: "model", parts }, finishReason: "STOP", index: 0 }],
  usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1, totalTokenCount: 2 },
});

function json(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

/** `answer` is called for each request for the model, with `side` true for the unstreamed ones. */
export async function startFakeGemini(answer: (request: GeminiRequest, side: boolean) => GeminiReply): Promise<FakeApi> {
  const requests: Recorded[] = [];
  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => {
      const body = Buffer.concat(chunks).toString("utf8");
      const url = req.url ?? "";
      requests.push({ method: req.method ?? "", url, headers: req.headers, body });
      if (url.includes(":countTokens")) return json(res, 200, { totalTokens: 1 });
      const streamed = url.includes(":streamGenerateContent");
      if (req.method !== "POST" || (!streamed && !url.includes(":generateContent"))) {
        return json(res, 404, { error: { code: 404, message: "not found", status: "NOT_FOUND" } });
      }
      const reply = answer(JSON.parse(body) as GeminiRequest, !streamed);
      if (reply === "hang") return;
      if ("status" in reply) return json(res, reply.status, { error: { code: reply.status, message: reply.message } });
      if (!streamed) return json(res, 200, response(reply.parts));
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      res.end(`data: ${JSON.stringify(response(reply.parts))}\n\n`);
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const { port } = server.address() as { port: number };
  return {
    url: `http://127.0.0.1:${port}`,
    requests,
    close: () =>
      new Promise<void>((done) => {
        server.close(() => done());
        server.closeAllConnections();
      }),
  };
}
