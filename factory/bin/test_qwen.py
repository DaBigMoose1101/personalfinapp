"""Tests for qwen.py, using a fake model server. Run: python3 factory/bin/test_qwen.py"""

import importlib.util
import json
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

spec = importlib.util.spec_from_file_location("qwen", Path(__file__).with_name("qwen.py"))
qwen = importlib.util.module_from_spec(spec)
spec.loader.exec_module(qwen)

FN = "/** Adds two amounts. */\nexport function add(a: number, b: number): number {\n  %s\n}\n"
METHOD = "/** Doubles. */\nprivate async twice<T extends { n: number }>(x: T): Promise<number> {\n  %s\n}\n"
TODO = 'throw new Error("not implemented");'
SOURCE = (
    f"const KEEP = 1;\n// FACTORY:BEGIN add\n{FN % TODO}// FACTORY:END add\n"
    "export class Box {\n  // FACTORY:BEGIN twice\n"
    + "".join(f"  {line}\n" for line in (METHOD % TODO).splitlines())
    + "  // FACTORY:END twice\n}\n"
)


class Check(unittest.TestCase):
    def ok(self, code, stub, suffix=".ts"):
        return qwen.validate_function(code, stub, suffix)

    def bad(self, code, stub, reason, suffix=".ts"):
        with self.assertRaisesRegex(qwen.Fail, reason):
            self.ok(code, stub, suffix)

    def test_accepts_function_and_drops_extras(self):
        code = 'import fs from "node:fs";\n' + FN % "return a + b;" + "function evil(): void {}\n"
        self.assertEqual(self.ok(code, FN % TODO), FN % "return a + b;")

    def test_formatting_may_differ_and_docs_come_from_stub(self):
        code = "export function add(\n  a: number, b: number): number { return a + b; }"
        self.assertTrue(self.ok(code, FN % TODO).startswith("/** Adds two amounts. */\nexport function add("))

    def test_method_and_constructor(self):
        self.assertIn("x.n * 2", self.ok(METHOD % "return x.n * 2;", METHOD % TODO))
        self.assertIn("this.a", self.ok("constructor(a: number) { this.a = a; }", "constructor(a: number) { }"))

    def test_component(self):
        stub = "export function Row({ name }: { name: string }) { throw new Error(); }"
        code = "export function Row({ name }: { name: string }) { return <li>{name}</li>; }"
        self.assertIn("<li>", self.ok(code, stub, ".tsx"))

    def test_rejects(self):
        self.bad((FN % "return 1;").replace("b: number", "b: any"), FN % TODO, "signature of add")
        self.bad((FN % "return 1;").replace("export ", ""), FN % TODO, "signature of add")
        self.bad("function other() {}", FN % TODO, "does not define add")
        self.bad(FN % "return (;", FN % TODO, "syntax error")
        self.bad(FN % "return 1;\n// FACTORY:END add", FN % TODO, "marker lines")


class Bridge(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        repo = Path(tmp.name).resolve()
        self.root = repo / ".worktrees" / "001-x"
        self.file = self.root / "packages/shared/src/money.ts"
        self.file.parent.mkdir(parents=True)
        self.file.write_text(SOURCE)
        (self.root / ".git").write_text("gitdir: x")
        (self.root / ".env").write_text("SECRET=1")
        (repo / "outside.ts").write_text("SECRET")
        (self.root / "packages/link.ts").symlink_to(repo / "outside.ts")
        (self.root / "packages/shared/node_modules").mkdir()
        (self.root / "packages/shared/node_modules/a.ts").write_text("SECRET")
        local = repo / "factory/local"
        local.mkdir(parents=True)
        for name in ("implementer.md", "patcher.md"):
            (local / name).write_text("system")
        self.brief = repo / "factory/jobs/001-x/tasks/money.md"
        self.brief.parent.mkdir(parents=True)
        self.brief.write_text("target: packages/shared/src/money.ts\nmarkers: add, twice\n")

        self.replies, self.seen = [], []
        test = self

        class Handler(BaseHTTPRequestHandler):
            def do_POST(self):
                size = int(self.headers["Content-Length"])
                test.seen.append(json.loads(self.rfile.read(size)))
                body = json.dumps({"choices": [{"message": test.replies.pop(0)}]}).encode()
                self.send_response(200)
                self.end_headers()
                self.wfile.write(body)

            def log_message(self, *args):
                pass

        server = HTTPServer(("127.0.0.1", 0), Handler)
        threading.Thread(target=server.serve_forever, kwargs={"poll_interval": 0.02}, daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        self.cfg = json.loads((qwen.REPO / "factory/local/config.json").read_text())
        self.cfg["server_url"] = f"http://127.0.0.1:{server.server_port}"
        self.save_cfg = lambda: (local / "config.json").write_text(json.dumps(self.cfg))
        self.save_cfg()

        for name, value in {"REPO": repo, "ROOT": self.root, "LOCAL": local}.items():
            old = getattr(qwen, name)
            setattr(qwen, name, value)
            self.addCleanup(setattr, qwen, name, old)

    def call(self, *calls):
        self.replies.append({"tool_calls": [
            {"id": str(i), "function": {"name": n, "arguments": json.dumps(a)}} for i, (n, a) in enumerate(calls)]})

    def test_writes_between_markers_only(self):
        self.call(("write_function", {"marker": "add", "code": FN % "return a + b;"}),
                  ("write_function", {"marker": "twice", "code": METHOD % "return x.n * 2;"}))
        self.assertRegex(qwen.cmd_generate("implement", str(self.brief)), "^OK money 2/2")
        want = SOURCE.replace(TODO, "return a + b;", 1).replace(TODO, "return x.n * 2;", 1)
        self.assertEqual(self.file.read_text(), want)
        qwen.cmd_strip(["packages/shared/src/money.ts"])
        self.assertNotIn("FACTORY", self.file.read_text())

    def test_refusal_is_returned_to_the_model_and_can_be_fixed(self):
        self.brief.write_text("target: packages/shared/src/money.ts\nmarkers: add\n")
        self.call(("write_function", {"marker": "add", "code": "function nope() {}"}))
        self.call(("write_function", {"marker": "add", "code": FN % "return a + b;"}))
        qwen.cmd_generate("implement", str(self.brief))
        self.assertIn("does not define add", self.seen[1]["messages"][-1]["content"])

    def test_reports_missing_functions(self):
        self.call(("write_function", {"marker": "add", "code": FN % "return a + b;"}))
        self.replies.append({"content": "done"})
        with self.assertRaisesRegex(qwen.Fail, "wrote 1/2; missing: twice"):
            qwen.cmd_generate("implement", str(self.brief))

    def test_reads_stay_inside_allowed_paths(self):
        for path in (".env", ".git", "../../outside.ts", "/etc/passwd", "~/.ssh", "factory",
                     "packages/link.ts", "packages/shared/node_modules/a.ts"):
            with self.subTest(path), self.assertRaises(qwen.Fail):
                qwen.tool_read_file(path)
        self.assertEqual(qwen.tool_grep("SECRET", glob="*"), "[no matches]")
        self.assertIn("KEEP", qwen.tool_read_file("packages/shared/src/money.ts"))

    def test_targets(self):
        for name in ("packages/a.test.ts", "packages/a/tests/b.ts", "packages/a.json", "docs/a.ts", "../../outside.ts"):
            path = self.root / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.touch()
            with self.subTest(name), self.assertRaises(qwen.Fail):
                qwen.resolve_target(name)

    def test_root_must_be_a_worktree(self):
        qwen.set_root(str(self.root))
        for path in (qwen.REPO, qwen.REPO / ".worktrees", qwen.REPO / ".worktrees/none", "/tmp"):
            with self.subTest(path), self.assertRaises(qwen.Fail):
                qwen.set_root(str(path))

    def test_server_must_be_local(self):
        self.cfg["server_url"] = "https://example.com"
        self.save_cfg()
        with self.assertRaisesRegex(qwen.Fail, "loopback"):
            qwen.load_config()

    def test_big_brief_is_refused(self):
        self.brief.write_text(self.brief.read_text() + "x" * 50_000)
        with self.assertRaisesRegex(qwen.Fail, "split it"):
            qwen.cmd_check(str(self.brief))


if __name__ == "__main__":
    unittest.main()
