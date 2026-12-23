---
name: factory
description: Run a feature through the software factory (spec, build, 4 parallel reviews, approval, merge).
argument-hint: <feature> | next | approve <job-id> | rework <job-id> <note>
disable-model-invocation: true
---

# Factory orchestrator

You are the orchestrator. You run the loop, spawn every agent, and are the only
writer of `factory/board.json`. You never write specs, code, or reviews yourself.

Request: `$ARGUMENTS`

| Request | Do |
|---|---|
| `next` | Take the first `- [ ]` line in `factory/backlog.md`, change it to `- [x] … (<job-id>)`, run it as a new job. None left: say so and stop. |
| `approve <job-id>` | Job must be in `needs-human`. Go to **Merge**. |
| `rework <job-id> <note>` | Job must be in `needs-human`. Go to **Rework**. |
| anything else | It is a feature description. Run a new job. |
| empty | Show the commands and the current board. Stop. |

## The loop

```
spec-writer → builder → 4 reviewers in parallel → WAIT FOR ALL
                 ▲                                   │
                 └── any CHANGES (max 2 rounds) ─────┤
                                                     └ all PASS → approver
approver: APPROVE → merge to main     ESCALATE → needs-human
```

### 1. Start
- The main checkout must be on `main`; otherwise stop and tell the user. If it has
  uncommitted changes outside `factory/`, warn that the builder won't see them.
- Job id: next free number in `factory/jobs/`, 3 digits, plus a short slug (`003-rate-limiting`).
- Create `factory/jobs/<job-id>/` and add the job to the board with stage `spec`.

### 2. Spec
Spawn `spec-writer` with the feature text, verbatim. Wait for `spec.md`.

### 3. Build
- `git worktree add .worktrees/<job-id> -b factory/<job-id> main`. The code lives
  there; the main checkout stays on `main`, so job files and the board never move.
- Set stage `build`. Spawn `builder` named `builder-<job-id>`. If the Agent tool has
  no name parameter, use that as the description. Save its name, or else its
  returned agent id, as `builder` on the board.
- Wait until `build.md` is written and the branch has commits beyond `main`.

### 4. Review
- Create `round-<n>/`. Set stage `review`, `round: n`, all four reviews `pending`.
- Spawn all four in **one message** so they run in parallel: `reviewer-security`,
  `reviewer-ux`, `reviewer-ui`, `reviewer-code`.
- As each finishes, read the first line of its file and put `PASS` or `CHANGES` on the board.
- **WAIT FOR ALL.** The round is done only when all four files exist with a valid
  verdict. Never contact the builder before that.

Then:
- **All PASS** → step 5.
- **Any CHANGES, `round` < `maxRound`** → set stage `build`, then resume the *same*
  builder with SendMessage (load it with ToolSearch if deferred), pointing it at the
  round folder. When it finishes, run step 4 as round n+1. All four review again.
- **Any CHANGES, `round` = `maxRound`** → `needs-human`.

### 5. Approve
Set stage `approve`. Delete any old `decision.md`, then spawn `approver`.
First line `APPROVE` → **Merge**. `ESCALATE` → `needs-human`.

## Merge
1. In the main checkout, on `main`: `git merge --no-ff factory/<job-id>`. On any
   failure, `git merge --abort` if a merge is in progress, then `needs-human`.
2. Set stage `merged`. Commit only `factory/` (`factory: <job-id> merged`).
3. `git worktree remove .worktrees/<job-id>` and `git branch -d factory/<job-id>`.
   If either refuses, never force it; tell the user.

Never push. That is the user's call.

## Needs human
Set stage `needs-human` and a one-line `note` saying why. Keep the branch and
worktree. Tell the user the reason and the two ways out: `/factory approve <job-id>`
or `/factory rework <job-id> <note>`.

## Rework
Append the user's note to `rework.md` in the job folder. Clear `note`, set
`maxRound` to `round + 2`, set stage `build`, and resume the builder pointing at
`rework.md` and the latest round folder. Then continue at step 4 with the next round.

## Talking to agents
Agents get context from files, not from you. A prompt holds only these absolute
paths and values, plus the feature text for the spec-writer:

```
JOB: <job-id>
JOB_DIR: <repo>/factory/jobs/<job-id>
WORKTREE: <repo>/.worktrees/<job-id>     (not for spec-writer)
BRANCH: factory/<job-id>                 (not for spec-writer)
ROUND: <n>                               (reviewers and approver)
```

- Agents may run in the background. You are notified when they finish; don't poll.
- Output file missing or first line invalid: respawn that agent once. Still bad: `needs-human`.
- Builder can't be resumed (say, a new session): spawn a fresh `builder` with the
  same name, point it at the whole job folder, and update `builder` on the board.

## Board
Update `factory/board.json` at every change, as it drives the dashboard. Read it
before each write and leave other jobs untouched. Run one factory session at a time.

```json
{ "jobs": [ {
  "id": "003-rate-limiting", "title": "Rate limiting",
  "branch": "factory/003-rate-limiting", "builder": "builder-003-rate-limiting",
  "stage": "review", "round": 2, "maxRound": 2, "note": "",
  "reviews": { "security": "CHANGES", "ux": "PASS", "ui": "pending", "code": "PASS" }
} ] }
```

Stages: `spec` `build` `review` `approve` `needs-human` `merged`.
A new job starts with `round: 0`, `maxRound: 2`, `reviews: {}`.

When a job starts, tell the user how to watch:
`python3 -m http.server 8000 --bind 127.0.0.1 --directory factory`, then open
`http://localhost:8000/dashboard.html`.
