// Test support only: a stand-in for the Anthropic API on 127.0.0.1 that records every request
// and answers with scripted streams, including tool calls the model was never offered.
import { createServer, type IncomingHttpHeaders, type ServerResponse } from "node:http";

export type Block =
  | { type: "text"; text: string }
  | { type: "tool_use"; id: string; name: string; input: unknown };

export type Recorded = { method: string; url: string; headers: IncomingHttpHeaders; body: string };

export type MessagesRequest = {
  model: string;
  system?: unknown;
  messages: { role: string; content: unknown }[];
  tools?: { name: string }[];
};

/** What to answer a /v1/messages request with. A status other than 200 sends an API error. */
export type Reply = { blocks: Block[]; stopReason?: string } | { status: number; errorType: string } | "hang";

export type FakeApi = {
  url: string;
  requests: Recorded[];
  close(): Promise<void>;
};

function sse(res: ServerResponse, event: string, data: object): void {
  res.write(`event: ${event}\ndata: ${JSON.stringify({ type: event, ...data })}\n\n`);
}

function stream(res: ServerResponse, model: string, blocks: Block[], stopReason: string): void {
  res.writeHead(200, { "Content-Type": "text/event-stream" });
  sse(res, "message_start", {
    message: {
      id: `msg_${Math.random().toString(36).slice(2)}`, type: "message", role: "assistant", model, content: [],
      stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 },
    },
  });
  blocks.forEach((block, index) => {
    if (block.type === "text") {
      sse(res, "content_block_start", { index, content_block: { type: "text", text: "" } });
      sse(res, "content_block_delta", { index, delta: { type: "text_delta", text: block.text } });
    } else {
      sse(res, "content_block_start", { index, content_block: { ...block, input: {} } });
      sse(res, "content_block_delta", {
        index, delta: { type: "input_json_delta", partial_json: JSON.stringify(block.input) },
      });
    }
    sse(res, "content_block_stop", { index });
  });
  sse(res, "message_delta", { delta: { stop_reason: stopReason, stop_sequence: null }, usage: { output_tokens: 1 } });
  sse(res, "message_stop", {});
  res.end();
}

/** `answer` is called for each POST /v1/messages, with the parsed request. */
export async function startFakeApi(answer: (request: MessagesRequest) => Reply): Promise<FakeApi> {
  const requests: Recorded[] = [];
  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => {
      const body = Buffer.concat(chunks).toString("utf8");
      const url = req.url ?? "";
      requests.push({ method: req.method ?? "", url, headers: req.headers, body });
      const path = url.split("?")[0];
      if (req.method === "POST" && path === "/v1/messages/count_tokens") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end('{"input_tokens":1}');
        return;
      }
      if (req.method !== "POST" || path !== "/v1/messages") {
        res.writeHead(404, { "Content-Type": "application/json" });
        res.end('{"type":"error","error":{"type":"not_found_error","message":"not found"}}');
        return;
      }
      const request = JSON.parse(body) as MessagesRequest;
      const reply = answer(request);
      if (reply === "hang") return;
      if ("status" in reply) {
        res.writeHead(reply.status, { "Content-Type": "application/json", "x-should-retry": "false" });
        res.end(JSON.stringify({ type: "error", error: { type: reply.errorType, message: "made-up failure" } }));
        return;
      }
      const usesTools = reply.blocks.some((block) => block.type === "tool_use");
      stream(res, request.model, reply.blocks, reply.stopReason ?? (usesTools ? "tool_use" : "end_turn"));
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
