target: packages/web/src/App.tsx
markers: app

## Current code

### app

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
 * Live updates: useLiveUpdates(token, the shown overview's revision when loaded else null,
 * onOverview, onLocked), with the same two callbacks as useChanges. onOverview must ignore an
 * overview whose `revision` is lower than the one shown, so a slow refresh can't undo a save: use
 * the functional form, setState((shown) => shown.status === "loaded" && overview.revision <
 * shown.overview.revision ? shown : { status: "loaded", overview }). Call the hooks
 * unconditionally.
 */
export function App({ token }: { token: string | null }): ReactElement {
  const [state, setState] = useState<LoadState>(() => (token === null ? { status: "locked" } : { status: "loading" }));
  const [attempt, setAttempt] = useState(0);

  const { save, change } = useChanges(token, (overview) => setState({ status: "loaded", overview }), () => setState({ status: "locked" }));

  const revision = state.status === "loaded" ? state.overview.revision : null;

  useLiveUpdates(token, revision, (overview) =>
    setState((shown) =>
      shown.status === "loaded" && overview.revision < shown.overview.revision
        ? shown
        : { status: "loaded", overview }
    ),
    () => setState({ status: "locked" })
  );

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
          <>
            <Dashboard overview={state.overview} saving={save.status === "saving"} onChange={change} />
            <SaveStatus save={save} />
          </>
        )}
      </main>
    </>
  );
}
```

## Output

```
live updates > ignores an older overview returned by a change: expected false to be true
```

## Diagnosis

The overview returned by a change goes through useChanges' callback, which sets the state without the revision check. Both useChanges and useLiveUpdates must use the same guarded callback.

## Fix

1. Define two local arrow callbacks inside App, `showOverview(overview)` with the revision guard and `lock()`, and pass both to useChanges and to useLiveUpdates.

## Context

`Overview` is imported as a type in the target file.

## Tests

packages/web/src/live.test.tsx

## Constraints

Strict TypeScript with noUncheckedIndexedAccess. No `any`, `!` is allowed only where the index is known to be in range. No new imports or module-level functions. Keep signatures and doc comments.
