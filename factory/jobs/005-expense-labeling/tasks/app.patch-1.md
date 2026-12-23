target: packages/web/src/App.tsx
markers: app

## Functions (current code)
```ts
/**
 * The page: a fragment of <header> (with the only <h1>, showing APP_NAME) and <main>.
 * With a token, calls loadOverview(token, signal) in an effect, and aborts that request (with
 * an AbortController) on unmount; a result that arrives after the abort is ignored. With a null
 * token no request is ever made. <main> shows, by state:
 * - token null, or "locked": <section className="empty-state"> with
 *   <h2>Open the link from your terminal</h2> and
 *   <p>Run npm start, then open the full address it prints.</p>
 * - "loading" (also the first render with a token):
 *   <p className="empty-state" role="status">Loading your finances...</p>
 * - "error": <div className="empty-state" role="alert"> with
 *   <p>Couldn't load your finances</p>, <p>{message}</p> and
 *   <button type="button">Try again</button>. The button shows "loading" again and repeats the
 *   request (for example by counting attempts in state that the effect depends on).
 * - "loaded": <Dashboard overview saving onChange={change}>, followed by <SaveStatus save>.
 * `save` and `change` come from useChanges(token, onOverview, onLocked): onOverview sets the state
 * to { status: "loaded", overview } (the Dashboard stays mounted, so search text, "Show more" and
 * the chosen month are kept) and onLocked sets { status: "locked" }. `saving` is
 * save.status === "saving".
 */
export function App({ token }: { token: string | null }): ReactElement {
  const [status, setStatus] = useState<"locked" | "loading" | "error" | "loaded">(
    () => (token === null ? "locked" : "loading"),
  );
  const [message, setMessage] = useState<string>("");
  const [attempt, setAttempt] = useState(0);

  const onOverview = useCallback((overview: Overview) => {
    setStatus("loaded");
    // We need to store overview somewhere for the Dashboard
    // But the brief says Dashboard receives overview from state
    // Actually, we need to track overview in state too
  }, []);

  // Actually, let me reconsider. The state needs to track the overview as well.
  // Let me use a different approach with a single state object or multiple states.
  // Looking at the previous body, it used a single state object with overview.
  // But the brief says onOverview sets state to { status: "loaded", overview }.
  // So we need overview in state.

  // Let me rewrite with proper state management.
  throw new Error("not implemented");
}
```

## Failure
App still throws; the last attempt used useCallback, which is not imported, and gave up.
## Fixes
1. Do NOT use useCallback. Keep the previous structure: ONE state, `const [state, setState] = useState<LoadState>(...)`, exactly as in the previous body below. LoadState's "loaded" variant holds the overview.
2. Add: `const { save, change } = useChanges(token, (overview) => setState({ status: "loaded", overview }), () => setState({ status: "locked" }));`
3. In the JSX, the last branch becomes a fragment: <><Dashboard overview={state.overview} saving={save.status === "saving"} onChange={change} /><SaveStatus save={save} /></>
4. Write the complete function.

Previous body:
```tsx
export function App({ token }: { token: string | null }): ReactElement {
  const [state, setState] = useState<LoadState>(() => (token === null ? { status: "locked" } : { status: "loading" }));
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (token === null) { setState({ status: "locked" }); return; }
    const controller = new AbortController();
    setState({ status: "loading" });
    loadOverview(token, controller.signal).then((result) => {
      if (!controller.signal.aborted) setState(result);
    });
    return () => controller.abort();
  }, [token, attempt]);
  return (
    <>
      <header><h1>{APP_NAME}</h1></header>
      <main>
        {state.status === "locked" || token === null ? (
          <section className="empty-state">
            <h2>Open the link from your terminal</h2>
            <p>Run npm start, then open the full address it prints.</p>
          </section>
        ) : state.status === "loading" ? (
          <p className="empty-state" role="status">Loading your finances...</p>
        ) : state.status === "error" ? (
          <div className="empty-state" role="alert">
            <p>Couldn't load your finances</p>
            <p>{state.message}</p>
            <button type="button" onClick={() => setAttempt((a) => a + 1)}>Try again</button>
          </div>
        ) : (
          <Dashboard overview={state.overview} />
        )}
      </main>
    </>
  );
}
```

## Context
useChanges: packages/web/src/changes.ts. SaveStatus: SaveStatus.tsx.

## Tests
packages/web/src/App.test.tsx, changes.test.tsx

## Constraints
Use only the imports already in the file; add none and add no new top-level functions. Keep each signature exactly.
