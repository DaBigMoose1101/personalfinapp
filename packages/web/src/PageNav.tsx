// The navigation between the dashboard's pages.
import { PAGES, type PageId } from "@finapp/shared/pages";
import { useEffect, useRef, type MouseEvent, type ReactElement, type ReactNode, type Ref } from "react";

type PageLinkProps = {
  to: PageId;
  go: (page: PageId) => void;
  children: ReactNode;
  current?: boolean;
  ref?: Ref<HTMLAnchorElement>;
};

// FACTORY:BEGIN page-link
/**
 * A real link, <a href={path} ref={ref}>{children}</a>, `path` being that of page `to` in PAGES,
 * with aria-current="page" only when `current` is true (no aria-current attribute otherwise).
 * onClick calls event.preventDefault() and go(to) only for a plain left click: event.button === 0,
 * none of metaKey, ctrlKey, shiftKey, altKey, and not already event.defaultPrevented. Every other
 * click is left to the browser (neither call). No key handler: Enter works because it is a link.
 */
export function PageLink({ to, go, children, current, ref }: PageLinkProps): ReactElement {
  const page = PAGES.find((p) => p.id === to)!;

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (
      event.button === 0 &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.shiftKey &&
      !event.altKey &&
      !event.defaultPrevented
    ) {
      event.preventDefault();
      go(to);
    }
  };

  return (
    <a href={page.path} ref={ref} onClick={handleClick} aria-current={current ? "page" : undefined}>
      {children}
    </a>
  );
}
// FACTORY:END page-link

// FACTORY:BEGIN page-nav
/**
 * <nav aria-label="Pages"> with a <ul> of one <li key={id}> per entry of PAGES, in order, each
 * holding a <PageLink to={id} go={go}> with the label as its text; the one whose id is `page` has
 * current.
 * Focus: when `page` changes after the first render, by any route, the link of the new page is
 * focused with focus({ preventScroll: true }). Nothing takes focus on the first render, also under
 * StrictMode, which runs effects twice: keep a ref holding the last page (initially `page`),
 * compare with it in an effect on [page], and do nothing when equal. Don't use a "first run" flag.
 * The links are reached through their `ref` prop (for example one ref to the current link, or a
 * ref to the <nav> and querySelector('[aria-current="page"]')).
 */
export function PageNav({ page, go }: { page: PageId; go: (page: PageId) => void }): ReactElement {
  const lastPageRef = useRef<PageId>(page);

  useEffect(() => {
    if (lastPageRef.current !== page) {
      lastPageRef.current = page;
      const el = document.querySelector(`[aria-current="page"]`) as HTMLElement | null;
      el?.focus({ preventScroll: true });
    }
  }, [page]);

  return (
    <nav aria-label="Pages">
      <ul>
        {PAGES.map((p) => (
          <li key={p.id}>
            <PageLink to={p.id} go={go} current={p.id === page}>
              {p.label}
            </PageLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
// FACTORY:END page-nav
