# implement PageNav

target: packages/web/src/PageNav.tsx
markers: page-link, page-nav

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the necessary files to understand the types, helpers, and existing code structure.

### Tool read_file

```
{"path":"packages/web/src/PageNav.tsx"}
```

→

```
    1  // The navigation between the dashboard's pages.
    2  import { PAGES, type PageId } from "@finapp/shared/pages";
    3  import { useEffect, useRef, type MouseEvent, type ReactElement, type ReactNode, type Ref } from "react";
    4  
    5  type PageLinkProps = {
    6    to: PageId;
    7    go: (page: PageId) => void;
    8    children: ReactNode;
    9    current?: boolean;
   10    ref?: Ref<HTMLAnchorElement>;
   11  };
   12  
   13  // FACTORY:BEGIN page-link
   14  /**
   15   * A real link, <a href={path} ref={ref}>{children}</a>, `path` being that of page `to` in PAGES,
   16   * with aria-current="page" only when `current` is true (no aria-current attribute otherwise).
   17   * onClick calls event.preventDefault() and go(to) only for a plain left click: event.button === 0,
   18   * none of metaKey, ctrlKey, shiftKey, altKey, and not already event.defaultPrevented. Every other
   19   * click is left to the browser (neither call). No key handler: Enter works because it is a link.
   20   */
   21  export function PageLink({ to, go, children, current, ref }: PageLinkProps): ReactElement {
   22    throw new Error("not implemented");
   23  }
   24  // FACTORY:END page-link
   25  
   26  // FACTORY:BEGIN page-nav
   27  /**
   28   * <nav aria-label="Pages"> with a <ul> of one <li key={id}> per entry of PAGES, in order, each
   29   * holding a <PageLink to={id} go={go}> with the label as its text; the one whose id is `page` has
   30   * current.
   31   * Focus: when `page` changes after the first render, by any route, the link of the new page is
   32   * focused with focus({ preventScroll: true }). Nothing takes focus on the first render, also under
   33   * StrictMode, which runs effects twice: keep a ref holding the last page (initially `page`),
   34   * compare with it in an effect on [page], and do nothing when equal. Don't use a "first run" flag.
   35   * The links are reached through their `ref` prop (for example one ref to the current link, or a
   36   * ref to the <nav> and querySelector('[aria-current="page"]')).
   37   */
   38  export function PageNav({ page, go }: { page: PageId; go: (page: PageId) => void }): ReactElement {
   39    throw new Error("not implemented");
   40  }
   41  // FACTORY:END page-nav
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
{"path":"packages/web/src/PageNav.test.tsx"}
```

→

```
    1  // @vitest-environment jsdom
    2  // Spec 023: the navigation links.
    3  import { cleanup, fireEvent, render, screen } from "@testing-library/react";
    4  import { StrictMode } from "react";
    5  import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
    6  import { PageLink, PageNav } from "./PageNav.tsx";
    7  
    8  const go = vi.fn();
    9  /** Whether React prevented the last click; then stops jsdom from trying to navigate. */
   10  let prevented: boolean | null = null;
   11  const record = (event: Event) => {
   12    prevented = event.defaultPrevented;
   13    event.preventDefault();
   14  };
   15  beforeEach(() => {
   16    go.mockReset();
   17    prevented = null;
   18    document.addEventListener("click", record);
   19    document.addEventListener("auxclick", record);
   20  });
   21  afterEach(() => {
   22    cleanup();
   23    document.removeEventListener("click", record);
   24    document.removeEventListener("auxclick", record);
   25  });
   26  
   27  const link = (name: string) => screen.getByRole("link", { name }) as HTMLAnchorElement;
   28  
   29  describe("PageLink", () => {
   30    it.each([["home", "/"], ["analysis", "/analysis"], ["account", "/account"]] as const)("is a real link to %s", (to, path) => {
   31      render(<PageLink to={to} go={go}>There</PageLink>);
   32      expect(link("There").getAttribute("href")).toBe(path);
   33      expect(link("There").hasAttribute("aria-current")).toBe(false);
   34    });
   35  
   36    it("marks itself only when current", () => {
   37      const view = render(<PageLink to="account" go={go} current>There</PageLink>);
   38      expect(link("There").getAttribute("aria-current")).toBe("page");
   39      view.rerender(<PageLink to="account" go={go} current={false}>There</PageLink>);
   40      expect(link("There").hasAttribute("aria-current")).toBe(false);
   41    });
   42  
   43    it("passes its ref to the anchor", () => {
   44      let node: HTMLAnchorElement | null = null;
   45      render(<PageLink to="account" go={go} ref={(el) => { node = el; }}>There</PageLink>);
   46      expect(node).toBe(link("There"));
   47    });
   48  
   49    it("takes a plain left click", () => {
   50      render(<PageLink to="account" go={go}>There</PageLink>);
   51      fireEvent.click(link("There"), { button: 0 });
   52      expect(prevented).toBe(true);
   53      expect(go.mock.calls).toEqual([["account"]]);
   54    });
   55  
   56    it.each([
   57      { metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }, { button: 2 },
   58    ])("leaves %j to the browser", (options) => {
   59      render(<PageLink to="account" go={go}>There</PageLink>);
   60      fireEvent.click(link("There"), options);
   61      expect(prevented).toBe(false);
   62      expect(go).not.toHaveBeenCalled();
   63    });
   64  
   65    it("does nothing for a click already prevented", () => {
   66      render(
   67        <div onClickCapture={(e) => e.preventDefault()}>
   68          <PageLink to="account" go={go}>There</PageLink>
   69        </div>,
   70      );
   71      fireEvent.click(link("There"));
   72      expect(go).not.toHaveBeenCalled();
   73    });
   74  });
   75  
   76  describe("PageNav", () => {
   77    it("lists the three pages and marks the shown one", () => {
   78      render(<PageNav page="analysis" go={go} />);
   79      const nav = screen.getByRole("navigation", { name: "Pages" });
   80      const items = [...nav.querySelectorAll("ul > li > a")];
   81      expect(items.map((a) => [a.textContent, a.getAttribute("href"), a.getAttribute("aria-current")])).toEqual([
   82        ["Home", "/", null],
   83        ["Analysis", "/analysis", "page"],
   84        ["Account", "/account", null],
   85      ]);
   86      fireEvent.click(link("Account"));
   87      expect(go.mock.calls).toEqual([["account"]]);
   88    });
   89  
   90    it.each([false, true])("tak
```

## Turn 2 (tool_calls)

### Thinking

Now I have all the context I need. Let me implement both functions.

For `PageLink`:
- Render `<a href={path} ref={ref}>{children}</a>` where `path` comes from `PAGES` for the given `to`
- Add `aria-current="page"` only when `current` is true
- onClick handler: only for plain left click (button === 0), no metaKey/ctrlKey/shiftKey/altKey, and not already defaultPrevented
- Call event.preventDefault() and go(to) in that case
- Otherwise, do nothing (let browser handle it)

For `PageNav`:
- Render `<nav aria-label="Pages">` with `<ul>` containing `<li>` for each page in PAGES
- Each `<li>` has a `<PageLink>` with the page's label as text
- The page matching `page` prop gets `current={true}`
- Focus management: keep a ref for the last page, compare in effect on [page], focus the new link with preventScroll: true
- Don't focus on first render (even in StrictMode)

Let me write both functions now.

### Tool write_function

```
{"marker":"page-link","code":"export function PageLink({ to, go, children, current, ref }: PageLinkProps): ReactElement {\n  const page = PAGES.find((p) => p.id === to)!;\n\n  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {\n    if (\n      event.button === 0 &&\n      !event.metaKey &&\n      !event.ctrlKey &&\n      !event.shiftKey &&\n      !event.altKey &&\n      !event.defaultPrevented\n    ) {\n      event.preventDefault();\n      go(to);\n    }\n  };\n\n  return (\n    <a href={page.path} ref={ref} onClick={handleClick} aria-current={current ? \"page\" : undefined}>\n      {children}\n    </a>\n  );\n}"}
```

→

```
OK: wrote 30 lines between the page-link markers; still to write: page-nav
```

### Tool write_function

```
{"marker":"page-nav","code":"export function PageNav({ page, go }: { page: PageId; go: (page: PageId) => void }): ReactElement {\n  const lastPageRef = useRef<PageId>(page);\n\n  useEffect(() => {\n    if (lastPageRef.current !== page) {\n      lastPageRef.current = page;\n      const el = document.querySelector(`[aria-current=\"page\"]`) as HTMLElement | null;\n      el?.focus({ preventScroll: true });\n    }\n  }, [page]);\n\n  return (\n    <nav aria-label=\"Pages\">\n      <ul>\n        {PAGES.map((p) => (\n          <li key={p.id}>\n            <PageLink to={p.id} go={go} current={p.id === page}>\n              {p.label}\n            </PageLink>\n          </li>\n        ))}\n      </ul>\n    </nav>\n  );\n}"}
```

→

```
OK: wrote 36 lines between the page-nav markers; all functions written
```

## Stopped: every marker written
