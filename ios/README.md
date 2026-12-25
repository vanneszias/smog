# iOS

One SwiftUI app for iPhone, iPad and Mac. For now it shows, searches and plays the gestures, keeps favorites and lists, and shows lessons to teachers. This file also says how we build the rest.

It looks plain on purpose: system components, default look. The rebrand comes last.
The app holds no business rules. It asks the server, shows the answer and keeps a copy.

- What it does: [features](../docs/features.md)
- What it talks to: [api](../api/README.md)
- When we build it: [plan](../PLAN.md)

## Picks

| What | Pick | Why |
|---|---|---|
| Systems | iOS and iPadOS 18, macOS 15 | First versions with all the navigation we need |
| Mac | Native, same target | One app, no Catalyst |
| Language | Swift 6 mode, `MainActor` by default | The compiler finds threading bugs |
| Navigation | `TabView` with `sidebarAdaptable`, a `NavigationStack` per tab | Tabs on iPhone, a sidebar on iPad and Mac, from the same code |
| State | Plain `@Observable` stores | No view model per screen |
| Network | `URLSession` and `Codable`, by hand | About 20 calls, easy to read |
| Storage | JSON files, Keychain for the token | Little data, no database needed |
| Video | `AVPlayer` with `AVPlayerLooper` | Plays a plain MP4 again and again, without a wait |
| Sign-in | Emailed code, or Apple and Google on our site, in the system web sheet | One way for both, no SDK |
| Texts | One String Catalog: nl, en, fr | Dutch is the source |
| Tests and format | Swift Testing, `swift-format` | Both come with Xcode |

No third-party packages.

## Folders

```
ios/
  SMOG.xcodeproj    committed, folders sync by themselves
  Info.plist        the smog:// links, Xcode makes the rest
  SMOG.entitlements the https links, and lets the Mac app use the Keychain
  SMOG/
    SMOGApp.swift   RootView.swift   Links.swift   Disk.swift
    API/            addresses, calls, models, error texts
    Gestures/       catalogue, browse, search, detail, player
    Assets.xcassets the logo of Google
    Account/        the account store, sign in, the account tab, what the old app left
    Lists/          favorites, lists, a shared list, a lesson
    Localizable.xcstrings
  SMOGTests/        decodes ../api/samples/*.json, tests the copies on disk and the account
```

## Offline

`Catalogue` keeps every gesture in one JSON file per language, in Application Support, not in backups.
It shows that file at once and then asks the server for a new one.
It asks again when you pull down, or when the app comes back after an hour.
A broken or old file is ignored. Search and videos need internet.

A replaced video has a new address, and the old one stops working. Does a video not load?
Then the app asks for the gestures again, once, and plays the new address if there is one.

## Sponsors

The gesture screen says who sponsors it. The player also shows the name and logo at the end of each loop.
`isAtEnd` knows when. Offline you see only the name, also when the sponsorship just ended: a refresh fixes that.
Is there no sponsor? Then a link opens the site. Nobody pays inside the app.

## Account, favorites and lists

`Account` holds the person, the favorites, the lists and, for teachers, the lessons. The token is in the Keychain, on this device only.

- It shows its copy on disk at once, and asks the server again at launch and when the app comes back.
- Without an account, favorites are in `favorites.json`. After signing in they go to the server.
  The app only forgets its own copy when the server said yes.
- A change shows at once. Does the server not take it? Then it goes back, with a message.
- Calls go one by one, so an old answer never hides a newer change.
- Does the server no longer know the token? Then the app signs out and deletes the personal copy.
- The Keychain outlives the app. No copy on disk means a new install, so the app drops an old token.
- Only teachers and admins ask for lessons. Is the role gone? Then the app deletes them.
- A gesture we do not know is skipped. When you reorder a list it keeps its place.

## Sign in with Apple or Google

`WebSignIn` opens `/sign-in/app/apple` or `/google` in the system web sheet. It ends on `smog://sign-in?code=...`.
The app trades that code, with a secret only it knows, for a token. After that it is the same as the emailed code.

- A `smog://sign-in` link that nobody asked for does nothing.
- Cancelled? Then we say nothing. The app went away for good? Then nothing is saved, and you start again.
- App Review 4.8: who offers Google must offer something like Apple too. Keep Apple first and as big as Google.
- The Apple button is the one from the system. The Google logo comes from Google's own files. Do not change it.

## Links

`smog://lists/<token>` opens a shared list, `smog://gestures/<slug>` a gesture. An old id works too.
The same paths on `https://app.smog.vlaanderen` open the app when these three are true:

- The build is signed by our team. Without signing it builds and runs, but only `smog://` works.
- "Associated Domains" is on for `be.zias.smog` at developer.apple.com. Xcode does that when it signs by itself.
- The site has `/.well-known/apple-app-site-association` with `/gestures/*`. `/lists/*` comes later, see [go live](../docs/go-live.md).

A gesture we do not know, like a hidden one, stays in favorites and lists. We do not show or count it.

## From the old app

Someone without an account in 2.1.0 has a guest id on the phone, and favorites and lists on the server.
`OldApp` finds the id, `Account.bringOver()` does the rest. It runs at launch and when the app comes back.

- The id is in `Application Support/be.zias.smog/RCTAsyncLocalStorage_V1/manifest.json`, under `@smog_guest_id`.
- The favorites go behind the ones on the phone. The lists you can only read, until you sign in.
- Then `old-guest.json` says it is done, and the old id goes away. Nothing else in that folder changes.
- Did the server know nothing? Then we do not ask again, but the old id stays.
- After signing in the lists go to the account. The app only forgets them when the server said yes.
- Does the server no longer know the guest then? The lists stay on the phone, and we ask once per start.
- Did something fail? Then it stays as it was, without a message, and we try again the next time.

## Screens

| Device | Navigation |
|---|---|
| iPhone | Tabs at the bottom |
| iPad | Tabs on top, or a sidebar |
| Mac | Sidebar, resizable window, keyboard |

## Run it

Open `SMOG.xcodeproj` in Xcode, pick a device and press Run. Or in this folder:

```sh
# Test on a simulator
xcodebuild test -project SMOG.xcodeproj -scheme SMOG \
  -destination 'platform=iOS Simulator,name=iPhone 17' CODE_SIGNING_ALLOWED=NO

# Build for Mac
xcodebuild build -project SMOG.xcodeproj -scheme SMOG \
  -destination 'platform=macOS' CODE_SIGNING_ALLOWED=NO

# Check the format
xcrun swift-format lint --strict --recursive SMOG SMOGTests
```

`xcrun simctl list devices available` shows the simulators you have.

The addresses of the server and the site are in `SMOG/API/API.swift`. For a local server, start the app
with `-smogApi http://localhost:5173`. In Xcode: the scheme, Run, Arguments Passed On Launch.

## Watch out

- On a Mac the Keychain needs a build signed by our team. A build without it signs you out when it closes.
- The project links AVKit by hand. Without it the Mac app crashes when a video shows.
- Give every text a Dutch value in the String Catalog too. Without it the app does not know it speaks Dutch.
- Keep bundle id `be.zias.smog`. The build number must be above 51.
- A Mac release replaces the iPad app on the Mac App Store. You cannot remove the Mac platform later. Ship it when it is good.
- Shared links go to staging for now. Change `API.site` before the release.
- Apple requires account deletion inside the app.
- Favorites from the old app need care. See [moving](../docs/moving.md).
