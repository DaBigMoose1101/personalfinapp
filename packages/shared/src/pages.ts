// The dashboard's pages and their addresses, shared by the server and the web app. No zod.

export type PageId = "home" | "analysis" | "account";

export const PAGES: readonly { id: PageId; path: string; label: string }[] = [
  { id: "home", path: "/", label: "Home" },
  { id: "analysis", path: "/analysis", label: "Analysis" },
  { id: "account", path: "/account", label: "Account" },
];

// FACTORY:BEGIN page-at
/**
 * The id of the page whose `path` in PAGES is exactly `pathname`. Anything else, including a
 * trailing slash, another letter case, a query or hash, a percent-encoded form or the empty
 * string, is "home". Never throws.
 */
export function pageAt(pathname: string): PageId {
  for (const p of PAGES) {
    if (p.path === pathname) {
      return p.id;
    }
  }
  return "home";
}
// FACTORY:END page-at
