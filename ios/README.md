# iOS

One SwiftUI app for iPhone, iPad and Mac. For now it shows one gesture from staging. This file says how we build the rest.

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
| Video | `AVPlayer`, looping | Plays Mux streams without the Mux SDK |
| Sign-in | Emailed code, Apple button, Google in the system web sheet | No Google SDK |
| Texts | One String Catalog: nl, en, fr | Dutch is the source |
| Tests and format | Swift Testing, `swift-format` | Both come with Xcode |

No third-party packages.

## Folders

```
ios/
  SMOG.xcodeproj    committed, folders sync by themselves
  SMOG/
    SMOGApp.swift   RootView.swift
    API/            client, calls, models
    Storage/        JSON files, Keychain
    Gestures/       browse, search, detail, player
    Favorites/  Lists/  Account/
    Localizable.xcstrings
  SMOGTests/        decodes ../api/samples/*.json
```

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

The server address is in `SMOG/API/API.swift`. For a local server, set `SMOG_API` in the scheme,
under Run, Arguments. Example: `http://localhost:5173`.

## Watch out

- The project links AVKit by hand. Without it the Mac app crashes when a video shows.
- Give every text a Dutch value in the String Catalog too. Without it the app does not know it speaks Dutch.
- Keep bundle id `be.zias.smog`. The build number must be above 51.
- A Mac release replaces the iPad app on the Mac App Store. You cannot remove the Mac platform later. Ship it when it is good.
- Offline means text and images. Videos need internet.
- Apple requires account deletion inside the app.
- Favorites from the old app need care. See [moving](../docs/moving.md).
