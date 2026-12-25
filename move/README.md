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
```

- It stops before it writes when something is not as we expect. It only prints counts.
- Safe to run again. What is there stays, only a gesture gets its video and Dutch text again.
- Does a gesture have a sponsorship in the new database that did not end? Then it stops and names the gesture. End that one in the admin first.
- Lists that guests shared go in the database too, so their links keep working. Their owner is "Oude gedeelde lijsten", an account nobody can sign in to. `guests.jsonl` has the same lists.
- Shared favorites become a normal list, "Favorieten (gedeeld)", so people can stop sharing it.
- `--persist-to <folder>` uses another local database, `--out <folder>` another place for the files.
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
| `logos.txt` | Gesture and sponsor for each logo to upload by hand |

Production is not in here yet, because it has no database. Add it to `options.ts`.
