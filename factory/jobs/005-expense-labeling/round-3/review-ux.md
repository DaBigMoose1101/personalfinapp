VERDICT: CHANGES

**Required changes**

1. `packages/server/src/lookup.ts:16` and `lookupMerchant` (the `catch` at the end of the file): a lookup that the user has set up can fail every time without the user ever finding out why, or even that it did. The error is dropped, nothing is printed, and the message the agent gets ("The lookup didn't work. If you aren't sure what this merchant is, ask the user.") does not ask it to tell the user. A likely setup mistake does exactly this: SearXNG refuses `format=json` (HTTP 403) until it is turned on, and a wrong port or path is just as quiet. The user only sees the agent asking about merchants, as if lookup were off.
   Fix, both parts small:
   - Change `UNAVAILABLE` so the agent passes it on, for example: "The lookup didn't work. Tell the user, and that the app's terminal shows why. If you aren't sure what this merchant is, ask them."
   - Have the server write one fixed line to stderr on a failed search, with the cause and the next step, and no merchant name, URL or reply text. For example: "Merchant lookup failed (HTTP 403). Check FINAPP_LOOKUP_URL and that the service allows format=json." Causes need only be the HTTP status, "timed out", "could not connect" or "unexpected reply". Update the "not shown or logged" contract comment to match, and add a line to the README lookup section saying where to look.

The rest of the flow reads well: with lookup off the agent still asks, a bad `FINAPP_LOOKUP_URL` stops startup with a message naming the setting and the rule, and the README says what is sent. The dashboard did not change in the rework. I read the diff only; I did not run the tests, the app, a real agent or a search service.

**Suggestions** (non-blocking)

- `packages/server/src/main.ts`: print "Merchant lookup: on" or "off" at startup, so a user who set the variable in another shell can tell.
- `packages/mcp/src/server.ts` (`INSTRUCTIONS`): when the first reply is "off", tell the agent to stop calling `lookup_merchant` for the rest of the merchants. Because the tool is not marked read-only, each call may raise a permission prompt for a lookup that cannot run.
- `packages/mcp/src/server.ts` (`INSTRUCTIONS`): have the agent say what it labeled and why ("Brightfield Outfitters, a clothing shop, so shopping"). The dashboard does not mark agent labels, so this is how the user can catch a wrong match.
- README: say that answers given in chat are saved as the agent's labels, and that approving the offered rule makes them the user's.
- Carried over from rounds 1 and 2: focus is lost after Approve, Reject or Remove; Remove has no confirm step; arrow keys on a closed category select save each value passed; the sticky save line has not been checked in a real browser.
