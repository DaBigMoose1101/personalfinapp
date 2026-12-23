import { isAbsolute, join, resolve } from "node:path";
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

// FACTORY:BEGIN resolve-data-dir
/**
 * Reads the FINAPP_DATA_DIR setting.
 * `undefined` or "" returns <home>/.local/share/personalfinapp. An absolute path is returned
 * normalized with path.resolve. Anything else (relative paths, including "~/x" and " /x") throws
 * RangeError("FINAPP_DATA_DIR must be an absolute path"). The value is not trimmed and "~" is
 * never expanded.
 */
export function resolveDataDir(value: string | undefined, home: string): string {
  if (value === undefined || value === "") {
    return join(home, ".local/share/personalfinapp");
  }

  if (!isAbsolute(value)) {
    throw new RangeError("FINAPP_DATA_DIR must be an absolute path");
  }

  return resolve(value);
}
// FACTORY:END resolve-data-dir
