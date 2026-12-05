import {cp, mkdir, rm} from 'node:fs/promises';
const destination = new URL('../platform/android/app/src/main/assets/web/', import.meta.url);
await rm(destination, {recursive:true, force:true});
await mkdir(destination, {recursive:true});
for (const name of ['index.html','privacy.html','manifest.json','service-worker.js','version.json','config','css','js','dist','assets','shared']) {
  await cp(new URL(`../${name}`, import.meta.url), new URL(name, destination), {recursive:true});
}
console.log('Android web assets prepared from the same source.');
