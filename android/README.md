# Easelbot for Android

See and steer what your AI is making from your phone. The AI and your files stay on your computer. The phone connects to it through easelbot.com, and everything between the two is encrypted end to end.

## Install

1. Download [Easelbot-Android.apk](https://github.com/jscr3ator/easelbot/releases/download/android-v1.0.0/Easelbot-Android.apk) on your phone and open it. Android asks once whether your browser may install apps. You need Android 9 or newer.
2. On your computer, open Easelbot, then **Share**, **My other devices**, **Connect a phone**.
3. Scan the code with the app.

The Android app does not update itself yet. New versions appear under [Releases](https://github.com/jscr3ator/easelbot/releases).

## Build it

You need JDK 21 and the Android SDK 36. From this folder:

```sh
./gradlew :app:assembleDebug
./gradlew :app:testDebugUnitTest :app:lintDebug
./gradlew :app:assembleRelease -Ptry
```

* The debug build has a **Try demo** button with invented projects, and needs no computer.
* `-Ptry` signs a release build with your own test key. It connects to easelbot.com.
* `-Psite=http://127.0.0.1:18787` makes a debug build use a relay on your computer, after `adb reverse tcp:18787 tcp:18787`. Leave it out for tests.
* The tests also write pictures of every screen to `shots/`.

## How a finished page stays locked in

**Result** shows the real page the AI made. It runs on its own, without a network connection, storage, files, pop-ups or a way back into the app. If a page is too large or needs the internet, you see its picture instead.

## What easelbot.com knows

Once a day the app says it was used, and in which version, so we know how many people there are. It sends no name, no ID and nothing about your projects. Switch it off in Settings under Privacy. [This is all of it](app/src/main/java/com/easelbot/app/Count.kt).
