// FACTORY:BEGIN take-token
/**
 * The launch token for this page. If location.hash is exactly "#token=" followed by 64
 * lowercase hex characters (nothing else), stores the token in `storage` under "finapp-token",
 * removes the hash from the address with history.replaceState (path and query kept:
 * location.pathname + location.search) and returns the token. Otherwise changes nothing and
 * returns storage.getItem("finapp-token"), which is null when none was stored.
 */
export function takeToken(location: Location, history: History, storage: Storage): string | null {
  throw new Error("not implemented");
}
// FACTORY:END take-token
