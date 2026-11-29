# Phase 01 architecture decision and limitations

The recovered 6.2.0 source is static HTML/CSS/vanilla JavaScript, generated runtime bundles, service worker, PWA manifest, Supabase REST/Auth bridges, tests and build scripts. The browser manages sessions in localStorage; authentication, roles and permissions span extracted JS modules and database RLS. The package name has a remediation suffix while actual version and app config are 6.2.0; production version is unchanged.

| Option | Source reuse | UI parity | Native reach | Current cost |
|---|---|---|---|---|
| Capacitor | high | high | plugins | dependency and SDK setup |
| React Native + Hermes | low | rewrite | high | high |
| Flutter | low | rewrite | high | high |
| Native Android | low | rewrite | high | high |
| PWA/TWA | high | high | limited | low |
| Hybrid local WebView | high | high | explicit adapters | low |

Choose a hybrid Android shell and shared static runtime for Phase 01. It preserves working workflows and design but requires WebView security, session, CORS and lifecycle testing. Capacitor is a possible later migration; iOS needs its own shell or Capacitor. Native functional parity is pending.

`shared/` exposes platform and AppCore interfaces before the legacy runtime. `platform/android/` packages the same Web UI/assets and provides a narrow origin restricted bridge. Existing business logic still invokes browser APIs directly. Native secure storage, camera, notifications, deep links, updater, network state and telemetry need scoped adapters and device tests in Phase 02. Existing browser localStorage is not secure Android storage: migrate sessions before distributing an APK to real users. Supabase RLS and RPC are unchanged.

AppCore's checked-in `sdk/web/integration-client.mjs` uses an allowlisted project target. Sona3 has no verified registration, so its integration boundary returns safe local defaults. No endpoint is guessed and AppCore failure cannot block the legacy UI.

Version baseline 6.2.0; proposed Android ID/namespace `com.sona3.app`, code 62000. Verify any previous package identity and signing certificate before approval and release. Platform build numbers can diverge from one source revision.

Security: no service-role key in clients and no production DB scripts applied. Android JS bridge exposes only a platform label and local origin navigation. File selection uses the Android chooser. Supabase CORS from local asset origin, authentication, RLS, XSS, print/export and WebView behaviour require device validation.
