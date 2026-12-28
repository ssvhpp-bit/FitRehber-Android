# FitCrew for Android

Native Android WebView shell for the offline-first FitCrew workout planner. The app includes program tabs, set weight and repetition tracking, an automatic rest timer, workout history and calendar, body measurements with personal trend charts and comparisons (including shoulders and left/right arm and leg entries), favorites, equipment filters, and JSON backup and restore. Custom programs and days can be deleted, and exercises can be added from the library to the active program day. Data stays on the device unless exported.

Program and day controls are under Programım. Ayarlar includes password updates, private-profile controls, blocked-account management and a local hidden-chat code when signed in, along with theme selection, backups and reset. Hidden-chat codes and muted/hidden chat preferences stay on the current device; they do not encrypt messages or sync to other devices. Koçum and Sosyal use Supabase and require the one-time setup below before sign-up and online data become available. Sign-up requires a first name; surname is optional.

## Supabase setup

The Android client uses the Supabase Project URL and publishable key configured in `MainActivity.java`. The publishable key is intended for client apps; never put a `service_role` or secret key in the app. Before using online features:

1. Apply the migrations in `supabase/migrations` in filename order. For an existing installation, run only migrations not already applied. Review the privacy migration warning below before running `202612280005_social_privacy.sql`.
2. In Supabase Authentication > URL Configuration, add `fitrehber://auth/callback` to the allowed Redirect URLs. The Android app requests this redirect after signup and handles the confirmation callback.
3. Enable email/password sign-in in Supabase Auth. Email confirmation follows the project's Auth settings.
4. Coach accounts must be granted by the project owner in SQL Editor after the user creates an account, for example: `update public.profiles set is_coach = true where id = (select id from auth.users where email = 'coach@example.com');`

Social profiles are public by default. A private profile's posts, bio, and photos are limited to its owner, approved followers, and accepted friends; the username and name remain discoverable in search. Followers of a private profile must be approved. Individual posts can be limited to friends or followers, tagged, pinned, and have comments turned off. Friends can message directly; other users can send a first-message request, and accepting it opens the conversation. Mentions in posts and comments notify users who can view that content. Blocking removes friendship and following in both directions and prevents messaging. Notifications are in-app only, and the online indicator is approximate and visible to friends for up to five minutes after the last heartbeat.

**Privacy migration:** `202612280005_social_privacy.sql` makes the existing `community-media` bucket private without moving or deleting objects. Existing app versions will no longer display community photos after it runs; deploy the new app together with the migration. New clients obtain 60-second signed photo links; links already issued may remain usable until they expire. Previously public URLs, downloaded copies and external caches cannot be recalled. The migration stops if unexpected permissive read policies are present; review and reconcile those policies before applying it. Back up the project before changing storage permissions.

Users must explicitly opt in before body measurements or workout history are shared with a connected coach. Nearby sharing is off by default and requires approximate location permission; coordinates are rounded before upload, never returned to other users, and only a distance is shown. Location refreshes while the app is open; entries older than one hour are hidden, and turning sharing off deletes the saved location. Row-level security policies restrict profile edits, posts, comments, friendships, messages, coach links, program proposals, and shared progress; reports are submitted for review by the project owner. Do not share sensitive personal information in public posts.

The rest timer starts when a set is checked; per-exercise duration fields are not shown.

The program cards, library and Form view show bundled movement visuals. Image pairs use looping GIFs with crossfades between the start and end positions; the transitions are not actual intermediate movement. Other movements use generated sprite animations, and Hyperextension uses its original animated GIF. Some images depict related variations rather than exact matches. Source and license credits are included in `app/src/main/assets/exercise-images/credits.json` and `EXERCISE_IMAGE_CREDITS.txt`. Links open in a separate in-app browser without access to the backup interface; direct saved GIF and video URLs can be displayed in Form.

## Compatibility

- Minimum Android version: Android 7.0 (API 24)
- Target SDK: 35; built against SDK 36
- On Android 15 and later, system-bar and gesture-navigation insets are applied to keep app controls clear of status and navigation areas.
- Uses the device's Android System WebView; the workout planner works offline, while account, coach, and social features need internet.

## Build

Open this project in Android Studio or run `./gradlew assembleRelease` with Android SDK 36 installed and `FITREHBER_KEYSTORE`, `FITREHBER_KEYSTORE_PASSWORD`, `FITREHBER_KEY_ALIAS`, and `FITREHBER_KEY_PASSWORD` set. The installable signed APK is generated at `app/build/outputs/apk/release/app-release.apk`. The Android application ID remains `com.fitrehber.app` so signed updates keep the same package identity.

GitHub Actions now fails instead of producing an APK with a temporary debug key when signing secrets are absent. Configure `FITREHBER_KEYSTORE_BASE64` (base64-encoded keystore), `FITREHBER_KEYSTORE_PASSWORD`, `FITREHBER_KEY_ALIAS`, and `FITREHBER_KEY_PASSWORD` as GitHub Actions secrets. Never commit or cache a signing key. Keep a secure offline backup: losing the key prevents signing compatible app updates.

For testing only, manually dispatch the workflow with `test_debug` enabled. Its artifact is explicitly labeled `TEST-DEBUG`; each runner may use a different key, so these APKs cannot be assumed to update previous or future installations and must not be used as stable releases.

The installed v1.0.14 test APK was signed by a temporary CI debug key whose private key is unavailable. Android cannot install a differently signed APK over it, so export a JSON backup, uninstall that old APK once, and install the new stable-key APK. After that one-time change, future APKs signed with the same stored release key update in place. The signing key is not recoverable from the APK's public certificate.

## Install

Open a verified APK on Android and follow the device's installation prompts. Signing an APK does not guarantee Play Protect approval. Exported backups contain personal workout and measurement data; store and share them carefully.
