# FitRehber Pro for Android

Native Android WebView shell for the offline-first FitRehber workout planner. The app includes optional program tabs, workout days, set tracking, rest timer, long-press program/day/exercise reordering with selected-item highlighting, an expanded 68-exercise catalog with offline movement visuals, in-app saved video links, and a muscular arm-and-dumbbell icon.

The program cards and Form view show movement visuals for all 68 catalog entries. Fifty-six use openly licensed exercise images by Everkinetic; twelve additional movements use exercise-specific inline SVG illustrations. The hyperextension visual is an animated GIF, and image pairs show starting and ending positions. Source and license credits for the licensed images are included in `app/src/main/assets/exercise-images/credits.json` and `EXERCISE_IMAGE_CREDITS.txt` under CC BY-SA 3.0 Unported.

## Compatibility

- Minimum Android version: Android 7.0 (API 24)
- Target SDK: 35; built against SDK 36
- Uses the device's Android System WebView; internet is only needed to open external video links.

## Build

Open this project in Android Studio or run `./gradlew assembleDebug` with Android SDK 36 installed. The installable debug APK is generated at `app/build/outputs/apk/debug/app-debug.apk`.

Each push to `main` builds an APK artifact in GitHub Actions. Published GitHub releases also attach `FitRehber-Pro.apk`.

## Install

Download the APK from the latest GitHub release, open it on Android, and approve installation when Android asks. The APK is debug-signed for direct installation; it is not a Play Store release.
