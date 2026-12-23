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
