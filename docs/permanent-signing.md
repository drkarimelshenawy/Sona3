# Permanent signing gate

Debug and release builds now require SONA3_KEYSTORE_PATH, SONA3_KEYSTORE_PASSWORD,
SONA3_KEY_ALIAS and SONA3_KEY_PASSWORD. No random debug identity is permitted.
The original ephemeral Actions key has not been recovered. Do not uninstall the
installed application or clear its data to work around signature mismatch.

Provision a permanent private keystore in an authorized secret store before
building. Never commit the keystore or passwords. Record its certificate SHA256
and compare it with the expected installed certificate before offering an update.
A new permanent key cannot update either previously issued ephemeral debug APK.
