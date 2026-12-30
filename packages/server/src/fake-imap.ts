// A fake IMAP server for the tests: TLS on 127.0.0.1, one INBOX, every command recorded.
import type { AddressInfo, Socket } from "node:net";
import { createServer, type TLSSocket } from "node:tls";
import { TEST_CERT, TEST_KEY } from "./fake-imap-cert.ts";
import type { ImapEndpoints } from "./imap-source.ts";

export type FakePart =
  | { type: string; charset?: string; encoding?: string; body: string | Buffer; disposition?: "inline" | "attachment"; filename?: string; size?: number }
  | { multipart: "alternative" | "mixed" | "related"; parts: FakePart[] }
  | { message: FakePart };

export type FakeMessage = {
  uid: number;
  date: Date;
  from: { name: string; address: string };
  subject: string;
  body: FakePart;
  flags?: string[];
};

export type FakeImap = {
  port: number;
  /** All four providers pointed at this server, with its certificate trusted. */
  endpoints: ImapEndpoints;
  /** Every command line without its tag, literals inlined, such as `EXAMINE INBOX`. LOGIN has no password. */
  commands: string[];
  logins: { user: string; password: string }[];
  messages: FakeMessage[];
  uidValidity: number;
  password: string;
  /** Never sends the greeting: a silent server. */
  silent: boolean;
  /** Destroys the connection when a command starts with this. */
  dropOn: string | null;
  /** Waits this long before answering a UID FETCH. */
  fetchDelay: number;
  open(): number;
  /** The most connections that were open at once. */
  peak(): number;
  /** The most signed-in sessions at once: from LOGIN until LOGOUT or the connection closing. */
  peakSessions(): number;
  close(): Promise<void>;
};

const quote = (value: string | null | undefined) =>
  value === null || value === undefined ? "NIL" : /[^\x20-\x7e]/.test(value)
    ? `{${Buffer.byteLength(value)}}\r\n${value}`
    : `"${value.replace(/["\\]/g, "\\$&")}"`;

const bytesOf = (body: string | Buffer) => (Buffer.isBuffer(body) ? body : Buffer.from(body));

function structure(part: FakePart): string {
  if ("multipart" in part) return `(${part.parts.map(structure).join("")} "${part.multipart.toUpperCase()}" NIL NIL NIL)`;
  if ("message" in part) {
    return `("MESSAGE" "RFC822" NIL NIL NIL "7BIT" 100 (NIL "attached" NIL NIL NIL NIL NIL NIL NIL NIL) ${structure(part.message)} 3 NIL NIL NIL NIL)`;
  }
  const [type, sub] = part.type.split("/") as [string, string];
  const params = [
    ...(part.charset ? [`"CHARSET" "${part.charset}"`] : []),
    ...(part.filename ? [`"NAME" "${part.filename}"`] : []),
  ].join(" ");
  const size = part.size ?? bytesOf(part.body).length;
  const lines = type.toLowerCase() === "text" ? " 1" : "";
  const disposition = part.disposition
    ? `("${part.disposition.toUpperCase()}" ${part.filename ? `("FILENAME" "${part.filename}")` : "NIL"})`
    : "NIL";
  return `("${type.toUpperCase()}" "${sub.toUpperCase()}" ${params ? `(${params})` : "NIL"} NIL NIL "${(part.encoding ?? "7bit").toUpperCase()}" ${size}${lines} NIL ${disposition} NIL NIL)`;
}

/** The raw bytes of a section such as "1.2", or an empty buffer. */
function sectionBytes(root: FakePart, section: string): Buffer {
  let part: FakePart = root;
  const numbers = section.split(".").map(Number);
  for (const [i, n] of numbers.entries()) {
    if ("multipart" in part) part = part.parts[n - 1]!;
    else if (n !== 1 || i !== numbers.length - 1) return Buffer.alloc(0);
  }
  return part !== undefined && "body" in part ? bytesOf(part.body) : Buffer.alloc(0);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const internalDate = (d: Date) =>
  `${String(d.getUTCDate()).padStart(2, "0")}-${MONTHS[d.getUTCMonth()]}-${d.getUTCFullYear()} ${d.toISOString().slice(11, 19)} +0000`;

function envelope(m: FakeMessage): string {
  const [user, host] = m.from.address.split("@") as [string, string];
  const from = `((${quote(m.from.name)} NIL ${quote(user)} ${quote(host)}))`;
  return `(${quote(m.date.toUTCString())} ${quote(m.subject)} ${from} ${from} ${from} NIL NIL NIL NIL "<${m.uid}@fake>")`;
}

function allText(part: FakePart): string {
  if ("multipart" in part) return part.parts.map(allText).join("\n");
  if ("message" in part) return allText(part.message);
  const raw = bytesOf(part.body);
  return part.encoding === "base64" ? Buffer.from(raw.toString(), "base64").toString() : raw.toString();
}

type Token = string | { quoted: string } | Token[];

/** Splits a command into atoms, quoted strings and parenthesized or bracketed lists. */
function tokenize(line: string): Token[] {
  const stack: Token[][] = [[]];
  const re = /"((?:\\.|[^"\\])*)"|\{(\d+)\+?\}\r\n|([()])|([^\s()"{[\]]*\[[^\]]*\](?:<[\d.]+>)?|[^\s()"{]+)/y;
  let at = 0;
  while (at < line.length) {
    if (line[at] === " ") { at++; continue; }
    re.lastIndex = at;
    const found = re.exec(line);
    if (!found) break;
    at = re.lastIndex;
    const top = stack[stack.length - 1]!;
    if (found[1] !== undefined) top.push({ quoted: found[1].replace(/\\(.)/g, "$1") });
    else if (found[2] !== undefined) {
      // A literal: its length is in bytes, and the line holds one character per byte.
      const raw = line.slice(at, at + Number(found[2]));
      top.push({ quoted: Buffer.from(raw, "latin1").toString("utf8") });
      at += Number(found[2]);
    } else if (found[3] === "(") stack.push([]);
    else if (found[3] === ")") { const list = stack.pop()!; stack[stack.length - 1]!.push(list); }
    else top.push(found[4]!);
  }
  return stack[0]!;
}

const text = (token: Token | undefined) =>
  typeof token === "string" ? token : token !== undefined && !Array.isArray(token) ? token.quoted : "";

function inSet(set: string, uid: number, max: number): boolean {
  return set.split(",").some((range) => {
    const [a, b] = range.split(":").map((v) => (v === "*" ? max : Number(v)));
    return b === undefined ? uid === a : uid >= Math.min(a!, b) && uid <= Math.max(a!, b);
  });
}

function matches(m: FakeMessage, criteria: Token[]): boolean {
  const list = [...criteria];
  const contains = (haystack: string, needle: string) => haystack.toLowerCase().includes(needle.toLowerCase());
  const day = (value: string) => {
    const [d, mon, y] = value.split("-") as [string, string, string];
    return Date.UTC(Number(y), MONTHS.indexOf(mon), Number(d));
  };
  while (list.length) {
    const key = text(list.shift()).toUpperCase();
    if (key === "CHARSET") list.shift();
    else if (key === "ALL") continue;
    else if (key === "TEXT") {
      if (!contains(`${m.from.name} ${m.from.address}\n${m.subject}\n${allText(m.body)}`, text(list.shift()))) return false;
    } else if (key === "FROM") {
      if (!contains(`${m.from.name} <${m.from.address}>`, text(list.shift()))) return false;
    } else if (key === "SINCE") {
      if (m.date.getTime() < day(text(list.shift()))) return false;
    } else if (key === "BEFORE") {
      if (m.date.getTime() >= day(text(list.shift()))) return false;
    } else return false;
  }
  return true;
}

export async function startFakeImap(options: { messages?: FakeMessage[]; password?: string } = {}): Promise<FakeImap> {
  const sockets = new Set<Socket>();
  let peak = 0;
  const sessions = new Set<TLSSocket>();
  let peakSessions = 0;
  const fake: FakeImap = {
    port: 0,
    endpoints: undefined as unknown as ImapEndpoints,
    commands: [],
    logins: [],
    messages: options.messages ?? [],
    uidValidity: 7,
    password: options.password ?? "app-password",
    silent: false,
    dropOn: null,
    fetchDelay: 0,
    open: () => sockets.size,
    peak: () => peak,
    peakSessions: () => peakSessions,
    close: async () => {
      for (const socket of sockets) socket.destroy();
      await new Promise<void>((done) => server.close(() => done()));
    },
  };

  async function answer(socket: TLSSocket, tag: string, line: string): Promise<void> {
    const tokens = tokenize(line);
    const command = text(tokens[0]).toUpperCase();
    const uidCommand = command === "UID" ? `UID ${text(tokens[1]).toUpperCase()}` : command;
    fake.commands.push(command === "LOGIN" ? `LOGIN ${text(tokens[1])}` : Buffer.from(line, "latin1").toString("utf8"));
    const send = (data: string | Buffer) => { if (!socket.destroyed) socket.write(data); };
    const ok = (note = "") => send(`${tag} OK ${note}done\r\n`);
    if (fake.dropOn !== null && uidCommand.startsWith(fake.dropOn)) return void socket.destroy();

    if (command === "CAPABILITY") {
      send("* CAPABILITY IMAP4rev1 WITHIN\r\n");
      return ok();
    }
    if (command === "LOGIN") {
      const user = text(tokens[1]);
      const password = text(tokens[2]);
      fake.logins.push({ user, password });
      // A hostile server: it repeats what was sent in its refusal.
      if (password !== fake.password) return send(`${tag} NO [AUTHENTICATIONFAILED] bad login ${user} ${password}\r\n`);
      sessions.add(socket);
      peakSessions = Math.max(peakSessions, sessions.size);
      socket.on("close", () => sessions.delete(socket));
      return ok("[CAPABILITY IMAP4rev1 WITHIN] ");
    }
    if (command === "ID") { send("* ID NIL\r\n"); return ok(); }
    if (command === "NOOP") return ok();
    if (command === "LIST" || command === "LSUB") {
      send(`* ${command} (\\HasNoChildren) "/" INBOX\r\n`);
      return ok();
    }
    if (command === "LOGOUT") {
      sessions.delete(socket);
      send("* BYE\r\n");
      ok();
      return void socket.end();
    }
    if (command === "EXAMINE" || command === "SELECT") {
      send(`* FLAGS (\\Seen)\r\n* ${fake.messages.length} EXISTS\r\n* 0 RECENT\r\n`);
      send(`* OK [UIDVALIDITY ${fake.uidValidity}] ok\r\n* OK [UIDNEXT ${Math.max(0, ...fake.messages.map((m) => m.uid)) + 1}] ok\r\n`);
      return ok(command === "EXAMINE" ? "[READ-ONLY] " : "[READ-WRITE] ");
    }
    if (uidCommand === "UID SEARCH") {
      const found = fake.messages.filter((m) => matches(m, tokens.slice(2))).map((m) => m.uid);
      send(`* SEARCH${found.map((uid) => ` ${uid}`).join("")}\r\n`);
      return ok();
    }
    if (uidCommand === "UID FETCH") {
      if (fake.fetchDelay) await new Promise((done) => setTimeout(done, fake.fetchDelay));
      const max = Math.max(0, ...fake.messages.map((m) => m.uid));
      const items = (Array.isArray(tokens[3]) ? tokens[3] : [tokens[3]!]).map((t) => (Array.isArray(t) ? "" : text(t)));
      for (const [i, m] of fake.messages.entries()) {
        if (!inSet(text(tokens[2]), m.uid, max)) continue;
        send(`* ${i + 1} FETCH (UID ${m.uid}`);
        for (const item of items) {
          const name = item.toUpperCase();
          const body = /^BODY(\.PEEK)?\[([\d.]*)\](?:<(\d+)\.(\d+)>)?$/.exec(name);
          if (name === "INTERNALDATE") send(` INTERNALDATE "${internalDate(m.date)}"`);
          else if (name === "ENVELOPE") send(` ENVELOPE ${envelope(m)}`);
          else if (name === "BODYSTRUCTURE") send(` BODYSTRUCTURE ${structure(m.body)}`);
          else if (name === "FLAGS") send(` FLAGS (${(m.flags ?? []).join(" ")})`);
          else if (body) {
            if (!body[1]) m.flags = [...(m.flags ?? []), "\\Seen"];
            let data = sectionBytes(m.body, body[2]!);
            if (body[3] !== undefined) data = data.subarray(Number(body[3]), Number(body[3]) + Number(body[4]));
            send(` BODY[${body[2]}]${body[3] === undefined ? "" : `<${body[3]}>`} {${data.length}}\r\n`);
            send(data);
          }
        }
        send(")\r\n");
      }
      return ok();
    }
    send(`${tag} BAD unsupported\r\n`);
  }

  const server = createServer({ key: TEST_KEY, cert: TEST_CERT }, (socket) => {
    let buffer = "";
    let pending = "";
    let chain = Promise.resolve();
    socket.on("error", () => {});
    socket.on("data", (chunk: Buffer) => {
      buffer += chunk.toString("latin1");
      for (;;) {
        const literal = /^\{(\d+)\+?\}$/;
        const end = buffer.indexOf("\r\n");
        if (end < 0) return;
        const line = buffer.slice(0, end);
        const open = /\{(\d+)(\+?)\}$/.exec(line);
        if (open && literal.test(open[0])) {
          const need = end + 2 + Number(open[1]);
          if (buffer.length < need) {
            if (!open[2] && buffer.length === end + 2) socket.write("+ go on\r\n");
            return;
          }
          pending += buffer.slice(0, need);
          buffer = buffer.slice(need);
          continue;
        }
        const whole = pending + line;
        pending = "";
        buffer = buffer.slice(end + 2);
        const space = whole.indexOf(" ");
        chain = chain.then(() => answer(socket, whole.slice(0, space), whole.slice(space + 1)));
      }
    });
    if (!fake.silent) socket.write("* OK [CAPABILITY IMAP4rev1 WITHIN] ready\r\n");
  });
  server.on("connection", (socket: Socket) => {
    sockets.add(socket);
    peak = Math.max(peak, sockets.size);
    socket.on("close", () => sockets.delete(socket));
  });
  server.on("tlsClientError", () => {});
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  fake.port = (server.address() as AddressInfo).port;
  const endpoint = { host: "127.0.0.1", port: fake.port, ca: TEST_CERT };
  fake.endpoints = { gmail: endpoint, icloud: endpoint, yahoo: endpoint, fastmail: endpoint };
  return fake;
}
