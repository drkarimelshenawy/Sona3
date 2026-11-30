export const releaseSources = Object.freeze({
  exmore: {repo:'todo-shift-android', package:'com.exmore.app'},
  altabloh: {repo:'3al-Tabloh', package:'com.altabloh.app', web:'https://al-tabloh.web.app'},
  sona3: {repo:'Sona3', package:'com.sona3.app', web:'https://sona3.pages.dev'}
});

export async function discoverReleases(project, fetcher = fetch) {
  const source = releaseSources[project];
  if (!source) throw Error('Unsupported project');
  const response = await fetcher('https://api.github.com/repos/drkarimelshenawy/' + source.repo + '/releases?per_page=20', {
    redirect:'error', signal:AbortSignal.timeout(10000), headers:{Accept:'application/vnd.github+json'}
  });
  if (!response.ok) throw Error('GitHub HTTP ' + response.status);
  const releases = await response.json();
  if (!Array.isArray(releases)) throw Error('Invalid GitHub release list');
  return releases.filter(r => !r.draft && !r.prerelease).flatMap(r => (r.assets || []).flatMap(asset => {
    if (asset.state !== 'uploaded' || !/^[a-zA-Z0-9._-]+\.apk$/.test(asset.name) || !/^[a-zA-Z0-9._-]+$/.test(r.tag_name)) return [];
    const url = 'https://github.com/drkarimelshenawy/' + source.repo + '/releases/download/' + r.tag_name + '/' + asset.name;
    if (asset.browser_download_url !== url) return [];
    return [{url, name:asset.name, tag:r.tag_name, digest:asset.digest, size:asset.size}];
  }));
}

export function matchAttestation(candidate, attestations) {
  return attestations.find(a => a.url === candidate.url && a.size === candidate.size && 'sha256:' + a.sha256 === candidate.digest);
}

export async function inspectSelectedApk(file, records, cryptoImpl = globalThis.crypto) {
  if (!file || !/\.apk$/i.test(file.name) || file.size < 1 || file.size > 100 * 1024 * 1024) throw Error('Invalid APK size or extension');
  const candidates = records.filter(v => v.size === file.size);
  if (!candidates.length) throw Error('APK does not match a verified release');
  const bytes = await cryptoImpl.subtle.digest('SHA-256', await file.arrayBuffer());
  const digest = Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2, '0')).join('');
  const release = candidates.find(v => v.sha256 === digest);
  if (!release) throw Error('APK does not match a verified release');
  return release;
}

export async function verifyWebMarker(project, fetcher = fetch) {
  const host = releaseSources[project]?.web;
  if (!host) throw Error('Web not supported');
  const url = host + '/version.json';
  const response = await fetcher(url, {cache:'no-store', credentials:'omit', redirect:'error', signal:AbortSignal.timeout(10000)});
  if (!response.ok || !/^application\/json(?:\s*;|$)/i.test(response.headers.get('Content-Type') || '')) throw Error('Web version marker unavailable');
  const raw = await response.text();
  if (raw.length > 4096) throw Error('Invalid Web version marker');
  const v = JSON.parse(raw);
  if (v.schemaVersion !== 2 || v.projectId !== project || v.platform !== 'web' ||
      !Number.isSafeInteger(v.versionCode) || v.versionCode < 1 || v.versionCode > 2100000000 ||
      !/^[a-zA-Z0-9._+-]{1,50}$/.test(v.versionName)) throw Error('Invalid Web version marker');
  return {versionCode:v.versionCode, versionName:v.versionName, url};
}
