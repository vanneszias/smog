# API

What the server and the apps agree on. Write the files with `bun run api:write` in `web/`.

| File | What | Who makes it |
|---|---|---|
| `openapi.json` | Every call and every field | The server code |
| `samples/*.json` | Real answers, one per call | The server tests |

Never edit these by hand. Commit them. CI fails when they are out of date.

## How it stays in sync

1. The server changes and writes both files again.
2. The iOS and Android tests read every sample.
3. If a sample no longer fits, the test fails before users notice.

The apps write their own small client, about 20 calls. No generated code.

## Rules

- OpenAPI 3.0.3.
- Every call has an `operationId`.
- An empty field is left out. We never send `null`.
- Dates are UTC, with milliseconds: `2026-12-24T10:00:00.000Z`.
- A field always has the same type. Never sometimes text and sometimes a number.
- A list of options may grow. Apps must accept a value they do not know.

## Old apps keep working

People update late, and we cannot fix a native app in an hour.

- Add fields and calls. Do not rename, remove or change them.
- The server tells the app the oldest version it supports. An older app asks the user to update.
- Remove something only when no supported app version uses it.
