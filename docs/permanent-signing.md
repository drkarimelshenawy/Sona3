# Permanent Android signing

Keep the keystore outside the public repository. Use the original approved
keystore if recovered. A fresh key cannot update an installation signed with
either of the earlier ephemeral keys. Never uninstall or clear local data to
work around a certificate mismatch.

If deciding to establish a new permanent identity, create a private keystore
on a trusted machine. Keep a protected backup and store the password separately.
Use the same credential for the key and store when using PKCS12.

```sh
umask 077
keytool -genkeypair -keystore sona3-permanent.p12 -storetype PKCS12 \
  -alias sona3 -keyalg RSA -keysize 3072 -validity 10000
keytool -exportcert -keystore sona3-permanent.p12 -alias sona3 | sha256sum
```

Add these repository Actions secrets in GitHub Settings → Secrets and variables
→ Actions. Encode the keystore locally as single-line Base64 without displaying
it in logs or committing it.

| Name | Value |
| --- | --- |
| SONA3_KEYSTORE_B64 | Base64 of the binary keystore |
| SONA3_KEYSTORE_PASSWORD | Keystore password |
| SONA3_KEY_ALIAS | Exact entry alias |
| SONA3_KEY_PASSWORD | Key password |

Set the repository Actions variable `SONA3_CERT_SHA256` to the 64 hexadecimal
characters from the certificate digest, without colons. For a signed build
from the development branch, set `SONA3_ENABLE_SIGNED_BUILD=true` and use a
reviewed commit whose message contains `[sona3-signed-build]`. Manual dispatch
is also supported if the workflow is available for dispatch. Bump the Android
version code before distributing the next signed update. CI validates the
approved certificate before building. Ordinary pushes only run Web and Android
compile checks.
