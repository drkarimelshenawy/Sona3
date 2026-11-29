# صُنّاع الحياة / Sona3

Baseline 6.2.0. Web and Android consume the same static HTML, CSS and JavaScript source. Android packages generated Web assets locally; Supabase remains the shared backend. Production hosting and database are untouched by this branch.

- Web: `npm run build && npm test`
- Android assets: `npm run android:prepare`
- Android debug build, with JDK 17, Android SDK 35 and Gradle: `cd platform/android && gradle assembleDebug`

The Android application ID is a proposed foundation identity, subject to approval before release. AppCore remains local-default-only pending registration and protocol validation. See `docs/architecture.md`.
