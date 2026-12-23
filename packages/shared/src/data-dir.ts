// Where the data directory is. Shared by the server and the MCP server.
import { isAbsolute, join, resolve } from "node:path";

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
