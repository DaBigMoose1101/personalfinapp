VERDICT: PASS

## Required changes

None.

## Suggestions

1. packages/server/src/sample-data.ts:27: file system failures print Node's raw text (for example `ENOTDIR: not a directory, mkdir '...'`), which does not say what to do. A second line such as "Check that FINAPP_DATA_DIR is a directory you can write to." would help. The spec asks for only the error's message, so this would need a spec change.
2. packages/server/src/storage.ts:239 and :313: `DataFileError` messages match the spec but give no next step and no full path. Nothing shows them to the user in this job. The first job that does (dashboard or MCP tools) should add which data set directory the file is in and how to recover (for the sample set, rerun `npm run sample-data`).

## Checked

Ran `npm run sample-data` with `FINAPP_DATA_DIR` in a scratch directory: it exits 0, prints the count and directory, and writes 13 month files. A relative `FINAPP_DATA_DIR` prints only the stated message and exits 1. The README documents the command, what it replaces, the default directory and the setting.
