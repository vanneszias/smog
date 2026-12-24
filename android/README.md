# Android

One Kotlin app for phones, tablets, foldables and ChromeBooks. Not built yet. This file says how we build it.

It looks plain on purpose: default Material 3, no theme. The rebrand comes last.
The app holds no business rules. It asks the server, shows the answer and keeps a copy.

- What it does: [features](../docs/features.md)
- What it talks to: [api](../api/README.md)
- When we build it: [plan](../PLAN.md)

## Picks

| What | Pick | Why |
|---|---|---|
| Systems | Min SDK 26, target SDK 37 | Android 8 and up |
| Screens | Compose, Material 3 defaults | Google's own kit |
| Navigation | Navigation 3, `NavigationSuiteScaffold`, list-detail | Fits each window size |
| State | `ViewModel` with one `StateFlow` per screen | One place to look |
| Structure | One module, wired by hand in `AppContainer` | Small app, no Hilt |
| Network | Retrofit, OkHttp, kotlinx.serialization | About 20 calls in one interface |
| Storage | DataStore for favorites and settings, JSON files for offline | No database needed |
| Token | Encrypted DataStore | The old encrypted storage is deprecated |
| Video | Media3, looping | Plays Mux streams |
| Sign-in | Emailed code, Google with Credential Manager | No Apple button at first |
| Format and lint | Spotless with ktfmt, Android Lint | Automatic |

## Folders

```
android/
  gradle/libs.versions.toml   every version in one file
  app/src/main/
    java/be/zias/smog/
      MainActivity.kt  SmogApp.kt  AppContainer.kt
      navigation/
      data/         API, storage
      gestures/  favorites/  lists/  account/
    res/            values (nl), values-en, values-fr
  app/src/test/     decodes ../api/samples/*.json
```

## Screens

| Window | Navigation |
|---|---|
| Phone | Bar at the bottom |
| Tablet, open foldable | Rail on the side, list next to detail |
| ChromeBook | Same as tablet, any window size, keyboard and mouse |

Resizing must not lose your place or restart the video.

## Setup on this Mac

JDK 21 and the Android SDK are installed. The SDK is in `/opt/homebrew/share/android-commandlinetools`.
Still needed: a Gradle wrapper, a tablet emulator, and:

```sh
sdkmanager "platforms;android-37.0"
```

## Watch out

- Keep package `be.zias.smog`. The version code must be above 80.
- We need the current upload key from Expo (EAS). Get it before the first release.
- App links only work with Play's signing key in `assetlinks.json`, not the upload key.
- No Apple sign-in at first. Someone who used Apple with a hidden email cannot get in with their own address. Solve this before launch.
- Offline means text and images. Videos need internet.
- Test with a real ChromeBook. An emulator is not enough.
- Favorites from the old app need care. See [moving](../docs/moving.md).
