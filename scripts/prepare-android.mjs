import {cp, mkdir, rm, readdir, readFile, stat} from 'node:fs/promises';
const destination = new URL('../platform/android/app/src/main/assets/web/', import.meta.url);
const source = new URL('../', import.meta.url);
await rm(destination, {recursive:true, force:true});
await mkdir(destination, {recursive:true});
for (const name of ['index.html','privacy.html','manifest.json','service-worker.js','version.json','config','css','js','dist','assets','shared','developer-center']) {
  await cp(new URL(name, source), new URL(name, destination), {recursive:true});
}

// The Android WebView serves this directory directly. Fail the build if the
// Developer Center (or any of its local dependencies) is missing from it.
const entry = 'developer-center/index.html';
const html = await readFile(new URL(entry, destination), 'utf8');
async function verifyTree(relative) {
  for (const item of await readdir(new URL(relative, source), {withFileTypes:true})) {
    const name = relative + item.name;
    if (item.isDirectory()) {
      await verifyTree(name + '/');
    } else {
      const original = await readFile(new URL(name, source));
      const copied = await readFile(new URL(name, destination));
      if (!original.equals(copied)) throw new Error(`Android asset differs: ${name}`);
    }
  }
}
await verifyTree('developer-center/');
const origin = 'https://appassets.androidplatform.net';
const page = new URL('/' + entry, origin);
for (const match of html.matchAll(/<(?:script|link|img)\b[^>]*\b(?:src|href)\s*=\s*["']([^"']+)["']/gi)) {
  const value = match[1];
  if (value.startsWith('#')) continue;
  const ref = new URL(value, page);
  if (ref.origin !== origin) continue;
  const local = decodeURIComponent(ref.pathname.slice(1));
  if (!(await stat(new URL(local, destination))).isFile()) {
    throw new Error(`Android Developer Center reference is not a file: ${local}`);
  }
}
console.log('Android web assets prepared from the same source. Developer Center files and local entry references verified.');
