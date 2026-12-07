"""Fail closed if the signed release package or signer does not match."""
import os
import json
import re
import sys
from pathlib import Path

cert = Path(sys.argv[1]).read_text()
badging = Path(sys.argv[2]).read_text()
identity = json.loads((Path(__file__).resolve().parents[1] / 'version.json').read_text())
expected = os.environ['EXPECTED_SIGNER'].strip().lower().replace(':', '')
if not re.fullmatch(r'[0-9a-f]{64}', expected):
    sys.exit('Invalid approved certificate fingerprint')
# Accept equivalent apksigner output formats; do not accept source stamps.
signers = set()
for line in cert.splitlines():
    match = re.fullmatch(r'\s*(?:Signer #\d+|V[123](?:\.\d+)? Signer(?: #\d+)?)\s*:\s*certificate SHA-256 digest:\s*([a-fA-F0-9:]+)\s*', line)
    if not match:
        match = re.fullmatch(r'\s*Signer #\d+ certificate SHA-256 digest:\s*([a-fA-F0-9:]+)\s*', line)
    if match:
        signers.add(match.group(1).replace(':','').lower())
if signers != {expected}:
    sys.exit(f'APK signer verification failed: expected {expected}; found {sorted(signers)}')
print('PASS APK signer:', expected)
line = next((line for line in badging.splitlines() if line.startswith('package:')), '')
fields = dict(re.findall(r"(\w+)='([^']*)'", line))
print('APK identity:', line)
if (fields.get('name') != 'com.sona3.app' or fields.get('versionCode') != str(identity['versionCode'])
        or fields.get('versionName') != identity['versionName']):
    sys.exit('Package identity/versionCode mismatch')
if re.search(r'^application-debuggable\b', badging, re.MULTILINE):
    sys.exit('Release APK is debuggable')
print('PASS application identity and non-debuggable release')
