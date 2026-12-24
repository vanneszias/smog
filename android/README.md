# Android

One Kotlin app for phones, tablets, foldables and ChromeBooks. So far you can browse, search and share gestures, also offline. This file says how we build the rest.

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
| Navigation | Navigation 3, `NavigationSuiteScaffold`, list-detail | Fits each window size, and each place keeps its own way back |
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
      data/         API, the copy on disk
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

## Offline

The app keeps one file per language with all gestures. It shows that file first, then asks the server for a new one.
It asks again when you pull down, and when you come back after an hour. A broken or old file is ignored.
Search and videos need internet.

## Setup

You need JDK 21 and the Android SDK, with `ANDROID_HOME` pointing to it.
On this Mac the SDK is in `/opt/homebrew/share/android-commandlinetools`.

```sh
sdkmanager "platforms;android-37.0" "build-tools;36.0.0"
```

Gradle comes with the wrapper. Still needed: a tablet emulator.

## Run it

Run these in `android/`.

```sh
./gradlew installDebug                     # put the app on a phone or emulator
./gradlew spotlessApply                    # format
./gradlew spotlessCheck lintDebug testDebugUnitTest assembleDebug   # what CI runs
```

The server address is `smogApi` in `gradle.properties`. `smogSite` is the site, for links that people share.
A release uses `-PsmogSite=https://app.smog.vlaanderen`. To use a server on this Mac from an emulator:

```sh
./gradlew installDebug -PsmogApi=http://10.0.2.2:5173
```

Plain `http` only works in debug builds.

Kotlin, the Android plugin and Gradle must fit together. Check the
[Kotlin table](https://kotlinlang.org/docs/gradle-configure-project.html) before you update one.

## Watch out

- Keep package `be.zias.smog`. The version code must be above 80.
- We need the current upload key from Expo (EAS). Get it before the first release.
- App links only work with Play's signing key in `assetlinks.json`, not the upload key.
- No Apple sign-in at first. Someone who used Apple with a hidden email cannot get in with their own address. Solve this before launch.
- Test with a real ChromeBook. An emulator is not enough.
- Favorites from the old app need care. See [moving](../docs/moving.md).
