# patch EmailSection.round-1

target: packages/web/src/EmailSection.tsx
markers: inbox-row, email-section

## Turn 1 (tool_calls)

### Thinking

Let me analyze the patch brief and understand what needs to be fixed:

1. **inbox-row marker**: 
   - Fix 1: Wrap "Remove inbox" and "Keep it" buttons in `<div className="bank-actions">`
   - Fix 2: "Remove inbox" has `aria-disabled={busy}`; onClick returns at once when busy, else calls `onRemove()` and `setConfirming(false)`
   - Fix 3: Keep refs to "Keep it" and "Remove" buttons and a ref flag `returning`. A `useEffect` on `[confirming]` focuses "Keep it" when confirming is true, and focuses "Remove" when it is false and `returning.current` is true (then resets it). "Keep it" sets `returning.current = true` before `setConfirming(false)`. Nothing is focused on first render.

2. **email-section marker**:
   - Fix 4: `const headingRef = useRef<HTMLHeadingElement>(null);` give the h2 `ref={headingRef}` and `tabIndex={-1}`
   - Fix 5: Pass `busy={busy}` to each InboxRow. Its onRemove handler (still undefined for sample or setup) calls `void remove(inbox.id)` and then `headingRef.current?.focus()`.

Let me now write the corrected functions:

For `inbox-row`:
- Need to add refs for the buttons and the `returning` flag
- Need to add a useEffect for focusing
- Need to wrap buttons in div.bank-actions
- Need to add aria-disabled={busy} to "Remove inbox" button
- Need to update onClick handlers

For `email-section`:
- Need to add headingRef
- Need to update h2 with ref and tabIndex
- Need to pass busy={busy} to InboxRow
- Need to update onRemove handler to call remove and then focus headingRef

Let me write the code:

### Tool write_function

```
{"marker":"inbox-row","code":"// FACTORY:BEGIN inbox-row\n/**\n * One inbox, as <li> holding:\n * - <p className=\"merchant\">{inbox.name}</p>\n * - <p className=\"note\">{inbox.address}</p>\n * - <p className=\"note\">{STATUS_WORDS[inbox.status]}</p>\n * - <p className=\"note\">: `Last checked ${formatDateTime(inbox.checkedAt)}`, or \"Never checked\"\n *   when checkedAt is null (one text node).\n * - only when onRemove is given: <button type=\"button\" aria-label={`Remove ${inbox.name}`}>Remove\n *   </button>. A click does not remove: it shows, in place of the button,\n *   <div className=\"bank-confirm\" role=\"group\" aria-label={`Remove ${inbox.name}?`}> with\n *   <p>Remove this inbox from the app? Also revoke the app password at your email provider.</p>,\n *   then <div className=\"bank-actions\"> holding exactly\n *   <button type=\"button\" aria-disabled={busy}>Remove inbox</button> (when busy, a click does\n *   nothing and the confirmation stays open; otherwise it calls onRemove() once and closes it) and\n *   <button type=\"button\">Keep it</button> (closes it). No window.confirm.\n * Focus: opening the confirmation focuses \"Keep it\"; \"Keep it\" returns focus to \"Remove\".\n * Nothing takes focus on first render. `busy` defaults to false.\n */\nexport function InboxRow({\n  inbox,\n  onRemove,\n  busy = false,\n}: {\n  inbox: EmailInbox;\n  onRemove?: () => void;\n  busy?: boolean;\n}): ReactElement {\n  const [confirming, setConfirming] = useState(false);\n  const keepRef = useRef<HTMLButtonElement>(null);\n  const removeRef = useRef<HTMLButtonElement>(null);\n  const returning = useRef(false);\n\n  useEffect(() => {\n    if (confirming && keepRef.current) {\n      keepRef.current.focus();\n    } else if (!confirming && returning.current && removeRef.current) {\n      removeRef.current.focus();\n      returning.current = false;\n    }\n  }, [confirming]);\n\n  return (\n    <li>\n      <p className=\"merchant\">{inbox.name}</p>\n      <p className=\"note\">{inbox.address}</p>\n      <p className=\"note\">{STATUS_WORDS[inbox.status]}</p>\n      <p className=\"note\">\n        {inbox.checkedAt == null\n          ? \"Never checked\"\n          : `Last checked ${formatDateTime(inbox.checkedAt)}`}\n      </p>\n      {onRemove != null &&\n        (confirming ? (\n          <div className=\"bank-confirm\" role=\"group\" aria-label={`Remove ${inbox.name}?`}>\n            <p>Remove this inbox from the app? Also revoke the app password at your email provider.</p>\n            <div className=\"bank-actions\">\n              <button\n                type=\"button\"\n                aria-disabled={busy}\n                onClick={() => {\n                  if (busy) return;\n                  onRemove();\n                  setConfirming(false);\n                }}\n              >\n                Remove inbox\n              </button>\n              <button\n                type=\"button\"\n                ref={keepRef}\n                onClick={() => {\n                  returning.current = true;\n                  setConfirming(false);\n                }}\n              >\n                Keep it\n              </button>\n            </div>\n          </div>\n        ) : (\n          <button\n            type=\"button\"\n            ref={removeRef}\n            aria-label={`Remove ${inbox.name}`}\n            onClick={() => setConfirming(true)}\n          >\n            Remove\n          </button>\n        ))}\n    </li>\n  );\n}\n// FACTORY:END inbox-row"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

### Tool write_function

```
{"marker":"email-section","code":"// FACTORY:BEGIN email-section\n/**\n * const { email, problem, busy, connect, check, remove } = useEmail(token, onLocked, revision).\n * <section className=\"email\" aria-labelledby=\"email-heading\">, in order:\n * - <h2 id=\"email-heading\" tabIndex={-1} ref={headingRef}>Email</h2>\n * - <p className=\"note\">Connect a separate address that you use only for receipts, not your\n *   personal inbox. The agent can read every message in it.</p>\n * - <p className=\"note\">What it reads is sent to Anthropic (Claude) or Google (Gemini).</p>\n *   (each note is one line of text with single spaces)\n * - email?.setup: <p className=\"banks-setup\">{email.setup}</p>\n * - when email is loaded and email.sample: <p className=\"note\">Sample mode shows a made-up inbox.\n *   Start the app with your real banks or the Plaid sandbox to connect yours.</p>\n * - else when email is loaded and setup is null: <ConnectForm busy={busy} onConnect={connect} />\n * - problem: <p role=\"alert\" className=\"banks-error\">{problem}</p>\n * - inboxes, when any: <ul className=\"rules\"> of <InboxRow key={id} inbox={inbox}\n *   busy={busy} onRemove={sample or setup ? undefined : <handler>} />, where the handler calls\n *   remove(inbox.id) and then headingRef.current?.focus() (the row is about to go), then\n *   <button type=\"button\" aria-disabled={email.checking || busy}>Check</button>, whose click\n *   calls check() only when neither.\n * - when email.checking: <p role=\"status\">Checking...</p>\n */\nexport function EmailSection({\n  token,\n  onLocked,\n  revision,\n}: {\n  token: string;\n  onLocked: () => void;\n  revision?: number;\n}): ReactElement {\n  const { email, problem, busy, connect, check, remove } = useEmail(token, onLocked, revision);\n  const headingRef = useRef<HTMLHeadingElement>(null);\n\n  return (\n    <section className=\"email\" aria-labelledby=\"email-heading\">\n      <h2 id=\"email-heading\" tabIndex={-1} ref={headingRef}>Email</h2>\n      <p className=\"note\">Connect a separate address that you use only for receipts, not your personal inbox. The agent can read every message in it.</p>\n      <p className=\"note\">What it reads is sent to Anthropic (Claude) or Google (Gemini).</p>\n      {email?.setup != null && (\n        <p className=\"banks-setup\">{email.setup}</p>\n      )}\n      {email != null && email.sample && (\n        <p className=\"note\">Sample mode shows a made-up inbox. Start the app with your real banks or the Plaid sandbox to connect yours.</p>\n      )}\n      {email != null && !email.sample && email.setup == null && (\n        <ConnectForm busy={busy} onConnect={connect} />\n      )}\n      {problem != null && (\n        <p role=\"alert\" className=\"banks-error\">{problem}</p>\n      )}\n      {email != null && email.inboxes.length > 0 && (\n        <>\n          <ul className=\"rules\">\n            {email.inboxes.map((inbox) => (\n              <InboxRow\n                key={inbox.id}\n                inbox={inbox}\n                busy={busy}\n                onRemove={email.sample || email.setup != null ? undefined : () => {\n                  void remove(inbox.id);\n                  headingRef.current?.focus();\n                }}\n              />\n            ))}\n          </ul>\n          <button type=\"button\" aria-disabled={email.checking || busy} onClick={() => {\n            if (!email.checking && !busy) check();\n          }}>\n            Check\n          </button>\n        </>\n      )}\n      {email != null && email.checking && (\n        <p role=\"status\">Checking...</p>\n      )}\n    </section>\n  );\n}\n// FACTORY:END email-section"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 2 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code. Let me rewrite both functions without those lines.

### Tool write_function

```
{"marker":"inbox-row","code":"/**\n * One inbox, as <li> holding:\n * - <p className=\"merchant\">{inbox.name}</p>\n * - <p className=\"note\">{inbox.address}</p>\n * - <p className=\"note\">{STATUS_WORDS[inbox.status]}</p>\n * - <p className=\"note\">: `Last checked ${formatDateTime(inbox.checkedAt)}`, or \"Never checked\"\n *   when checkedAt is null (one text node).\n * - only when onRemove is given: <button type=\"button\" aria-label={`Remove ${inbox.name}`}>Remove\n *   </button>. A click does not remove: it shows, in place of the button,\n *   <div className=\"bank-confirm\" role=\"group\" aria-label={`Remove ${inbox.name}?`}> with\n *   <p>Remove this inbox from the app? Also revoke the app password at your email provider.</p>,\n *   then <div className=\"bank-actions\"> holding exactly\n *   <button type=\"button\" aria-disabled={busy}>Remove inbox</button> (when busy, a click does\n *   nothing and the confirmation stays open; otherwise it calls onRemove() once and closes it) and\n *   <button type=\"button\">Keep it</button> (closes it). No window.confirm.\n * Focus: opening the confirmation focuses \"Keep it\"; \"Keep it\" returns focus to \"Remove\".\n * Nothing takes focus on first render. `busy` defaults to false.\n */\nexport function InboxRow({\n  inbox,\n  onRemove,\n  busy = false,\n}: {\n  inbox: EmailInbox;\n  onRemove?: () => void;\n  busy?: boolean;\n}): ReactElement {\n  const [confirming, setConfirming] = useState(false);\n  const keepRef = useRef<HTMLButtonElement>(null);\n  const removeRef = useRef<HTMLButtonElement>(null);\n  const returning = useRef(false);\n\n  useEffect(() => {\n    if (confirming && keepRef.current) {\n      keepRef.current.focus();\n    } else if (!confirming && returning.current && removeRef.current) {\n      removeRef.current.focus();\n      returning.current = false;\n    }\n  }, [confirming]);\n\n  return (\n    <li>\n      <p className=\"merchant\">{inbox.name}</p>\n      <p className=\"note\">{inbox.address}</p>\n      <p className=\"note\">{STATUS_WORDS[inbox.status]}</p>\n      <p className=\"note\">\n        {inbox.checkedAt == null\n          ? \"Never checked\"\n          : `Last checked ${formatDateTime(inbox.checkedAt)}`}\n      </p>\n      {onRemove != null &&\n        (confirming ? (\n          <div className=\"bank-confirm\" role=\"group\" aria-label={`Remove ${inbox.name}?`}>\n            <p>Remove this inbox from the app? Also revoke the app password at your email provider.</p>\n            <div className=\"bank-actions\">\n              <button\n                type=\"button\"\n                aria-disabled={busy}\n                onClick={() => {\n                  if (busy) return;\n                  onRemove();\n                  setConfirming(false);\n                }}\n              >\n                Remove inbox\n              </button>\n              <button\n                type=\"button\"\n                ref={keepRef}\n                onClick={() => {\n                  returning.current = true;\n                  setConfirming(false);\n                }}\n              >\n                Keep it\n              </button>\n            </div>\n          </div>\n        ) : (\n          <button\n            type=\"button\"\n            ref={removeRef}\n            aria-label={`Remove ${inbox.name}`}\n            onClick={() => setConfirming(true)}\n          >\n            Remove\n          </button>\n        ))}\n    </li>\n  );\n}"}
```

→

```
OK: wrote 92 lines between the inbox-row markers; still to write: email-section
```

### Tool write_function

```
{"marker":"email-section","code":"/**\n * const { email, problem, busy, connect, check, remove } = useEmail(token, onLocked, revision).\n * <section className=\"email\" aria-labelledby=\"email-heading\">, in order:\n * - <h2 id=\"email-heading\" tabIndex={-1} ref={headingRef}>Email</h2>\n * - <p className=\"note\">Connect a separate address that you use only for receipts, not your\n *   personal inbox. The agent can read every message in it.</p>\n * - <p className=\"note\">What it reads is sent to Anthropic (Claude) or Google (Gemini).</p>\n *   (each note is one line of text with single spaces)\n * - email?.setup: <p className=\"banks-setup\">{email.setup}</p>\n * - when email is loaded and email.sample: <p className=\"note\">Sample mode shows a made-up inbox.\n *   Start the app with your real banks or the Plaid sandbox to connect yours.</p>\n * - else when email is loaded and setup is null: <ConnectForm busy={busy} onConnect={connect} />\n * - problem: <p role=\"alert\" className=\"banks-error\">{problem}</p>\n * - inboxes, when any: <ul className=\"rules\"> of <InboxRow key={id} inbox={inbox}\n *   busy={busy} onRemove={sample or setup ? undefined : <handler>} />, where the handler calls\n *   remove(inbox.id) and then headingRef.current?.focus() (the row is about to go), then\n *   <button type=\"button\" aria-disabled={email.checking || busy}>Check</button>, whose click\n *   calls check() only when neither.\n * - when email.checking: <p role=\"status\">Checking...</p>\n */\nexport function EmailSection({\n  token,\n  onLocked,\n  revision,\n}: {\n  token: string;\n  onLocked: () => void;\n  revision?: number;\n}): ReactElement {\n  const { email, problem, busy, connect, check, remove } = useEmail(token, onLocked, revision);\n  const headingRef = useRef<HTMLHeadingElement>(null);\n\n  return (\n    <section className=\"email\" aria-labelledby=\"email-heading\">\n      <h2 id=\"email-heading\" tabIndex={-1} ref={headingRef}>Email</h2>\n      <p className=\"note\">Connect a separate address that you use only for receipts, not your personal inbox. The agent can read every message in it.</p>\n      <p className=\"note\">What it reads is sent to Anthropic (Claude) or Google (Gemini).</p>\n      {email?.setup != null && (\n        <p className=\"banks-setup\">{email.setup}</p>\n      )}\n      {email != null && email.sample && (\n        <p className=\"note\">Sample mode shows a made-up inbox. Start the app with your real banks or the Plaid sandbox to connect yours.</p>\n      )}\n      {email != null && !email.sample && email.setup == null && (\n        <ConnectForm busy={busy} onConnect={connect} />\n      )}\n      {problem != null && (\n        <p role=\"alert\" className=\"banks-error\">{problem}</p>\n      )}\n      {email != null && email.inboxes.length > 0 && (\n        <>\n          <ul className=\"rules\">\n            {email.inboxes.map((inbox) => (\n              <InboxRow\n                key={inbox.id}\n                inbox={inbox}\n                busy={busy}\n                onRemove={email.sample || email.setup != null ? undefined : () => {\n                  void remove(inbox.id);\n                  headingRef.current?.focus();\n                }}\n              />\n            ))}\n          </ul>\n          <button type=\"button\" aria-disabled={email.checking || busy} onClick={() => {\n            if (!email.checking && !busy) check();\n          }}>\n            Check\n          </button>\n        </>\n      )}\n      {email != null && email.checking && (\n        <p role=\"status\">Checking...</p>\n      )}\n    </section>\n  );\n}"}
```

→

```
OK: wrote 77 lines between the email-section markers; all functions written
```

## Stopped: every marker written
