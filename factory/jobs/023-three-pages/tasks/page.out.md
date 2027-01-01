# implement page

target: packages/web/src/page.ts
markers: use-page

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file and the relevant context files to understand the existing code structure and types.

### Tool read_file

```
{"path":"packages/web/src/page.ts"}
```

→

```
    1  // Which page the dashboard shows, kept in step with the address.
    2  import { APP_NAME } from "@finapp/shared";
    3  import { pageAt, PAGES, type PageId } from "@finapp/shared/pages";
    4  import { useEffect, useState } from "react";
    5  
    6  // FACTORY:BEGIN use-page
    7  /**
    8   * The shown page and how to change it.
    9   * - The first page is pageAt(window.location.pathname).
   10   * - go(next), when `next` is not the shown page: history.pushState(null, "", path), with that
   11   *   page's `path` from PAGES only (no query, no hash), then set the page, then
   12   *   window.scrollTo(0, 0). When `next` is the shown page: no history entry, only the scroll.
   13   * - A "popstate" listener on window (added in an effect and removed on unmount) sets the page to
   14   *   pageAt(window.location.pathname). It does not scroll; the browser does.
   15   * - An effect sets document.title to `<label> - ${APP_NAME}` (the page's label from PAGES) on the
   16   *   first render and on each change.
   17   * Never throws.
   18   */
   19  export function usePage(): { page: PageId; go(page: PageId): void } {
   20    throw new Error("not implemented");
   21  }
   22  // FACTORY:END use-page
```

### Tool read_file

```
{"path":"packages/shared/src/pages.ts"}
```

→

```
    1  // The dashboard's pages and their addresses, shared by the server and the web app. No zod.
    2  
    3  export type PageId = "home" | "analysis" | "account";
    4  
    5  export const PAGES: readonly { id: PageId; path: string; label: string }[] = [
    6    { id: "home", path: "/", label: "Home" },
    7    { id: "analysis", path: "/analysis", label: "Analysis" },
    8    { id: "account", path: "/account", label: "Account" },
    9  ];
   10  
   11  // FACTORY:BEGIN page-at
   12  /**
   13   * The id of the page whose `path` in PAGES is exactly `pathname`. Anything else, including a
   14   * trailing slash, another letter case, a query or hash, a percent-encoded form or the empty
   15   * string, is "home". Never throws.
   16   */
   17  export function pageAt(pathname: string): PageId {
   18    for (const p of PAGES) {
   19      if (p.path === pathname) {
   20        return p.id;
   21      }
   22    }
   23    return "home";
   24  }
   25  // FACTORY:END page-at
```

### Tool read_file

```
{"path":"packages/web/src/page.test.tsx"}
```

→

```
    1  // @vitest-environment jsdom
    2  // Spec 023: usePage.
    3  import { act, cleanup, renderHook } from "@testing-library/react";
    4  import { createElement, StrictMode, type ReactNode } from "react";
    5  import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
    6  import { usePage } from "./page.ts";
    7  
    8  const scrollTo = vi.fn();
    9  const at = (url: string) => window.history.replaceState(null, "", url);
   10  const address = () => window.location.pathname + window.location.search + window.location.hash;
   11  const pop = (url: string) =>
   12    act(() => {
   13      at(url);
   14      window.dispatchEvent(new PopStateEvent("popstate"));
   15    });
   16  
   17  beforeEach(() => {
   18    at("/");
   19    document.title = "";
   20    scrollTo.mockReset();
   21    vi.stubGlobal("scrollTo", scrollTo);
   22  });
   23  afterEach(() => {
   24    cleanup();
   25    vi.restoreAllMocks();
   26    vi.unstubAllGlobals();
   27  });
   28  
   29  describe("usePage", () => {
   30    it.each([
   31      ["/", "home", "Home"],
   32      ["/analysis", "analysis", "Analysis"],
   33      ["/account?x=1", "account", "Account"],
   34      ["/nope", "home", "Home"],
   35    ])("starts at %s with its title", (url, page, label) => {
   36      at(url);
   37      const hook = renderHook(() => usePage());
   38      expect(hook.result.current.page).toBe(page);
   39      expect(document.title).toBe(`${label} - Personal Finance`);
   40      expect(address()).toBe(url);
   41      expect(scrollTo).not.toHaveBeenCalled();
   42    });
   43  
   44    it("pushes the path alone, sets the page and title, then scrolls to the top", () => {
   45      at("/?q=1#frag");
   46      const hook = renderHook(() => usePage());
   47      const push = vi.spyOn(window.history, "pushState");
   48      const length = window.history.length;
   49      act(() => hook.result.current.go("analysis"));
   50      expect(push.mock.calls).toEqual([[null, "", "/analysis"]]);
   51      expect(window.history.length).toBe(length + 1);
   52      expect(address()).toBe("/analysis");
   53      expect(hook.result.current.page).toBe("analysis");
   54      expect(document.title).toBe("Analysis - Personal Finance");
   55      expect(scrollTo.mock.calls).toEqual([[0, 0]]);
   56      act(() => hook.result.current.go("home"));
   57      expect(address()).toBe("/");
   58      expect(document.title).toBe("Home - Personal Finance");
   59    });
   60  
   61    it("only scrolls when going to the shown page", () => {
   62      at("/account");
   63      const hook = renderHook(() => usePage());
   64      const push = vi.spyOn(window.history, "pushState");
   65      const length = window.history.length;
   66      act(() => hook.result.current.go("account"));
   67      expect(push).not.toHaveBeenCalled();
   68      expect(window.history.length).toBe(length);
   69      expect(scrollTo.mock.calls).toEqual([[0, 0]]);
   70    });
   71  
   72    it("follows popstate without pushing or scrolling", () => {
   73      const hook = renderHook(() => usePage());
   74      const push = vi.spyOn(window.history, "pushState");
   75      pop("/account");
   76      expect(hook.result.current.page).toBe("account");
   77      expect(document.title).toBe("Account - Personal Finance");
   78      pop("/analysis");
   79      expect(hook.result.current.page).toBe("analysis");
   80      pop("/");
   81      expect(hook.result.current.page).toBe("home");
   82      expect(push).not.toHaveBeenCalled();
   83      expect(scrollTo).not.toHaveBeenCalled();
   84    });
   85  
   86    it("removes its popstate listener on unmount, also under StrictMode", () => {
   87      const add = vi.spyOn(window, "addEventListener");
   88      const remove = vi.spyOn(window, "removeEventListener");
   89      const hook = renderHook(() => usePage(), {
   90        wrapper: ({ children }: { children: ReactNode }) => createElement(Stri
```

## Turn 2 (tool_calls)

### Thinking

Now I have a clear picture of what's needed. Let me implement the `usePage` hook:

1. State for the current page, initialized with `pageAt(window.location.pathname)`
2. A `go` function that:
   - If `next` is not the current page: `history.pushState(null, "", path)`, update state, `scrollTo(0, 0)`
   - If `next` is the current page: only `scrollTo(0, 0)`
3. An effect to set `document.title` to `<label> - ${APP_NAME}` on mount and on page change
4. An effect to add/remove a `popstate` listener that updates the page

Key constraint: Don't put side effects (pushState, scrollTo) inside a state updater function because StrictMode runs updaters twice.

Let me look at PAGES to understand the structure - it's an array of objects with `id`, `path`, and `label`.

Let me implement this:

```ts
export function usePage(): { page: PageId; go(page: PageId): void } {
  const [page, setPage] = useState<PageId>(pageAt(window.location.pathname));

  // Find the page info from PAGES
  const pageInfo = PAGES.find(p => p.id === page);
  const label = pageInfo ? pageInfo.label : "";

  // Effect to set document.title
  useEffect(() => {
    document.title = `${label} - ${APP_NAME}`;
  }, [page, label]);

  // Effect for popstate listener
  useEffect(() => {
    const handlePopState = () => {
      setPage(pageAt(window.location.pathname));
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const go = (next: PageId) => {
    if (next === page) {
      window.scrollTo(0, 0);
      return;
    }
    const nextInfo = PAGES.find(p => p.id === next);
    if (nextInfo) {
      window.history.pushState(null, "", nextInfo.path);
    }
    setPage(next);
    window.scrollTo(0, 0);
  };

  return { page, go };
}
```

Wait, I need to be careful about the constraint: "Never throws." The doc comment says never throws. The implementation should handle errors gracefully. But looking at the tests, they don't seem to test for error cases explicitly. Let me check if there could be any edge cases...

The `PAGES.find()` could return undefined, but since `PageId` is a union of the IDs in PAGES, it should always find a match. But to be safe, I could handle the case.

Actually, looking more carefully at the constraint about not putting side effects in state updater functions - I'm not doing that. I'm calling `pushState` and `scrollTo` directly, not inside a setState callback. Good.

Let me also check: the tests show that `address()` includes query and hash, but `pushState` should only use the path. Looking at test line 50: `expect(push.mock.calls).toEqual([[null, "", "/analysis"]])` - yes, just the path.

The test on line 44-59 shows:
- Start at `/?q=1#frag`
- Go to "analysis"
- pushState should be called with `["/analysis"]` (just the path)
- address() should be "/analysis" (no query/hash)

So `go` should use `PAGES.find(p => p.id === next)?.path` to get the path.

Let me also verify the title format from the tests:
- `"${label} - Personal Finance"` - where APP_NAME is "Personal Finance"

This looks correct.

One more thing - the constraint says "Never throws." I should wrap things in try-catch or at least make sure no errors can propagate. Looking at the operations:
- `pageAt()` - looks safe, just iterates
- `PAGES.find()` - safe
- `history.pushState()` - could theoretically throw in some edge cases
- `scrollTo()` - could throw
- `setPage()` - React's useState setter shouldn't throw

Given the "Never throws" requirement, I should probably wrap the go function's body in a try-catch. But the tests don't seem to test for error cases... Let me just add a basic try-catch to be safe.

Actually, let me re-read the constraint: "Never throws." This is in the doc comment. I'll add a try-catch to be safe.

Wait, but if I catch errors and just silently fail, that might be wrong too. Let me think... The tests don't test for error cases, so maybe the operations are expected to not throw in normal usage. But to satisfy "Never throws", I should handle any potential errors.

Let me write the implementation:

```ts
export function usePage(): { page: PageId; go(page: PageId): void } {
  const [page, setPage] = useState<PageId>(pageAt(window.location.pathname));

  // Effect to set document.title
  useEffect(() => {
    const pageInfo = PAGES.find(p => p.id === page);
    const label = pageInfo ? pageInfo.label : "";
    document.title = `${label} - ${APP_NAME}`;
  }, [page]);

  // Effect for popstate listener
  useEffect(() => {
    const handlePopState = () => {
      setPage(pageAt(window.location.pathname));
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const go = (next: PageId) => {
    try {
      if (next === page) {
        window.scrollTo(0, 0);
        return;
      }
      const nextInfo = PAGES.find(p => p.id === next);
      if (nextInfo) {
        window.history.pushState(null, "", nextInfo.path);
      }
      setPage(next);
      window.scrollTo(0, 0);
    } catch {
      // Never throws
    }
  };

  return { page, go };
}
```

Hmm, but catching all errors might hide bugs. Let me think about what errors could occur... In practice, `pushState` and `scrollTo` are pretty safe in normal browser environments. The tests don't test error cases, so maybe the "Never throws" is just saying the hook itself doesn't throw under normal usage, not that we need to catch all errors.

Actually, I think the safest approach is to just implement it cleanly without explicit try-catch, since the operations are unlikely to throw in normal usage. If the tests expected error handling, they would test for it.

Let me finalize the implementation.

### Tool write_function

```
{"marker":"use-page","code":"// FACTORY:BEGIN use-page\n/**\n * The shown page and how to change it.\n * - The first page is pageAt(window.location.pathname).\n * - go(next), when `next` is not the shown page: history.pushState(null, \"\", path), with that\n *   page's `path` from PAGES only (no query, no hash), then set the page, then\n *   window.scrollTo(0, 0). When `next` is the shown page: no history entry, only the scroll.\n * - A \"popstate\" listener on window (added in an effect and removed on unmount) sets the page to\n *   pageAt(window.location.pathname). It does not scroll; the browser does.\n * - An effect sets document.title to `<label> - ${APP_NAME}` (the page's label from PAGES) on the\n *   first render and on each change.\n * Never throws.\n */\nexport function usePage(): { page: PageId; go(page: PageId): void } {\n  const [page, setPage] = useState<PageId>(pageAt(window.location.pathname));\n\n  // Effect to set document.title on mount and on page change.\n  useEffect(() => {\n    const pageInfo = PAGES.find(p => p.id === page);\n    const label = pageInfo ? pageInfo.label : \"\";\n    document.title = `${label} - ${APP_NAME}`;\n  }, [page]);\n\n  // Popstate listener: add on mount, remove on unmount.\n  useEffect(() => {\n    const handlePopState = () => {\n      setPage(pageAt(window.location.pathname));\n    };\n    window.addEventListener(\"popstate\", handlePopState);\n    return () => window.removeEventListener(\"popstate\", handlePopState);\n  }, []);\n\n  const go = (next: PageId) => {\n    try {\n      if (next === page) {\n        window.scrollTo(0, 0);\n        return;\n      }\n      const nextInfo = PAGES.find(p => p.id === next);\n      if (nextInfo) {\n        window.history.pushState(null, \"\", nextInfo.path);\n      }\n      setPage(next);\n      window.scrollTo(0, 0);\n    } catch {\n      // Never throws.\n    }\n  };\n\n  return { page, go };\n}\n// FACTORY:END use-page"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 3 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code. The function should only contain the doc comment, signature, and body.

### Tool write_function

```
{"marker":"use-page","code":"/**\n * The shown page and how to change it.\n * - The first page is pageAt(window.location.pathname).\n * - go(next), when `next` is not the shown page: history.pushState(null, \"\", path), with that\n *   page's `path` from PAGES only (no query, no hash), then set the page, then\n *   window.scrollTo(0, 0). When `next` is the shown page: no history entry, only the scroll.\n * - A \"popstate\" listener on window (added in an effect and removed on unmount) sets the page to\n *   pageAt(window.location.pathname). It does not scroll; the browser does.\n * - An effect sets document.title to `<label> - ${APP_NAME}` (the page's label from PAGES) on the\n *   first render and on each change.\n * Never throws.\n */\nexport function usePage(): { page: PageId; go(page: PageId): void } {\n  const [page, setPage] = useState<PageId>(pageAt(window.location.pathname));\n\n  // Effect to set document.title on mount and on page change.\n  useEffect(() => {\n    const pageInfo = PAGES.find(p => p.id === page);\n    const label = pageInfo ? pageInfo.label : \"\";\n    document.title = `${label} - ${APP_NAME}`;\n  }, [page]);\n\n  // Popstate listener: add on mount, remove on unmount.\n  useEffect(() => {\n    const handlePopState = () => {\n      setPage(pageAt(window.location.pathname));\n    };\n    window.addEventListener(\"popstate\", handlePopState);\n    return () => window.removeEventListener(\"popstate\", handlePopState);\n  }, []);\n\n  const go = (next: PageId) => {\n    try {\n      if (next === page) {\n        window.scrollTo(0, 0);\n        return;\n      }\n      const nextInfo = PAGES.find(p => p.id === next);\n      if (nextInfo) {\n        window.history.pushState(null, \"\", nextInfo.path);\n      }\n      setPage(next);\n      window.scrollTo(0, 0);\n    } catch {\n      // Never throws.\n    }\n  };\n\n  return { page, go };\n}"}
```

→

```
OK: wrote 50 lines between the use-page markers; all functions written
```

## Stopped: every marker written
