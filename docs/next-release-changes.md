# Next release — cumulative source
Baseline: Sona3 6.2.18 / 62019, 75b4f048c1b0cd5386ba84b3897abdcf505b9a2c.
Change 01 — AppCore Smart Update V2 Android notice (contract f4d3981fc474694ace6d81ae2851a3005dda8916).
No version bump, APK, signing, production policy, Web distribution or workflow dispatch for this change.
Pure Java contract test (JDK 17+):
```sh
dir=$(mktemp -d)
javac -d "$dir" platform/android/app/src/main/java/com/sona3/app/UpdateNoticeContract.java tests/java/UpdateNoticeContractTest.java
java -cp "$dir" com.sona3.app.UpdateNoticeContractTest
rm -rf "$dir"
```
25 contract checks passed locally on the standalone Java sources. Android bridge/lifecycle/FCM delivery, notification channel permission, foreground/background, tap warm/cold, persistent dedup, stopped policy, update integrity and regression acceptance require a later combined Android build and physical-device QA. FCM delivery cannot be guaranteed after force-stop or OS restrictions. No new recurring worker.
Continue subsequent changes from this cumulative branch.

Focused JavaScript checks: source syntax, seven release-selection cases and eight mock bridge/UI routing assertions passed. Repeat with `node tests/appcore-update-notice.mjs` after checkout. The mock test does not verify Android delivery or APK installation.

Change 02 — bilingual Sona3 privacy notice, approved support contact and local disclosure in the existing notification/privacy panel. Separates Supabase case data from AppCore installation reporting. No change to permissions, registration behavior, version, APK, deployment or scheduling. Public source notice: docs/PRIVACY.md; actual app publication and operator/privacy acceptance remain gated.
