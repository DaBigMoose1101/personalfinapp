// FACTORY:BEGIN take-token
/**
 * The launch token for this page. If location.hash is exactly "#token=" followed by 64
 * lowercase hex characters (nothing else), stores the token in `storage` under "finapp-token",
 * removes the hash from the address with history.replaceState (path and query kept:
 * location.pathname + location.search) and returns the token. Otherwise changes nothing and
 * returns storage.getItem("finapp-token"), which is null when none was stored.
 */
export function takeToken(location: Location, history: History, storage: Storage): string | null {
  const hash = location.hash;
  const match = hash.match(/^#token=([0-9a-f]{64})$/);
  if (match) {
    const token = match[1]!;
    storage.setItem("finapp-token", token);
    history.replaceState(null, "", location.pathname + location.search);
    return token;
  }
  return storage.getItem("finapp-token");
}
// FACTORY:END take-token
