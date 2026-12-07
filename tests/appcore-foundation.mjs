import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const platform = {id:'android'};
const cache = new Map();
const storage = {getItem:key=>cache.get(key)??null,setItem:(key,value)=>cache.set(key,value)};
const window = {Sona3Platform:platform,localStorage:storage,fetch:async()=>{throw Error('offline')}};
vm.runInNewContext(readFileSync(new URL('../shared/appcore.js',import.meta.url),'utf8'),{window,AbortController,setTimeout,clearTimeout});
const client = window.Sona3AppCore;
const now = 1795910000000;
const valid = {schemaVersion:1,projectId:'sona3',platform:'android',revision:2,expiresAt:now+60000,maintenance:false,flags:{optional:true}};
assert.equal((await client.readConfig({fetchImpl:async()=>{throw Error('offline')},storage,now})).source,'local');
assert.equal((await client.readConfig({fetchImpl:async()=>({ok:true,json:async()=>valid}),storage,now})).source,'network');
assert.equal((await client.readConfig({fetchImpl:async()=>{throw Error('offline')},storage,now})).source,'cache');
assert.equal((await client.readConfig({fetchImpl:async()=>({ok:true,json:async()=>({...valid,projectId:'exmore'})}),storage,now})).source,'cache');
assert.equal((await client.readConfig({fetchImpl:async()=>({ok:true,json:async()=>({...valid,revision:1})}),storage,now})).revision,2);
console.log('PASS AppCore target validation, cache, offline and rollback');
const probe=(value)=>async url=>({ok:true,json:async()=>value});
const revised={...valid,revision:4,expiresAt:now+15000};
await client.readConfig({fetchImpl:probe(revised),storage,now});
const rollback=await client.readConfig({
 fetchImpl:probe({...valid,expiresAt:now+300000}),storage,now:now+20000
});
assert.equal(rollback.source,'local');
const pilot=await client.readConfig({pilot:true,storage,now,fetchImpl:async url=>{
 assert.match(url,/\/api\/v1\/pilot\/apps\/sona3\/android\/config$/);
 return {ok:true,json:async()=>({...valid,revision:9,maintenance:true})};
}});
assert.equal(pilot.maintenance,true);
const publicCached=await client.readConfig({storage,now,fetchImpl:async()=>{throw Error('offline');}});
assert.equal(publicCached.revision,4);
assert.equal(publicCached.maintenance,false);
console.log('PASS AppCore pilot and public caches stay isolated, including expired rollback');
const deviceToken='b'.repeat(64);
const registration=await client.registerDevice({token:deviceToken,storage,now,fetchImpl:async(url,request)=>{
 assert.match(url,/appcore-2026\/databases\/\(default\)\/documents:commit$/);
 const write=JSON.parse(request.body).writes[0];
 assert.match(write.update.name,/pairedDevices\/sona3\/items\/[a-f0-9]{64}$/);
 assert.deepEqual(Object.keys(write.update.fields),['versionCode']);
 assert.equal(write.currentDocument.exists,true);
 assert.equal(request.credentials,'omit');
 return {ok:true,json:async()=>({commitTime:'2026-11-29T00:00:00Z'})};
}});
assert.equal(registration.status,'paired');
assert.equal((await client.registerDevice({storage,now:now+5000,fetchImpl:()=>{
 throw new Error('must not send duplicate heartbeat');
}})).status,'deferred');
console.log('PASS owner-paired pilot registration and heartbeat cooldown');

assert.equal(client.identity.buildNumber,62021);
assert.equal(client.identity.version,'6.2.3');
const read=(p)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
assert.match(read('platform/android/app/src/main/java/com/sona3/app/MainActivity.java'),/onRequestPermissionsResult/);
assert.doesNotMatch(read('platform/android/app/src/main/java/com/sona3/app/MainActivity.java'),/addFlags\(WindowManager.LayoutParams.FLAG_SECURE\)/);
assert.match(read('shared/push/client.mjs'),/await waitForActive\(registration\)/);
console.log('PASS pilot release identity, permission continuation and dedicated worker activation guard');

assert.match(read('service-worker.js'),/if\(IS_PILOT\) await self.skipWaiting\(\)/);
assert.match(read('service-worker.js'),/IS_PILOT && \(relative.startsWith/);
assert.match(read('shared/push/client.mjs'),/Sona3BroadcastDisplay\.legacy/);
assert.match(read('shared/push/broadcast-display.js'),/registration.showNotification/);
console.log('PASS pilot-only cache transition and foreground notification wiring');

assert.match(read('shared/push/client.mjs'),/type:'classic'/);
assert.match(read('shared/push/worker.js'),/importScripts\(/);
assert.match(read('shared/push/worker.js'),/classic-compat-11\.10\.0/);
assert.match(read('shared/push/client.mjs'),/await verifyPushWorker\(registration\)/);
console.log('PASS classic Firebase worker and initialization handshake');

assert.doesNotMatch(read('platform/android/app/build.gradle'),/firebase-analytics|firebase-perf|firebase-crashlytics/);
assert.match(read('platform/android/app/src/main/AndroidManifest.xml'),/REQUEST_INSTALL_PACKAGES/);
assert.match(read('platform/android/app/src/main/java/com/sona3/app/VerifiedPilotApk.java'),/Intent.ACTION_VIEW/);
assert.match(read('shared/appcore.js'),/void offerUpdate\(\)/);
assert.match(read('shared/push/worker.js'),/sona3_notice/);
assert.match(read('platform/android/app/src/main/java/com/sona3/app/PilotMessagingService.java'),/sona3_notice/);
console.log('PASS scoped release: safe installer, normal update entry, bounded paired notices, no optional raw telemetry SDK');
// Regression: revocation while the native crash counter is being read must not start a Firestore write.
let readCount, writes=0;
platform.statePilotMetrics=async()=>{};
platform.peekPilotCrashes=()=>new Promise(resolve=>{readCount=resolve;});
window.fetch=async()=>{writes++;return {ok:true,body:null};};
await client.setPilotMetrics(true);
const inflight=client.sendPilotMetrics();
const stopped=client.setPilotMetrics(false);
readCount(1);
await Promise.all([inflight,stopped]);
assert.equal(writes,0);
await client.sendPilotMetrics();
assert.equal(writes,0);
console.log('PASS consent revocation during asynchronous metrics preparation');

assert.doesNotMatch(read('shared/appcore.js'),/function openPilotTools|launch.textContent='الإشعارات والتحديثات'/);
assert.match(read('shared/appcore.js'),/launch.textContent=.*Check for updates.*التحقق من وجود تحديثات/);
assert.match(read('shared/push/installation.mjs'),/signInAnonymously\(auth\)/);
assert.match(read('shared/push/installation.mjs'),/documents\/sona3Installations\//);
assert.doesNotMatch(read('shared/push/installation.mjs'),/SupabasePlatform|currentUser\?\.id|access_token|caseId/);
console.log('PASS simplified user UI, isolated anonymous installation and update action');

const permanent={...valid,revision:10,expiresAt:0,maintenance:true};
assert.equal((await client.readConfig({storage,now,fetchImpl:async url=>{assert.match(url,/persistent=1$/);return {ok:true,json:async()=>permanent}}})).source,'network');
assert.equal((await client.readConfig({storage,now:now+86400000*365,fetchImpl:async()=>{throw Error('offline')}})).maintenance,true);
assert.equal((await client.readConfig({storage,now,fetchImpl:probe({...permanent,maintenance:false})})).maintenance,true);
assert.notEqual((await client.readConfig({pilot:true,storage,now,fetchImpl:probe(permanent)})).revision,10);
console.log('PASS permanent production decision, same-revision conflict and pilot isolation');
