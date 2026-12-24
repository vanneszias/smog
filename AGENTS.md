# For agents

Read [PLAN.md](PLAN.md) first, then the README of the folder you work in.

## Work

- One feature at a time, small changes. No extra features.
- Business rules live in `web/src/features`. Apps show, cache and play.
- Changed the API? Run the web tests, commit `api/`, and run the iOS and Android tests.
- Keep it unstyled. The rebrand comes last.
- No new dependency without a reason in [decisions](docs/decisions.md).
- Never commit secrets. This repo is public.

## Words

- SMOG means Spreken Met Ondersteuning van Gebaren. Keep the Dutch name in every language.
- Say "SMOG gestures". SMOG supports speech, it is not a language of its own.
- Tagline, exactly: **Mensen gaan van nature hun spraak ondersteunen met gebaren**
- The videos help you remember a SMOG course. They do not replace it.
- No em dashes. Short, warm, plain sentences.

## Commits

`type(scope): subject`, lowercase, no period. Example: `feat(web): add gesture search`.
