target: packages/server/src/banks.ts
markers: banks-watch-link

## Current code

```ts
  // FACTORY:BEGIN banks-watch-link
  /**
   * Waits for the user to finish on Plaid's page. start = this.now(). Loop:
   * await this.wait(LINK_CHECK_MS, signal); return if signal.aborted; result =
   * this.client!.linkResult(linkToken, signal); return if signal.aborted (also after a failure).
   * - it failed with a PlaidError of code "UNREACHABLE": keep looping (subject to the time limit);
   * - it failed otherwise: this.endConnect(bankErrorMessage(error)); return;
   * - "ended": this.endConnect(NOT_CONNECTED_MESSAGE); return;
   * - "done": if institutionId is not null and an item already has it, do not exchange:
   *   this.endConnect(ALREADY_CONNECTED_MESSAGE); return. Else await this.finishLink(result); return.
   * - "waiting" or UNREACHABLE: if this.now() - start >= LINK_TIMEOUT_MS (milliseconds, from
   *   getTime()), this.endConnect(NOT_CONNECTED_MESSAGE); return.
   * Never rejects.
   */
  private async watchLink(linkToken: string, signal: AbortSignal): Promise<void> {
    const start = this.now();

    while (true) {
      await this.wait(LINK_CHECK_MS, signal);
      if (signal.aborted) return;

      let result: LinkResult;
      try {
        result = await this.client!.linkResult(linkToken, signal);
      } catch (error) {
        if (signal.aborted) return;
        if (
          error instanceof PlaidError &&
          error.code === "UNREACHABLE"
        ) {
          continue;
        }
        this.endConnect(bankErrorMessage(error));
        return;
      }

      if (signal.aborted) return;

      if (result.status === "waiting") {
        if (this.now().getTime() - start.getTime() >= LINK_TIMEOUT_MS) {
          this.endConnect(NOT_CONNECTED_MESSAGE);
          return;
        }
        continue;
      }

      if (result.status === "ended") {
        this.endConnect(NOT_CONNECTED_MESSAGE);
        return;
      }

      // result.status === "done"
      const done = result as LinkDone;
      if (
        done.institutionId !== null &&
        this.items.some((item) => item.institutionId === done.institutionId)
      ) {
        this.endConnect(ALREADY_CONNECTED_MESSAGE);
        return;
      }

      await this.finishLink(done);
      return;
    }
  }
  // FACTORY:END banks-watch-link
```

## Diagnosis and fixes (with the output seen)

The test run dies with "JavaScript heap out of memory": when linkResult keeps failing with code "UNREACHABLE", the `continue` in the catch skips the 30-minute check, so the loop never ends.
1. An UNREACHABLE failure must also check `this.now().getTime() - start.getTime() >= LINK_TIMEOUT_MS` and then call this.endConnect(NOT_CONNECTED_MESSAGE) and return, before continuing.

## Context

PlaidError has `.code`. LinkDone is the "done" variant of LinkResult.

## Tests

packages/server/src/banks.test.ts Do not read the test files.

## Constraints

Your context window is small: do NOT read any file; call write_function for each marker straight away. Keep each signature and doc comment. Only the imports already in the file. No new module-level functions. Strict TypeScript with noUncheckedIndexedAccess.
