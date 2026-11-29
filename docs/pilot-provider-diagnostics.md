# Pilot provider diagnostics (6.2.4-dev, 62005)

Native Android: Firebase Analytics and Performance are packaged with BoM 33.16.0 and the verified Sona3 native Firebase app identity. Both are disabled by default; a separate native consent dialog on an owner-paired pilot device enables Google collection explicitly. Test only on a clean device without real case data. Analytics may collect technical metadata and app-instance identifiers and native lifecycle events; screen and advertising-ID collection are disabled. Application code logs only a fixed test event and fixed custom trace, without case fields, user IDs or exception text. No network-instrumentation plugin. Unpairing and opt-out stop new collection; this does not retroactively erase provider data.

Crashlytics is intentionally not installed: SDK raw exceptions/stacks cannot be guaranteed free of case data. The existing native crash counter and bounded web error counters remain the safer alternative.

Actual Web case application does not load Google Analytics or Performance SDKs: even custom web traces can carry page URL metadata. A separate synthetic-only Web test origin is needed for provider acceptance; do not relax the production app CSP. AppCore reports real coarse samples separately from GA4.

Consent revocation cancels a not-yet-sent or in-flight metrics request best effort and checks epoch/pairing before initiating any write; requests already accepted by the server cannot be retracted. Tests cover revocation during async preparation. The previous 62004 signed release remains preserved as owner-confirmed unpublished draft. This source version must not be declared a production release before owner approval and on-device testing.
