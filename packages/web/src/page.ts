// Which page the dashboard shows, kept in step with the address.
import { APP_NAME } from "@finapp/shared";
import { pageAt, PAGES, type PageId } from "@finapp/shared/pages";
import { useEffect, useState } from "react";

// FACTORY:BEGIN use-page
/**
 * The shown page and how to change it.
 * - The first page is pageAt(window.location.pathname).
 * - go(next), when `next` is not the shown page: history.pushState(null, "", path), with that
 *   page's `path` from PAGES only (no query, no hash), then set the page, then
 *   window.scrollTo(0, 0). When `next` is the shown page: no history entry, only the scroll.
 * - A "popstate" listener on window (added in an effect and removed on unmount) sets the page to
 *   pageAt(window.location.pathname). It does not scroll; the browser does.
 * - An effect sets document.title to `<label> - ${APP_NAME}` (the page's label from PAGES) on the
 *   first render and on each change.
 * Never throws.
 */
export function usePage(): { page: PageId; go(page: PageId): void } {
  const [page, setPage] = useState<PageId>(pageAt(window.location.pathname));

  // Effect to set document.title on mount and on page change.
  useEffect(() => {
    const pageInfo = PAGES.find(p => p.id === page);
    const label = pageInfo ? pageInfo.label : "";
    document.title = `${label} - ${APP_NAME}`;
  }, [page]);

  // Popstate listener: add on mount, remove on unmount.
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
      // Never throws.
    }
  };

  return { page, go };
}
// FACTORY:END use-page
