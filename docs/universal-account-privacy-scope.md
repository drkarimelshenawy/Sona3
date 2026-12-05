# Sona3 account and privacy scope (6.2.18 source only)

Sona3 Web and Android use the existing authorized Supabase work-account flow. Android packages the same UI and policies inside its local WebView. This change adds a public bilingual privacy page and links it from sign-in and notification privacy settings without changing access controls, device enrollment, push, updates, login or shared case records.

No Google account flow or Google Drive backup exists in this source and AppCore's existing Registered Accounts gateway does not allow Sona3. The app does not expose a separate registration screen, enroll legacy accounts, or repurpose Supabase credentials for Firebase/AppCore. Device participation is a separate choice preserved from the existing app.

If Google sign-in is later introduced, first approve and configure an identity link bound to an existing authorized Supabase account (not automatic account creation or role assignment), platform OAuth/deep-link configuration, Firebase Auth/App Check and AppCore allowlists, an explicit inline participation choice, and production-equivalent compatibility and failure tests. Until then no central account records are sent from Sona3.
