// Checks one TypeScript function or method written by Qwen against its stub.
// stdin: { code, stub, tsx }   stdout: { code } or { error }
// It only parses. It never runs the code.
import { readFileSync } from "node:fs";
import ts from "typescript";

function parse(text, tsx) {
  const file = ts.createSourceFile("x.ts" + (tsx ? "x" : ""), text, ts.ScriptTarget.Latest, true);
  return { file, text, problem: file.parseDiagnostics[0] };
}

// A method only parses inside a class, so try both forms.
function load(source, tsx) {
  const plain = parse(source, tsx);
  if (!plain.problem) {
    const nodes = plain.file.statements.filter(ts.isFunctionDeclaration);
    if (nodes.length) return { ...plain, nodes };
  }
  const wrapped = parse(`class X {\n${source}\n}`, tsx);
  if (!wrapped.problem && wrapped.file.statements.length === 1) {
    const nodes = wrapped.file.statements[0].members.filter(
      (m) => ts.isMethodDeclaration(m) || ts.isConstructorDeclaration(m) || ts.isAccessor(m));
    if (nodes.length) return { ...wrapped, nodes };
  }
  return { ...plain, nodes: [] };
}

const nameOf = (node, file) => node.name?.getText(file) ?? "constructor";

// Everything before the body, as tokens, so spacing and comments don't matter.
function signature(node, { file, text }) {
  const scanner = ts.createScanner(ts.ScriptTarget.Latest, true, ts.LanguageVariant.Standard,
    text.slice(node.getStart(file), node.body.getStart(file)));
  const tokens = [];
  while (scanner.scan() !== ts.SyntaxKind.EndOfFileToken) tokens.push(scanner.getTokenText());
  return tokens.join(" ");
}

function check({ code, stub, tsx }) {
  const want = load(stub, tsx);
  if (want.nodes.length !== 1 || !want.nodes[0].body)
    return { error: "the stub must be exactly one function declaration or class method with a body" };
  const target = want.nodes[0];
  const name = nameOf(target, want.file);

  const got = load(code, tsx);
  if (!got.nodes.length && got.problem) {
    const { line } = got.file.getLineAndCharacterOfPosition(got.problem.start);
    return { error: `syntax error in your code at line ${line + 1}: ${ts.flattenDiagnosticMessageText(got.problem.messageText, " ")}` };
  }
  const node = got.nodes.find((n) => n.body && nameOf(n, got.file) === name);
  if (!node) return { error: `code does not define ${name}` };
  if (signature(node, got) !== signature(target, want))
    return { error: `signature of ${name} changed; keep it exactly as in the stub` };

  // Keep the stub's doc comment and only this function: stray imports or helpers are dropped.
  const docs = want.text.slice(target.getFullStart(), target.getStart(want.file)).trimStart();
  return { code: `${docs}${node.getText(got.file)}\n` };
}

console.log(JSON.stringify(check(JSON.parse(readFileSync(0, "utf8")))));
