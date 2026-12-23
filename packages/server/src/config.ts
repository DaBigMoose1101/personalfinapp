import { DEFAULT_PORT } from "@finapp/shared";

/**
 * Reads the FINAPP_PORT setting.
 * `undefined` or "" returns DEFAULT_PORT. Otherwise the value must consist only of
 * ASCII digits (no spaces, sign, decimal point or exponent) and be from 1024 to 65535.
 * Anything else throws RangeError with the message
 * "FINAPP_PORT must be a whole number from 1024 to 65535".
 */
export function parsePort(value: string | undefined): number {
  if (value === undefined || value === "") {
    return DEFAULT_PORT;
  }

  if (!/^[0-9]+$/.test(value)) {
    throw new RangeError("FINAPP_PORT must be a whole number from 1024 to 65535");
  }

  const port = Number(value);

  if (port < 1024 || port > 65535) {
    throw new RangeError("FINAPP_PORT must be a whole number from 1024 to 65535");
  }

  return port;
}

export { resolveDataDir } from "@finapp/shared/data-dir";

// FACTORY:BEGIN parse-lookup-url
/**
 * Reads the FINAPP_LOOKUP_URL setting: the address of the search service used to look up
 * merchants. `undefined` or "" returns undefined (lookup is off). Otherwise the value must parse
 * with `new URL`, have no user name and no password, and use https:, or http: only when the
 * hostname is "127.0.0.1", "localhost" or "[::1]". Anything else throws RangeError with the
 * message "FINAPP_LOOKUP_URL must be an https address (http only on this computer), without a
 * user name or password". The message never contains the value.
 */
export function parseLookupUrl(value: string | undefined): URL | undefined {
  if (value === undefined || value === "") {
    return undefined;
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new RangeError(
      "FINAPP_LOOKUP_URL must be an https address (http only on this computer), without a user name or password"
    );
  }

  if (url.username !== "" || url.password !== "") {
    throw new RangeError(
      "FINAPP_LOOKUP_URL must be an https address (http only on this computer), without a user name or password"
    );
  }

  const localhostHostnames = ["127.0.0.1", "localhost", "[::1]"];
  const isLocalhost = localhostHostnames.includes(url.hostname);

  if (url.protocol !== "https:" && !(url.protocol === "http:" && isLocalhost)) {
    throw new RangeError(
      "FINAPP_LOOKUP_URL must be an https address (http only on this computer), without a user name or password"
    );
  }

  return url;
}
// FACTORY:END parse-lookup-url
