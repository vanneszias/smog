# Android

One Kotlin app for phones, tablets, foldables and ChromeBooks. So far you can browse, search and share gestures, sign in, and keep favorites and lists. This file says how we build the rest.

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
| Storage | JSON files | No database or extra library needed |
| Token | A file locked with an Android Keystore key, in `Vault.kt` | About 80 lines. DataStore cannot encrypt by itself |
| Video | Media3, looping | Plays the plain MP4 from the API |
| Sign-in | Emailed code, or Google and Apple in the browser | One way for both, and the app needs no library |
| Format and lint | Spotless with ktfmt, Android Lint | Automatic |

## Folders

```
android/
  gradle/libs.versions.toml   every version in one file
  app/src/main/
    java/be/zias/smog/
      MainActivity.kt  SmogApp.kt  AppContainer.kt
      navigation/
      data/         API, the catalogue, the account, files on disk
      gestures/  favorites/  lists/  account/
    res/            values (nl), values-en, values-fr
  app/src/test/     decodes ../api/samples/*.json
  app/src/androidTest/   reads a real database, needs an emulator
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
Search and videos need internet. So does a list that someone shared with you.
Android keeps the last videos for a while, up to 50 MB. That is only so a loop does not download again.
A video that does not load may be replaced. Then the app asks for the gestures again, once, and plays the new one.
A sponsor is part of the saved gestures, so one that ended stays until the next new copy. The logo needs internet. Without it you see the name.

## Account

`AccountRepository` holds the user, favorites, lists and, for teachers, lessons. It shows the copy on disk first, and asks the server each time the app comes to the front.

- The token and that copy are one locked file. It never goes in a backup or to a new phone. Signing out deletes it, also offline. So does a `signed_out` answer.
- Offline, signing out cannot tell the server. The token is gone from the phone, but works until it runs out.
- Google and Apple open in a Custom Tab: a normal link with one extra, so it needs no library. Never use a WebView, Google refuses it.
- The browser ends at `smog://sign-in`. The code in it only works with our verifier, a file that stays off backups. It goes away after signing in, or after 15 minutes. We ignore a link that nobody asked for.
- Without an account, favorites are slugs in `favorites.json`. After signing in they go to the server. The file is only emptied when the server says yes.
- Calls with the token wait for each other, so an old answer never replaces a new one.
- A favorite changes at once, and changes back when the call fails. A list changes when the server answers.
- You can read lists and lessons offline, not change them.

## From the old app

Version 2.1.0 kept favorites and lists on the server, also without an account. The phone only has a guest id, `@smog_guest_id`.
It is in the database `RKStorage`, table `catalystLocalStorage`, made by AsyncStorage 2.2.0. `OldApp.kt` reads it.

- At a start, or when the app comes back, we send the id to `/api/guest`. It fails? Then we try again next time, without a message.
- The favorites go behind the ones in `favorites.json`. The lists go in `old-lists.json`. That file also says that we are done.
- The lists are read only until someone signs in. Then `/api/guest/lists` copies them, and the file becomes empty.
- Does that fail, or does the server not know the guest any more (404)? Then the lists stay on the phone, also in "Mijn lijsten", and we try again next time.
- Then we remove the guest id. After an empty answer it stays, just in case. We never change anything else in the old database, and never log the id.
- A gesture that is hidden now stays in the favorites and lists. It shows when it is back.
- An empty answer counts as an answer. A 503 does not: then the guests are not on the server yet.
- The old app did not put this database in a backup. This app does, together with `old-lists.json`, and that is fine.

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

The tests of the old database need an emulator. They use what is in Android itself, so name the class or it takes too long:

```sh
./gradlew installDebug installDebugAndroidTest
adb shell am instrument -w -e class be.zias.smog.data.OldDatabaseTest be.zias.smog.test/android.test.InstrumentationTestRunner
```

The server address is `smogApi` in `gradle.properties`. `smogSite` is the site, for links that people share or that open in the browser.
A release uses `-PsmogSite=https://app.smog.vlaanderen`. To use a server on this Mac from an emulator,
start it in `web/` with `bun run dev --host 127.0.0.1`, or the emulator cannot reach it. Then:

```sh
./gradlew installDebug -PsmogApi=http://10.0.2.2:5173
```

Google and Apple open on the site, so add `-PsmogSite` with the same address to try those.

Plain `http` only works in debug builds. To open a shared list:

```sh
adb shell am start -a android.intent.action.VIEW -d smog://lists/TOKEN
```

`https://app.smog.vlaanderen/lists/TOKEN` and `/gestures/SLUG` open too, and `smog://gestures/SLUG`. The slug can be an old id.
Until `assetlinks.json` is on the site, Android opens the `https` links in the browser. To try one anyway, add `be.zias.smog` at the end of the command.

Kotlin, the Android plugin and Gradle must fit together. Check the
[Kotlin table](https://kotlinlang.org/docs/gradle-configure-project.html) before you update one.

## Watch out

- Keep package `be.zias.smog`. The version code must be above 80.
- We need the current upload key from Expo (EAS). Get it before the first release.
- App links only work with Play's signing key in `assetlinks.json`, not the upload key.
- Test with a real ChromeBook. An emulator is not enough.
- Test the update from a real 2.1.0. See [moving](../docs/moving.md).
