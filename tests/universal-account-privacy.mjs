import assert from 'node:assert/strict';
import { Script } from 'node:vm';
import { readFileSync } from 'node:fs';
const paths=['shared/appcore.js','service-worker.js','privacy.html','scripts/prepare-android.mjs','index.html','config/app-config.js'];
const f=Object.fromEntries(paths.map(path=>[path,readFileSync(new URL('../'+path,import.meta.url),'utf8')]));
f.loginSnippet=f['index.html'].match(/<p class="soft-section-title" id="loginPrivacyNote">[\s\S]*?<\/p>/)?.[0]??'';

for(const p of ['shared/appcore.js','service-worker.js'])new Script(f[p]);
assert.match(f.loginSnippet,/href="privacy.html"/);
assert.match(f['privacy.html'],/<section id="english" lang="en" dir="ltr"/);
assert.match(f['privacy.html'],/AppCore.web@gmail.com/);
assert.match(f['privacy.html'],/does not offer backup or synchronization through your Google Drive account/);
assert.match(f['privacy.html'],/Session credentials, access permissions and case records are not sent to AppCore/);
assert.match(f['privacy.html'],/If the statement is not shown, this version does not report your work account to the support directory/);
assert.match(f['config/app-config.js'],/enableWorkAccountDirectory:\s*false/);
assert.match(f['shared/appcore.js'],/privacy.href='privacy.html'/);
assert.doesNotMatch(f['shared/appcore.js'],/الخصوصية وأذونات إشعارات AppCore/);
assert.match(f['scripts/prepare-android.mjs'],/'privacy.html'/);
const handlers={};const self={location:{hostname:'local.test',origin:'https://local.test'},registration:{scope:'https://local.test/'},addEventListener(k,h){handlers[k]=h;}};
let network=true;const mem=new Map();const cache={async match(req){const r=mem.get(req.url);return r?.clone();},async put(req,r){mem.set(req.url,r.clone());}};
mem.set('https://local.test/__sona3_v620_release_ready__',new Response('ready'));
const fetch=async request=>{if(!network)throw new Error('offline');assert.equal(request.url,'https://local.test/privacy.html');return new Response(f['privacy.html'],{headers:{'Content-Type':'text/html'}});};
class ServiceRequest extends Request { constructor(info, options) { super(info instanceof Request ? info : info?.url ?? info, options); } }
new Script(f['service-worker.js']).runInNewContext({self,caches:{async open(){return cache;},async keys(){return [];}},URL,Request:ServiceRequest,Response,fetch});
const navigate=async()=>{let pending;handlers.fetch({request:{url:'https://local.test/privacy.html',method:'GET',mode:'navigate'},respondWith(p){pending=p;}});assert.ok(pending);const res=await pending;assert.equal(res.status,200);assert.match(await res.text(),/Data ownership, storage and privacy/);};
(async()=>{await navigate();network=false;await navigate();console.log('PASS: JS syntax, bilingual privacy links and disclosures, Android packaging, public Web navigation online and offline');})().catch(e=>{console.error(e);process.exitCode=1;});
