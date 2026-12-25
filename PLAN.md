# The plan

SMOG is a library of gesture videos. People find a gesture, save it, teach it or sponsor it.
We rebuild it as one website and two native apps, with fewer features and fewer tables.
It ships with the default system look. The rebrand comes last.

## Where things live

| Folder | What |
|---|---|
| [web/](web/README.md) | The site and the server. One Cloudflare Worker. |
| [api/](api/README.md) | What the apps and the server agree on. |
| [ios/](ios/README.md) | One SwiftUI app for iPhone, iPad and Mac. |
| [android/](android/README.md) | One Compose app for phone, tablet and ChromeBook. |
| [docs/](docs/) | [Features](docs/features.md), [rules](docs/rules.md), [money](docs/money.md), [moving data](docs/moving.md), [go live](docs/go-live.md), [decisions](docs/decisions.md), [schema](docs/schema.sql) |

Each folder builds alone. The old code is in git under the tag `old-app`. This branch starts empty.

## How we work

- One feature at a time: web, then iOS. Android starts when iOS works. Then the next feature.
- Small PRs. One thing each. The main branch can always be deployed.
- Rules live on the server. Apps show, cache and play.
- Write the types first.
- Test money, sign-in, privacy, data moves and the API. Skip the rest.
- No shared helper before the second use.
- Not sure we need it? Leave it out.

## Steps

### 0. Answers (done)

All six are in [decisions](docs/decisions.md#answers-from-the-owner).

### 1. Skeleton

A health call, and one real gesture from the database on all three. CI per folder.
The new Worker gets its own name, database and staging address, next to the old one.
The apps talk to one fixed address of the new Worker, not the old domain. It works before and after we move the domain.

Done when: the same gesture shows on the site, an iPhone and an Android phone, from staging.

### 2. Gestures

Browse, search, gesture page, video, reading offline in the apps.

Done when: someone finds a gesture with a typo in it and plays the video, on every device.

### 3. Accounts, favorites and lists

Sign in, favorites without an account, lists, view links, delete account.

Done when: a favorite saved as a guest is still there after signing in, and on the other devices.

### 4. Admin and teaching

Edit gestures, categories and users. Teacher notes, drawings, lessons and the PDF.
Deleting an account must then move lessons to an admin first. See `deleteAccount` in `web/src/features/account`.

Done when: an admin adds a gesture without a developer, and a teacher prints a lesson.

### 5. Sponsoring

Checkout, admin approval, reminder, renewal, ending.
Deleting an account must then keep payments and sponsorships.

Done when: a test payment goes from checkout to live to ended, and late, double and wrong payments are caught.

### 6. Move and launch

Import the old data, run a beta, switch over. See [moving](docs/moving.md) and [go live](docs/go-live.md).

Done when: the new apps are in both stores, and old links and QR codes work.

### 7. Switch off the old system

Make this the main branch. Turn off the old Worker, Convex and WorkOS.

Done when: nothing we pay for or maintain belongs to the old system.

### 8. Rebrand

Done when: the new look is live on all three, and no feature changed.
