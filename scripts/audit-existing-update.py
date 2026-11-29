import hashlib
import os
import re
from pathlib import Path

def read_candidate(folder):
    root = Path(folder)
    apk, = root.glob('*.apk')
    cert = (root/'verified-cert.txt').read_text()
    badging = (root/'badging.txt').read_text()
    assert re.search(r'^Verified using v2 scheme .*: true$',cert,re.M)
    signers = set()
    for line in cert.splitlines():
        match = re.fullmatch(r'\s*(?:Signer #\d+|V[123](?:\.\d+)? Signer(?: #\d+)?)\s*:\s*certificate SHA-256 digest:\s*([a-fA-F0-9:]+)\s*',line)
        if not match:
            match = re.fullmatch(r'\s*Signer #\d+ certificate SHA-256 digest:\s*([a-fA-F0-9:]+)\s*',line)
        if match:
            signers.add(match.group(1).replace(':','').lower())
    assert signers=={os.environ['EXPECTED_SIGNER']}, f'Unexpected signer set: {sorted(signers)}'
    name, code, version = re.search(r"^package: name='([^']+)' versionCode='(\d+)' versionName='([^']+)'",badging,re.M).groups()
    assert name=='com.sona3.app' and 'application-debuggable' not in badging
    return name, int(code), version, next(iter(signers)), hashlib.sha256(apk.read_bytes()).hexdigest()

old,new=read_candidate('previous'),read_candidate('current')
assert old[1:3]==(62003,'6.2.2-dev') and new[1:3]==(62004,'6.2.3-dev')
def accepts(installed,candidate,expected_digest,expected_code):
    return candidate[0]==installed[0] and candidate[1]==expected_code and candidate[1]>installed[1] and candidate[3]==installed[3] and candidate[4]==expected_digest
assert accepts(old,new,new[4],62004)
assert not accepts(new,old,old[4],62003)
assert not accepts(new,new,new[4],62004)
assert not accepts(old,new,'0'*64,62004)
assert not accepts(old,new,new[4],62005)
assert not accepts(old,(*new[:3],'0'*64,new[4]),new[4],62004)
print('PASS existing APK pair: package, v2 signatures, approved signer, checksums and strictly increasing build number')
print('PASS acceptance predicate: rejects downgrade, equal version, wrong digest, version and certificate')
print('Current APK SHA256:',new[4])
print('This is an independent artifact/contract audit, not an Android runtime download or install test.')
with open(os.environ['GITHUB_STEP_SUMMARY'],'a') as out:
    out.write('Verified existing 62003 -> 62004 APK pair. No new APK built or published. Runtime update remains untested.\n')
