#!/usr/bin/env python3
"""The factory's only bridge to the local Qwen model, served by llama.cpp.

    qwen.py --root <worktree> implement <brief.md>   let Qwen fill the brief's stubs
    qwen.py --root <worktree> patch <brief.md>       same, from a patch brief
    qwen.py --root <worktree> check <brief.md>       size a brief (no model call)
    qwen.py --root <worktree> strip <path>...        delete FACTORY marker lines
    qwen.py ping                                     is the model server up?
    qwen.py serve                                    start it, using config.json

--root is the job's git worktree, .worktrees/<job-id>. Qwen reads and writes only there.

A brief covers one file, or one chunk of a file's stubs. It starts with two header
lines: "target: <file>" and "markers: <id>, <id>, ..." ("marker: <id>" for one).
A brief over config's `chunk_tokens` or `chunk_functions` is refused; the builder
splits the file's stubs into chunks and runs them one at a time.

Qwen works in a tool-calling loop. This script runs every tool itself and checks it:
reads, listings and searches stay inside READ_ROOTS, and the only write is
`write_function(marker, code)`, which replaces the region between one of the brief's
own markers after check-ts.mjs confirms the syntax, name and signature. llama.cpp's built-in
server tools are never enabled.

Standard library only, plus Node and the parser pinned in factory/bin/package.json. Prints exactly one line (except `serve`, which becomes the
server). Exit status 0 on OK, 1 on ERROR.
"""

from __future__ import annotations

import fnmatch
import json
import os
import re
import subprocess
import sys
import textwrap
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
ROOT = REPO  # the job's worktree; set by --root
LOCAL = REPO / "factory" / "local"
CHECKER = Path(__file__).resolve().with_name("check-ts.mjs")
MAX_BRIEF_TOKENS = 24_000  # estimated as chars / 4
CHUNK_TOKENS = 10_000  # default brief budget per call; config "chunk_tokens"
CHUNK_FUNCTIONS = 8  # default stubs per call; config "chunk_functions"
TIMEOUT_S = 1800
FID = re.compile(r"^[\w.-]+$")
LOOPBACK = {"localhost", "127.0.0.1", "::1"}

# What Qwen's tools may read. Everything else (.git, factory/, dotfiles such as .env)
# is refused, even through a symlink.
READ_ROOTS = ("packages", "agent", "docs")
READ_FILES = ("README.md", "package.json", "tsconfig.json", "tsconfig.base.json")
SKIP_DIRS = {"node_modules", "dist", "coverage"}
CODE_SUFFIXES = {".ts", ".tsx"}
MAX_READ_LINES = 400
MAX_TOOL_CHARS = 24_000  # ~6k tokens, so one result can't overflow reply_reserve
MAX_GREP_HITS = 60
MAX_GREP_SECONDS = 10.0
MAX_FILE_BYTES = 2_000_000

# A marker is a whole line: a comment opener, FACTORY:BEGIN|END, the function id,
# and an optional comment closer.
_COMMENT = r"(?:#|//|--|;|%|/\*|<!--)"
_CLOSE = r"(?:\s*(?:\*/|-->))?"


def _marker(kind: str, fid: str = r"[\w.-]+") -> re.Pattern[str]:
    return re.compile(
        rf"^(?P<indent>[ \t]*){_COMMENT}\s*FACTORY:{kind}\s+(?P<id>{fid}){_CLOSE}\s*$"
    )


ANY_MARKER = _marker("(?:BEGIN|END)")
FENCE = re.compile(r"```[^\n]*\n(.*?)^[ \t]*```", re.DOTALL | re.MULTILINE)
THINK = re.compile(r"<think>.*?</think>", re.DOTALL)


class Fail(Exception):
    """A one-line reason for an ERROR result."""


CONFIG_KEYS = (
    "server_url",
    "hf_repo",
    "model",
    "ctx_size",
    "reasoning_budget",
    "max_turns",
    "max_tokens_per_turn",
    "reply_reserve",
    "sampling",
)


def load_config() -> dict:
    try:
        cfg = json.loads((LOCAL / "config.json").read_text(encoding="utf-8"))
        missing = [k for k in CONFIG_KEYS if k not in cfg]
        if missing:
            raise KeyError(", ".join(missing))
    except (OSError, ValueError, KeyError) as exc:
        raise Fail(f"bad factory/local/config.json ({exc!r})") from None
    host = urllib.parse.urlparse(cfg["server_url"]).hostname
    if host not in LOOPBACK:
        # Briefs contain repo code; they must not leave this machine.
        raise Fail(f"server_url must be a loopback address, got {host!r}")
    return cfg


# ---------- briefs and targets ----------


def parse_brief(path: Path) -> tuple[str, str, list[str]]:
    """Return (text, target, marker ids) from a brief's two header lines."""
    text = path.read_text(encoding="utf-8")
    head: dict[str, str] = {}
    for line in text.splitlines()[:2]:
        key, sep, value = line.partition(":")
        if sep:
            head[key.strip().lower()] = value.strip()
    ids = head.get("markers") or head.get("marker") or ""
    fids = [f.strip() for f in ids.split(",") if f.strip()]
    if not head.get("target") or not fids:
        raise Fail("brief must start with 'target: <file>' and 'markers: <id>, <id>, ...'")
    bad = [f for f in fids if not FID.match(f)]
    if bad:
        raise Fail(f"bad marker id {bad[0]!r}")
    if len(set(fids)) != len(fids):
        raise Fail("a marker id is listed twice")
    return text, head["target"], fids


def chunk_limits(cfg: dict) -> tuple[int, int]:
    """(max brief tokens, max functions) for one call.

    The brief must also leave `reply_reserve` of the context free for thinking, tool
    results and every function Qwen writes back.
    """
    room = int(cfg["ctx_size"]) - int(cfg["reply_reserve"])
    tokens = min(MAX_BRIEF_TOKENS, room, int(cfg.get("chunk_tokens", CHUNK_TOKENS)))
    return tokens, int(cfg.get("chunk_functions", CHUNK_FUNCTIONS))


def check_size(text: str, fids: list[str], cfg: dict) -> int:
    """Return the brief's estimated tokens, or raise Fail if it needs splitting."""
    max_tokens, max_fns = chunk_limits(cfg)
    est = len(text) // 4
    if len(fids) > max_fns:
        raise Fail(f"brief lists {len(fids)} functions, over chunk_functions={max_fns}; split it")
    if est > max_tokens:
        raise Fail(f"brief is ~{est} tokens, over the {max_tokens}-token chunk limit; split it")
    return est


def resolve_target(rel: str) -> Path:
    target = (ROOT / rel).resolve()
    if not target.is_relative_to(ROOT):
        raise Fail(f"target {rel} is outside the repo")
    parts = target.relative_to(ROOT).parts
    if parts[0] != "packages" or SKIP_DIRS & set(parts) or target.suffix not in CODE_SUFFIXES:
        raise Fail(f"target {rel} is not a .ts or .tsx file under packages/")
    if {"tests", "test", "__tests__"} & set(parts) or re.search(r"\.(test|spec)\.", target.name):
        raise Fail(f"target {rel} is a test file; only the builder edits tests")
    if not target.is_file():
        raise Fail(f"target {rel} not found")
    return target


def find_region(lines: list[str], fid: str) -> tuple[int, int, str]:
    begin, end = _marker("BEGIN", re.escape(fid)), _marker("END", re.escape(fid))
    b = [i for i, line in enumerate(lines) if begin.match(line)]
    e = [i for i, line in enumerate(lines) if end.match(line)]
    if len(b) != 1 or len(e) != 1 or e[0] < b[0]:
        raise Fail(f"markers for {fid} not found exactly once")
    return b[0], e[0], begin.match(lines[b[0]]).group("indent")


# ---------- the generated code ----------


def validate_function(code: str, stub: str, suffix: str) -> str:
    """Return the function's source, with the stub's own doc comment, or raise Fail."""
    m = FENCE.search(code)
    if m:  # tolerate a fenced block inside the tool argument
        code = m.group(1)
    code = textwrap.dedent(code).strip("\n") + "\n"
    if any(ANY_MARKER.match(line) for line in code.splitlines()):
        raise Fail("leave the FACTORY marker lines out of your code")
    try:
        proc = subprocess.run(
            ["node", str(CHECKER)],
            input=json.dumps({"code": code, "stub": stub, "tsx": suffix == ".tsx"}),
            capture_output=True,
            text=True,
            timeout=60,
        )
        result = json.loads(proc.stdout)
    except (OSError, ValueError, subprocess.TimeoutExpired):
        raise Fail("check-ts.mjs did not run; try: npm ci --prefix factory/bin") from None
    if "error" in result:
        raise Fail(result["error"])
    return result["code"]


def extract_functions(reply: str, stubs: dict[str, str], suffix: str) -> dict[str, str]:
    """Fallback for a final reply with fenced blocks instead of tool calls.

    Returns {marker: function source} for every stub some block defines validly.
    """
    blocks = [m.group(1) for m in FENCE.finditer(THINK.sub("", reply))]
    found: dict[str, str] = {}
    for fid, stub in stubs.items():
        for block in blocks:
            try:
                found[fid] = validate_function(block, stub, suffix)
                break
            except Fail:
                continue
    return found


def write_region(target: Path, fid: str, code: str) -> None:
    text = target.read_text(encoding="utf-8")
    lines = text.splitlines(keepends=True)
    b, e, indent = find_region(lines, fid)
    newline = "\r\n" if lines[b].endswith("\r\n") else "\n"
    body = [(indent + ln if ln.strip() else "") + newline for ln in code.splitlines()]
    tmp = target.with_name(target.name + ".qwen-tmp")
    tmp.write_text("".join(lines[: b + 1] + body + lines[e:]), encoding="utf-8", newline="")
    tmp.replace(target)


# ---------- Qwen's tools ----------


def _readable(rel: str) -> Path:
    """Resolve a repo-relative path Qwen asked for, or raise Fail."""
    rel = (rel or ".").strip()
    if rel.startswith("~") or os.path.isabs(rel):
        raise Fail("use a path relative to the repo root")
    path = (ROOT / rel).resolve()  # follows symlinks, so a link can't escape
    reason = _refusal(path)
    if reason:
        raise Fail(f"{rel} {reason}")
    return path


def _refusal(path: Path) -> str:
    """Why a resolved path may not be read, or '' if it may."""
    if not path.is_relative_to(ROOT):
        return "is outside the repo"
    if path == ROOT:
        return ""
    sub = path.relative_to(ROOT)
    if any(p.startswith(".") for p in sub.parts) or SKIP_DIRS & set(sub.parts):
        return "is not readable"
    if sub.parts[0] not in READ_ROOTS and sub.as_posix() not in READ_FILES:
        return f"is not readable; allowed: {', '.join(READ_ROOTS + READ_FILES)}"
    return ""


def _text(path: Path) -> str:
    if path.stat().st_size > MAX_FILE_BYTES:
        raise Fail(f"{path.relative_to(ROOT)} is too large to read")
    data = path.read_bytes()
    if b"\0" in data[:8192]:
        raise Fail(f"{path.relative_to(ROOT)} is a binary file")
    return data.decode("utf-8", errors="replace")


def tool_read_file(path: str, start_line: int = 1, end_line: int | None = None) -> str:
    p = _readable(path)
    if not p.is_file():
        raise Fail(f"{path} is not a file")
    lines = _text(p).splitlines()
    start = max(1, int(start_line))
    end = min(len(lines), int(end_line) if end_line else start + MAX_READ_LINES - 1)
    end = min(end, start + MAX_READ_LINES - 1)
    body = "\n".join(f"{i:5d}  {lines[i - 1]}" for i in range(start, end + 1))
    more = f"\n[lines {start}-{end} of {len(lines)}]" if end < len(lines) or start > 1 else ""
    return (body + more)[:MAX_TOOL_CHARS] or "[empty file]"


def _walk(base: Path):
    roots = (
        [ROOT / r for r in READ_ROOTS] + [ROOT / f for f in READ_FILES] if base == ROOT else [base]
    )
    for root in roots:
        if root.is_file():
            yield root
            continue
        for dirpath, dirnames, filenames in os.walk(root, followlinks=False):
            dirnames[:] = sorted(
                d for d in dirnames if not d.startswith(".") and d not in SKIP_DIRS
            )
            for name in sorted(filenames):
                if name.startswith("."):
                    continue
                f = Path(dirpath) / name
                if not _refusal(f.resolve()):
                    yield f


def tool_list_dir(path: str = ".") -> str:
    p = _readable(path)
    if not p.is_dir():
        raise Fail(f"{path} is not a directory")
    if p == ROOT:
        names = [r + "/" for r in READ_ROOTS if (ROOT / r).is_dir()] + list(READ_FILES)
    else:
        names = []
        for c in sorted(p.iterdir()):
            if c.name.startswith(".") or c.name in SKIP_DIRS:
                continue
            names.append(c.name + "/" if c.is_dir() else c.name)
    return "\n".join(names)[:MAX_TOOL_CHARS] or "[empty directory]"


def tool_grep(pattern: str, path: str = ".", glob: str = "*.ts*") -> str:
    if not pattern or len(pattern) > 200:
        raise Fail("pattern must be 1-200 characters")
    try:
        rx = re.compile(pattern)
    except re.error as exc:
        raise Fail(f"bad regex: {exc}") from None
    base = _readable(path)
    hits: list[str] = []
    t0 = time.monotonic()
    for f in _walk(base):
        if time.monotonic() - t0 > MAX_GREP_SECONDS:
            hits.append("[stopped: search took too long; narrow the path]")
            break
        if not fnmatch.fnmatch(f.name, glob or "*"):
            continue
        try:
            text = _text(f)
        except (Fail, OSError):
            continue
        for n, line in enumerate(text.splitlines(), 1):
            if rx.search(line):
                hits.append(f"{f.relative_to(ROOT).as_posix()}:{n}: {line.strip()[:200]}")
                if len(hits) >= MAX_GREP_HITS:
                    return "\n".join(hits + ["[more matches not shown]"])
    return "\n".join(hits)[:MAX_TOOL_CHARS] or "[no matches]"


READ_TOOLS = [
    {
        "type": "function",
        "function": {
            "name": "read_file",
            "description": "Read a text file in the repo, with line numbers. At most "
            f"{MAX_READ_LINES} lines per call; use start_line/end_line for more.",
            "parameters": {
                "type": "object",
                "properties": {
                    "path": {"type": "string", "description": "Path relative to the repo root."},
                    "start_line": {"type": "integer", "description": "First line, 1-based."},
                    "end_line": {"type": "integer", "description": "Last line, inclusive."},
                },
                "required": ["path"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "list_dir",
            "description": "List a directory in the repo. Directories end with '/'.",
            "parameters": {
                "type": "object",
                "properties": {
                    "path": {"type": "string", "description": "Path relative to the repo root."}
                },
                "required": [],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "grep",
            "description": "Search the repo's text files for a Python regex, line by line. "
            "Returns path:line: text.",
            "parameters": {
                "type": "object",
                "properties": {
                    "pattern": {"type": "string"},
                    "path": {
                        "type": "string",
                        "description": "File or directory; default the repo.",
                    },
                    "glob": {"type": "string", "description": "File name filter, default *.ts*."},
                },
                "required": ["pattern"],
            },
        },
    },
]


def tools_for(fids: list[str]) -> list[dict]:
    """The read tools plus a write_function limited to this brief's markers."""
    write = {
        "type": "function",
        "function": {
            "name": "write_function",
            "description": "Write one complete function or method (doc comment, "
            "unchanged signature, body) between its FACTORY markers in the target file. Replaces what "
            "is there. Call it once per marker. Returns OK or the reason it was refused.",
            "parameters": {
                "type": "object",
                "properties": {
                    "marker": {
                        "type": "string",
                        "enum": fids,
                        "description": "The marker id of the function you are writing.",
                    },
                    "code": {"type": "string", "description": "The whole function's source."},
                },
                "required": ["marker", "code"],
            },
        },
    }
    return READ_TOOLS + [write]


class Session:
    """Runs Qwen's tool calls for one brief and remembers which markers it wrote."""

    def __init__(self, target: Path, stubs: dict[str, str]):
        self.target, self.stubs = target, stubs
        self.written: set[str] = set()

    @property
    def missing(self) -> list[str]:
        return [f for f in self.stubs if f not in self.written]

    def write_function(self, code: str, marker: str | None = None) -> str:
        if marker is None and len(self.stubs) == 1:
            marker = next(iter(self.stubs))
        if marker not in self.stubs:
            raise Fail(f"marker must be one of: {', '.join(self.stubs)}")
        fn = validate_function(code, self.stubs[marker], self.target.suffix)
        write_region(self.target, marker, fn)
        self.written.add(marker)
        left = self.missing
        rest = f"; still to write: {', '.join(left)}" if left else "; all functions written"
        return f"OK: wrote {len(fn.splitlines())} lines between the {marker} markers{rest}"

    def run(self, name: str, raw_args: str) -> str:
        try:
            args = json.loads(raw_args or "{}")
            if not isinstance(args, dict):
                raise ValueError("arguments must be a JSON object")
        except ValueError as exc:
            return f"ERROR: bad arguments ({exc})"
        handlers = {
            "read_file": tool_read_file,
            "list_dir": tool_list_dir,
            "grep": tool_grep,
            "write_function": self.write_function,
        }
        if name not in handlers:
            return f"ERROR: unknown tool {name}"
        try:
            return handlers[name](**args)
        except TypeError as exc:
            return f"ERROR: bad arguments ({exc})"
        except (Fail, OSError, ValueError) as exc:
            return f"ERROR: {exc}"


# ---------- llama.cpp server ----------


def _request(cfg: dict, path: str, payload: dict | None = None) -> dict:
    url = cfg["server_url"].rstrip("/") + path
    data = json.dumps(payload).encode() if payload is not None else None
    req = urllib.request.Request(url, data=data, headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT_S) as resp:
            return json.load(resp)
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode(errors="replace")[:200].strip().replace("\n", " ")
        raise Fail(f"llama server HTTP {exc.code}: {detail}") from None
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        reason = getattr(exc, "reason", exc)
        raise Fail(f"can't reach llama server at {cfg['server_url']} ({reason})") from None


def chat_loop(cfg: dict, system: str, brief: str, session: Session, log: list[str]) -> dict:
    """Run the tool loop until Qwen stops calling tools. Returns usage counts."""
    messages: list[dict] = [
        {"role": "system", "content": system},
        {"role": "user", "content": brief},
    ]
    stats = {"turns": 0, "tool_calls": 0, "tokens_in": 0, "tokens_out": 0}
    final = ""
    tools = tools_for(list(session.stubs))
    # Each function needs at least one write turn, so the budget grows with the chunk.
    max_turns = int(cfg["max_turns"]) + len(session.stubs) - 1
    for _ in range(max_turns):
        data = _request(
            cfg,
            "/v1/chat/completions",
            {
                "model": cfg["model"],
                "messages": messages,
                "tools": tools,
                "tool_choice": "auto",
                "stream": False,
                "max_tokens": int(cfg["max_tokens_per_turn"]),
                "chat_template_kwargs": {"enable_thinking": cfg["reasoning_budget"] != 0},
                **cfg["sampling"],
            },
        )
        stats["turns"] += 1
        usage = data.get("usage") or {}
        stats["tokens_in"] = max(stats["tokens_in"], int(usage.get("prompt_tokens", 0)))
        stats["tokens_out"] += int(usage.get("completion_tokens", 0))
        choice = (data.get("choices") or [{}])[0]
        msg = choice.get("message") or {}
        content, calls = msg.get("content") or "", msg.get("tool_calls") or []
        log.append(f"## Turn {stats['turns']} ({choice.get('finish_reason')})\n")
        if msg.get("reasoning_content"):
            log.append(f"### Thinking\n\n{msg['reasoning_content']}\n")
        if content:
            log.append(f"### Reply\n\n{content}\n")
        turn = {"role": "assistant", "content": content}
        if msg.get("reasoning_content"):
            turn["reasoning_content"] = msg["reasoning_content"]
        if calls:
            turn["tool_calls"] = calls
        messages.append(turn)
        if not calls:
            final = content
            break
        for call in calls:
            fn = call.get("function") or {}
            result = session.run(fn.get("name", ""), fn.get("arguments", ""))
            stats["tool_calls"] += 1
            log.append(
                f"### Tool {fn.get('name')}\n\n```\n{fn.get('arguments', '')[:4000]}\n```\n"
                f"\n→\n\n```\n{result[:4000]}\n```\n"
            )
            messages.append({"role": "tool", "tool_call_id": call.get("id", ""), "content": result})
        if not session.missing:
            # Every marker is written. Stop here: more turns only re-read files and can
            # overflow the context (seen in job 006).
            log.append("## Stopped: every marker written\n")
            break
    else:
        log.append(f"## Stopped after {max_turns} turns\n")
    stats["final"] = final
    return stats


def log_usage(entry: dict) -> None:
    with (LOCAL / "usage.jsonl").open("a", encoding="utf-8") as f:
        f.write(json.dumps(entry) + "\n")


# ---------- commands ----------


def prepare(brief: Path) -> tuple[dict, str, str, Path, dict[str, str], int]:
    """Load config and brief, size it, and read every listed stub.

    Returns (config, brief text, target as written, target path, {marker: stub},
    estimated brief tokens).
    """
    bid = brief.name.removesuffix(".md")
    try:
        cfg = load_config()
        text, rel, fids = parse_brief(brief)
        est = check_size(text, fids, cfg)
        target = resolve_target(rel)
        lines = target.read_text(encoding="utf-8").splitlines(keepends=True)
        stubs: dict[str, str] = {}
        for fid in fids:
            b, e, _ = find_region(lines, fid)
            stubs[fid] = textwrap.dedent("".join(lines[b + 1 : e]))
    except (OSError, UnicodeDecodeError) as exc:
        raise Fail(f"{bid} can't read {getattr(exc, 'filename', None) or exc}") from None
    except Fail as exc:
        raise Fail(f"{bid} {exc}") from None
    return cfg, text, rel, target, stubs, est


def cmd_check(brief_arg: str) -> str:
    brief = Path(brief_arg).resolve()
    cfg, _, rel, _, stubs, est = prepare(brief)
    max_tokens, max_fns = chunk_limits(cfg)
    return (
        f"OK check {brief.name.removesuffix('.md')} {rel} functions={len(stubs)}/{max_fns} "
        f"tokens~{est}/{max_tokens}"
    )


def cmd_generate(mode: str, brief_arg: str) -> str:
    brief = Path(brief_arg).resolve()
    bid = brief.name.removesuffix(".md")
    cfg, text, rel, target, stubs, _ = prepare(brief)
    try:
        system = (LOCAL / ("implementer.md" if mode == "implement" else "patcher.md")).read_text(
            encoding="utf-8"
        )
    except OSError as exc:
        raise Fail(f"{bid} can't read {exc.filename or exc}") from None

    session = Session(target, stubs)
    log: list[str] = [f"# {mode} {bid}\n\ntarget: {rel}\nmarkers: {', '.join(stubs)}\n"]
    out = brief.with_name(bid + ".out.md")
    job_dir = brief.parent.parent if brief.parent.name == "tasks" else brief.parent
    shown = out.relative_to(job_dir) if out.is_relative_to(job_dir) else out
    entry = {
        "ts": time.strftime("%Y-%m-%dT%H:%M:%S"),
        "job": job_dir.name if brief.parent.name == "tasks" else "",
        "function": bid,
        "functions": list(stubs),
        "mode": mode,
    }
    t0 = time.monotonic()
    stats = {"turns": 0, "tool_calls": 0, "tokens_in": 0, "tokens_out": 0}
    try:
        try:
            stats = chat_loop(cfg, system, text, session, log)
        except Fail as exc:
            # A server error mid-call (e.g. a turn cut off at max_tokens_per_turn inside a
            # write_function call) keeps the functions already written; say which are left.
            if session.written:
                raise Fail(
                    f"{exc}; wrote {len(session.written)}/{len(stubs)}; "
                    f"missing: {', '.join(session.missing)}"
                ) from None
            raise
        if session.missing:
            # Qwen answered with code blocks instead of calling write_function.
            left = {f: session.stubs[f] for f in session.missing}
            for fid, fn in extract_functions(stats["final"], left, target.suffix).items():
                session.write_function(fn, fid)
        if session.missing:
            n, total = len(session.written), len(stubs)
            how = "no write_function call and no code block" if not n else f"wrote {n}/{total}"
            raise Fail(f"{how}; missing: {', '.join(session.missing)}")
    except Fail as exc:
        secs = round(time.monotonic() - t0, 1)
        log.append(f"## ERROR\n\n{exc}\n")
        out.write_text("\n".join(log), encoding="utf-8")
        log_usage({**entry, **_counts(stats), "seconds": secs, "result": f"ERROR {exc}"})
        raise Fail(f"{bid} {exc} (see {shown})") from None
    secs = round(time.monotonic() - t0, 1)
    out.write_text("\n".join(log), encoding="utf-8")
    log_usage({**entry, **_counts(stats), "seconds": secs, "result": "OK"})
    return (
        f"OK {bid} {len(stubs)}/{len(stubs)} functions in={stats['tokens_in']} "
        f"out={stats['tokens_out']} turns={stats['turns']} {secs:.1f}s"
    )


def _counts(stats: dict) -> dict:
    return {k: stats.get(k, 0) for k in ("tokens_in", "tokens_out", "turns", "tool_calls")}


def cmd_strip(paths: list[str]) -> str:
    removed = files = 0
    for arg in paths:
        path = (ROOT / arg).resolve()
        if not path.is_relative_to(ROOT) or not path.is_file() or path.suffix == ".md":
            continue  # deleted in the diff, outside the repo, or docs that quote markers
        try:
            text = path.read_text(encoding="utf-8")
        except UnicodeDecodeError:
            continue
        lines = text.splitlines(keepends=True)
        kept = [ln for ln in lines if not ANY_MARKER.match(ln)]
        if len(kept) != len(lines):
            path.write_text("".join(kept), encoding="utf-8", newline="")
            removed += len(lines) - len(kept)
            files += 1
    return f"OK strip {removed} marker lines in {files} files"


def cmd_ping() -> str:
    cfg = load_config()
    health = _request(cfg, "/health")
    if health.get("status") != "ok":
        raise Fail(f"server not ready ({health})")
    ids = {m.get("id", "") for m in _request(cfg, "/v1/models").get("data", [])}
    if cfg["model"] not in ids:
        have = ", ".join(sorted(ids)) or "none"
        raise Fail(f"model {cfg['model']} not served (have: {have}); start it with qwen.py serve")
    return f"OK ping {cfg['model']} at {cfg['server_url']}"


def serve_args(cfg: dict) -> list[str]:
    url = urllib.parse.urlparse(cfg["server_url"])
    s = cfg["sampling"]
    args = [
        "llama",
        "serve",
        "-hf",
        cfg["hf_repo"],
        "--no-mmproj",  # text only; saves ~1 GB
        "--alias",
        cfg["model"],
        "--host",
        url.hostname or "127.0.0.1",
        "--port",
        str(url.port or 80),
        "-c",
        str(cfg["ctx_size"]),
        "-np",
        "1",  # one slot gets the whole context
        "--fit",
        "on",  # split MoE experts GPU/CPU to fit
        "--jinja",  # model's template: tool calls
        "--reasoning",
        "on" if cfg["reasoning_budget"] != 0 else "off",
        "--reasoning-budget",
        str(cfg["reasoning_budget"]),
        "--temp",
        str(s["temperature"]),
        "--top-p",
        str(s["top_p"]),
        "--top-k",
        str(s["top_k"]),
        "--min-p",
        str(s["min_p"]),
        "--presence-penalty",
        str(s["presence_penalty"]),
    ]
    return args + [str(a) for a in cfg.get("extra_serve_args", [])]


def set_root(arg: str) -> None:
    """Point every read and write at one job's worktree, never the main checkout."""
    global ROOT
    path = Path(arg).resolve()
    if path.parent != REPO / ".worktrees" or not (path / ".git").exists():
        raise Fail(f"--root must be a job worktree in {REPO / '.worktrees'}")
    ROOT = path


def main(argv: list[str]) -> int:
    usage = "usage: qwen.py --root <worktree> implement|patch|check <brief.md> | strip <path>...; or ping | serve"
    try:
        if argv[:1] == ["--root"] and len(argv) > 2:
            set_root(argv[1])
            argv = argv[2:]
        elif argv[:1] not in (["ping"], ["serve"]):
            print(usage)
            return 1
        if len(argv) == 2 and argv[0] in {"implement", "patch"}:
            line = cmd_generate(argv[0], argv[1])
        elif len(argv) == 2 and argv[0] == "check":
            line = cmd_check(argv[1])
        elif len(argv) >= 2 and argv[0] == "strip":
            line = cmd_strip(argv[1:])
        elif argv == ["ping"]:
            try:
                line = cmd_ping()
            except Fail as exc:
                raise Fail(f"ping {exc}") from None
        elif argv == ["serve"]:
            args = serve_args(load_config())
            print(" ".join(args), flush=True)
            os.execvp(args[0], args)
        else:
            print(usage)
            return 1
    except Fail as exc:
        print(f"ERROR {exc}")
        return 1
    print(line)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
