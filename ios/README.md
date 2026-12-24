# iOS

One SwiftUI app for iPhone, iPad and Mac. Not built yet. This file says how we build it.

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

## Setup on this Mac

Xcode is installed, but it says CoreSimulator is outdated, so the simulator does not run.
This should fix it (not tested yet):

```sh
sudo xcodebuild -runFirstLaunch
```

## Watch out

- Keep bundle id `be.zias.smog`. The build number must be above 51.
- A Mac release replaces the iPad app on the Mac App Store. You cannot remove the Mac platform later. Ship it when it is good.
- Offline means text and images. Videos need internet.
- Apple requires account deletion inside the app.
- Favorites from the old app need care. See [moving](../docs/moving.md).
