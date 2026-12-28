# FitRehber Pro for Android

Native Android WebView shell for the offline-first FitRehber workout planner. The app includes program tabs, set weight and repetition tracking, an automatic rest timer, workout history and calendar, body measurements with personal trend charts and comparisons (including shoulders and left/right arm and leg entries), favorites, equipment filters, and JSON backup and restore. Custom programs and days can be deleted, and exercises can be added from the library to the active program day. Data stays on the device unless exported.

Program and day controls are under Programım; backups and reset are in Ayarlar. The header switches between light and dark themes. Koçum and Sosyal are not yet available: they require a configured online service and do not currently provide accounts, coaching, or social features.

The rest timer starts when a set is checked; per-exercise duration fields are not shown.

The program cards, library and Form view show bundled movement visuals. Some images depict related variations rather than exact matches. Hyperextension includes an animated GIF; other bundled GIF files may contain only a single frame. Source and license credits are included in `app/src/main/assets/exercise-images/credits.json` and `EXERCISE_IMAGE_CREDITS.txt`. Links open in a separate in-app browser without access to the backup interface; direct saved GIF and video URLs can be displayed in Form.

## Compatibility

- Minimum Android version: Android 7.0 (API 24)
- Target SDK: 35; built against SDK 36
- Uses the device's Android System WebView; internet is only needed to open external video links.

## Build

Open this project in Android Studio or run `./gradlew assembleDebug` with Android SDK 36 installed. The installable debug APK is generated at `app/build/outputs/apk/debug/app-debug.apk`.

GitHub Actions builds a debug artifact for testing if signing secrets are absent. Debug artifacts from separate CI runs may not update one another because each runner can use a different debug key. A release requires `FITREHBER_KEYSTORE_BASE64` (base64-encoded keystore), `FITREHBER_KEYSTORE_PASSWORD`, `FITREHBER_KEY_ALIAS`, and `FITREHBER_KEY_PASSWORD` as GitHub Actions secrets. Never commit or cache a signing key. Back up the key securely outside CI: losing it prevents signing compatible app updates.

The signing key previously generated in the Actions cache with a published password should be treated as compromised. Replace it with a new, securely held key before releasing. APKs signed with a different key cannot update the installed app in place. Export a JSON backup from the installed app before uninstalling, if that version supports backup; otherwise existing local data may be lost.

## Install

Open a verified APK on Android and follow the device's installation prompts. Signing an APK does not guarantee Play Protect approval. Exported backups contain personal workout and measurement data; store and share them carefully.
