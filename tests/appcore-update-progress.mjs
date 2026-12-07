import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const nextVersion=JSON.parse(read('version.json')).versionCode+1;
let sent=[],timers=new Map(),sequence=0,cache=new Map();
const storage={getItem:k=>cache.get(k)??null,setItem:(k,v)=>cache.set(k,v),removeItem:k=>cache.delete(k)};
const clock={setTimeout(fn,ms){const id=++sequence;timers.set(id,{fn,ms});return id},clearTimeout(id){timers.delete(id)}};
const bridge={postMessage(raw){sent.push(JSON.parse(raw));}};
const window={Sona3Native:bridge,__sona3NativeStart:{session:null,pairing:null,online:true},localStorage:storage,...clock};
vm.runInNewContext(read('shared/platform.js'),{window,document:{addEventListener(){}}});
function deliver(value){bridge.onmessage({data:JSON.stringify({id:sent.at(-1).id,...value})});}
const start=window.Sona3Platform.startUpdate({code:nextVersion});assert.equal(sent.at(-1).op,'start-update');deliver({ok:true,value:{stage:'queued'}});assert.equal((await start).stage,'queued');
const state=window.Sona3Platform.updateStatus();assert.equal(sent.at(-1).op,'update-status');deliver({ok:true,value:{stage:'downloading',downloaded:123,total:400}});assert.equal((await state).downloaded,123);
const lost=window.Sona3Platform.updateStatus();const rejected=assert.rejects(lost,e=>e.code==='native_timeout');const timeout=[...timers.values()].at(-1);timeout.fn();await rejected;assert.equal(sent.at(-1).op,'update-status'); // bridge timeout must not cancel OS job
const install=window.Sona3Platform.installUpdate();assert.equal(sent.at(-1).op,'install-update');deliver({ok:false,code:'install_permission_required'});await assert.rejects(install,e=>e.code==='install_permission_required');
const cancel=window.Sona3Platform.cancelUpdate();assert.equal(sent.at(-1).op,'cancel-update');deliver({ok:true});await cancel;
console.log('PASS request IDs, status polling, explicit install and non-cancelling bridge timeout');

class Node {
 constructor(tag){this.tag=tag;this.children=[];this.hidden=false;this.disabled=false;this.textContent='';this.isConnected=true;this.style={};}
 append(...v){this.children.push(...v)} prepend(...v){this.children.unshift(...v)}
 showModal(){this.open=true;} addEventListener(){}
 setAttribute(){} removeAttribute(k){delete this[k]} remove(){this.isConnected=false}
}
const release={versionCode:nextVersion,versionName:'6.2.19',size:4194304,url:'https://github.com/drkarimelshenawy/Sona3/releases/download/v6.2.19/test.apk',sha256:'a'.repeat(64),signerSha256:'b'.repeat(64)};
let osState={...release,stage:'idle',downloaded:0,total:release.size},installCount=0,cancelCount=0,starts=0,permission=false;
let policyOutcome={state:'optional',release};
function page(){
 const body=new Node('body'),document={body,documentElement:{lang:'ar'},getElementById:id=>body.children.find(n=>n.id===id&&n.isConnected)||null,createElement:t=>new Node(t)};
 const w={Sona3Platform:{id:'android',startUpdate:async()=>{starts++;osState={...osState,stage:'queued'};return osState},updateStatus:async()=>osState,installUpdate:async()=>{installCount++;if(!permission)throw Object.assign(Error(),{code:'install_permission_required'});return 'installer_opened'},cancelUpdate:async()=>{cancelCount++;osState={stage:'idle'}}},localStorage:storage,fetch:async()=>{},qaPolicy:()=>Promise.resolve(policyOutcome),...clock};
 const source=read('shared/appcore.js').replace('async function authorizeAndroidUpdate(release,check=checkUniversalUpdate)','async function authorizeAndroidUpdate(release,check=global.qaPolicy)').replace('  global.Sona3AppCore = Object.freeze({','  global.testNotice=updateNotice;global.testRestore=restoreNativeUpdate;global.testCheck=manualUpdateCheck;\n  global.Sona3AppCore = Object.freeze({');
 vm.runInNewContext(source,{window:w,AbortController,setTimeout,clearTimeout});w.document=document;return {w,body};
}
let a=page();a.w.testNotice({state:'optional',release});let card=a.body.children[0],buttons=card.children.filter(n=>n.tag==='button');
await buttons[0].onclick();assert.equal(starts,1);assert.equal(installCount,0);assert.equal(buttons[1].disabled,true);
osState={...release,stage:'downloading',downloaded:1048576,total:4194304};
await a.w.testRestore();assert.equal(card.children.find(n=>n.tag==='progress').value,25);
// New WebView, no retained JS promise or DOM: restore independently from native state.
let b=page();assert.equal(await b.w.testRestore(),true);card=b.body.children[0];buttons=card.children.filter(n=>n.tag==='button');
assert.equal(card.children.find(n=>n.tag==='progress').value,25);assert.equal(starts,1);assert.equal(cancelCount,0);
osState={...release,stage:'ready',downloaded:4194304,total:4194304};
await b.w.testRestore();assert.equal(installCount,0);assert.match(buttons[0].textContent,/تثبيت/);
await buttons[0].onclick();assert.equal(installCount,1);assert.equal(osState.stage,'ready');
permission=true;await buttons[0].onclick();assert.equal(installCount,2);assert.equal(JSON.parse(storage.getItem('sona3:android-update-receipt')).versionCode,nextVersion);
console.log('PASS real UI mock: OS progress, recreation, verified-ready, permission retry, explicit installer');
const native=read('platform/android/app/src/main/java/com/sona3/app/VerifiedPilotApk.java'),activity=read('platform/android/app/src/main/java/com/sona3/app/MainActivity.java'),ui=read('shared/appcore.js');
assert.match(native,/DownloadManager\.Request/);assert.match(native,/\.enqueue\(download\)/);assert.match(native,/\.setFilterById\(id\)/);
assert.match(native,/\.putLong\("id",id\)/);assert.match(native,/\.openDownloadedFile\(id\)/);
assert.match(native,/if\(!digest\.equals\(hex\.toString\(\)\)\)/);assert.match(native,/if\(!authentic\(c,file,code,signer\)\)/);
assert.match(native,/if\(!"ready"\.equals\(state\.optString\("stage"\)\)\)/);
assert.match(native,/now-last>120000L/);
assert.match(activity,/trustedHomeOrigin\(current\)/);assert.match(activity,/sona3-native-resume/);
assert.doesNotMatch(ui,/operationalConsentPanel\(true\)|خصوصية خدمات AppCore/);
assert.match(ui,/notificationSettings\.append\(privacy\)/);
assert.doesNotMatch(ui,/launch\.after\(privacy\)/);
console.log('PASS native lifecycle, integrity, origin and privacy source guards (not a physical device test)');

osState={stage:'idle'};
let c=page(),resolveCheck;
const checking=c.w.testCheck(()=>new Promise(resolve=>resolveCheck=resolve));
for(let i=0;i<10&&!resolveCheck;i++)await Promise.resolve();assert.equal(typeof resolveCheck,'function');
let dialog=c.body.children[0],status=dialog.children[2],bar=dialog.children[3];
assert.match(status.textContent,/جارٍ التحقق/);assert.equal(bar.hidden,false);assert.equal(dialog.tag,'dialog');assert.equal(dialog.open,true);
resolveCheck({state:'unavailable',legacyFallback:true});await checking;
assert.match(status.textContent,/لا توجد تحديثات/);assert.equal(bar.hidden,true);
dialog.children.at(-1).onclick();
await c.w.testCheck(async()=>({state:'unavailable',legacyFallback:false}));
dialog=c.body.children[0];assert.match(dialog.children[2].textContent,/تعذر/);assert.equal(dialog.children[4].hidden,false);dialog.children.at(-1).onclick();
await c.w.testCheck(async()=>({state:'optional',release}));
dialog=c.body.children[0];assert.equal(dialog.id,'sona3-smart-update');assert.equal(dialog.tag,'dialog');assert.equal(dialog.open,true);assert.match(dialog.children.find(n=>n.tag==='button').textContent,/تحديث الآن/);assert.ok(!c.body.children.find(n=>n.id==='sona3-update-check'&&n.isConnected));
console.log('PASS manual update dialog checking, no update, connection failure and update available');

// A stopped policy blocks stale UI and an already verified APK, without requiring another download.
osState={stage:'idle'};policyOutcome={state:'unavailable',distributionStopped:true,release};let stoppedPage=page();stoppedPage.w.testNotice({state:'optional',release});let stoppedCard=stoppedPage.body.children[0],stopButton=stoppedCard.children.find(n=>n.tag==='button');await stopButton.onclick();assert.equal(starts,1);assert.equal(cancelCount,1);assert.match(stoppedCard.children.find(n=>n.className==='sona3-update-status').textContent,/أوقفت الإدارة/);
policyOutcome={state:'optional',release};osState={...release,stage:'ready',downloaded:release.size,total:release.size};let readyPage=page();await readyPage.w.testRestore();policyOutcome={state:'unavailable',distributionStopped:true,release};await readyPage.body.children[0].children.find(n=>n.tag==='button').onclick();assert.equal(installCount,2);assert.equal(cancelCount,2);
console.log('PASS stopped distribution blocks stale download and ready installer');
