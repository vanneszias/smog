# Move

Moves the old data to the new database, once. Delete this folder after the launch.
What moves and why is in [moving](../docs/moving.md).

You need two files. Both hold personal data, so never put them in the repo:
- the backup of Convex, unpacked
- the users of WorkOS, as a CSV

```sh
cd web && bun install && cd ..

# Only look. Changes nothing.
bun move/import.ts --backup <folder> --users <file.csv> --local --check

# The same look at staging. It only reads there.
bun move/import.ts --backup <folder> --users <file.csv> --env staging --check

# Your own computer. Run the migrations first.
bun move/import.ts --backup <folder> --users <file.csv> --local --mask

# Staging. Always masked, but these people stay real.
bun move/import.ts --backup <folder> --users <file.csv> --env staging --keep <email> --keep <email>

# The same once more, for a new rehearsal.
bun move/import.ts --backup <folder> --users <file.csv> --env staging --keep <email> --again
```

- It stops before it writes when something is not as we expect. It only prints counts.
- It runs once. Are its people, lists or payments there already? Then it stops.
- `--again` is not for production. It first deletes what an import made: its accounts with all they own, lists, payments and sponsorships. Accounts, lists and payments of the new app stay. So do favorites that went into a favorites list that was there already.
- A gesture that is there keeps its text, its categories and if it is published. It only gets our video when its own is not from an admin.
- After that it compares every row it wrote with the database, all columns.
- Does a gesture have a sponsorship in the new database that did not end? Then it stops and names the gesture. End that one in the admin first.
- Lists shared by guests, or by accounts that are not in the CSV, go in the database too, so their links keep working. Their owner is "Oude gedeelde lijsten", an account nobody can sign in to. `guests.jsonl` has the same lists.
- Shared favorites become a normal list, "Favorieten (gedeeld)", so people can stop sharing it.
- Then put the guests in KV, see below.
- `--persist-to <folder>` uses another local database, `--out <folder>` another place for the files.
- A masked admin becomes a normal user, so no email goes to an address that does not exist.
- A masked sponsor keeps its name only when it was on the site.
- `--real` puts real people on staging. Do not do that.
- Staging needs `wrangler login`.
- Tests: `cd move && bun test`. They use made-up people.

Files in `out/`, not in git. The first two hold personal data without a mask:

| File | What |
|---|---|
| `import.sql` | What went in the database |
| `guests.jsonl` | One line per guest: `{ id, favorites, lists: [{ name, notes?, items }] }`. `id` is the SHA-256 of the guest id, in hex. Gestures are slugs, favorites have the oldest first. |
| `playback-ids.txt` | The videos we need, for `web/scripts/copy-videos.ts` |
| `error.txt` | Only when Wrangler failed. Can hold personal data too. |
| `check-payments.txt` | Mollie ids of payments that were paid and then rejected. Look there if money must go back. Real ids, also with a mask. |
| `logos.txt` | Gesture and sponsor for each logo to upload by hand |

## The guests

What people without an account saved goes in KV, from `out/guests.jsonl`. Do this right after the import for the same place:

```sh
bun move/guests.ts --local
bun move/guests.ts --env staging
```

- It only prints counts. It looks if every guest arrived, and writes the missing ones again.
- Then it waits 2 minutes and writes the key `loaded`. Until then the server tells the apps to come back later. No wait with `--local`, or when `loaded` is there already.
- Running it again is fine: a guest gets the newest data, and the year starts again.
- KV deletes every guest by itself, one year after this.
- Staging must be masked. With real names of lists in the file it stops before it writes.
- `--persist-to` and `--out` work here too.
- Staging needs its own KV once. In `web/`, run `bunx wrangler kv namespace create smog-web-staging-guests` and put the id in `wrangler.jsonc`, under `staging`.

## Production

On launch day, with a fresh export. First remove the example gestures. These people are real, so you must say `--real`:

```sh
bun move/import.ts --backup <folder> --users <file.csv> --env production --real --check
bun move/import.ts --backup <folder> --users <file.csv> --env production --real
cd web && bun scripts/copy-videos.ts ../move/out/playback-ids.txt --env production && cd ..
bun move/guests.ts --env production
```

`--again` never works there: it deletes people. A masked `guests.jsonl` is refused too.
