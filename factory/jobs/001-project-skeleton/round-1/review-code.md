VERDICT: PASS

Reviewed `main...factory/001-project-skeleton` at 03a80b1. I read all 10 function bodies and their tests.

Checked in a fresh clone (Node 22.23.5):
- `npm ci && npm test` exits 0: type check clean, 7 files and 173 tests passed.
- `npm ls --workspaces --depth=0` lists all four packages.
- `npm start` (on a non-default port) built the dashboard; `/` and the referenced `.js` and `.css` returned 200, `ss` showed only 127.0.0.1, SIGTERM to the server exited 0, and `git status` was clean.
- Raw HEAD requests to `/` and `/nope` sent no body bytes.

No money handling in this diff.

## Required changes

None.

## Suggestions

1. `packages/server/src/server.ts`, `startServer`, the `index.html` check: the `try` throws the "not built" error only for the `catch` to compare the message and throw the same text again. This is shorter and behaves the same: `const isFile = await stat(indexPath).then((s) => s.isFile(), () => false); if (!isFile) throw new Error(...)`. Either way, a permission error on the file is also reported as "not built"; passing through non-`ENOENT` errors would be more accurate.
2. `packages/server/src/server.ts`, `startServer`, the listen callback: after a TCP `listen`, `server.address()` is always an object, so the `string` and `null` branches are dead.
3. `packages/server/src/static.ts`, `resolveStaticPath`: `path.resolve` drops a trailing slash, so `/index.html/` and `/assets/app.js/` serve the file. Nothing outside the root is reachable and the spec does not require a 404, but returning null for a non-root path ending in `/` would be stricter.
4. `packages/server/src/server.test.ts`, "answers HEAD with the GET headers and no body": the `node:http` client never delivers a body for HEAD, so `reply.body === ""` cannot fail. A raw socket, as in the no-Host test, would actually check AC7.
