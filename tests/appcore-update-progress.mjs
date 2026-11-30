import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
// Actual bridge event receiver: progress must not resolve the pending promise.
let sent=[];
const bridge={postMessage(raw){sent.push(JSON.parse(raw));}};
const cache=new Map(),storage={getItem:k=>cache.get(k)??null,setItem:(k,v)=>cache.set(k,v),removeItem:k=>cache.delete(k)};
const window={Sona3Native:bridge,__sona3NativeStart:{session:null,pairing:null,online:true},localStorage:storage,setTimeout,clearTimeout};
const document={addEventListener(){}};
vm.runInNewContext(read('shared/platform.js'),{window,document});
let events=[],completed=false;
const pending=window.Sona3Platform.verifyUpdate({code:62010},v=>events.push(JSON.parse(JSON.stringify(v)))).then(()=>{completed=true;});
const id=sent.at(-1).id;
const deliver=value=>bridge.onmessage({data:JSON.stringify({id,...value})});
deliver({progress:true,stage:'connecting',downloaded:0,total:400});
deliver({progress:true,stage:'downloading',downloaded:160,total:400});
deliver({progress:true,stage:'downloading',downloaded:500,total:400}); // malformed
deliver({progress:true,stage:'hash',downloaded:400,total:400});
await Promise.resolve();assert.equal(completed,false);assert.equal(events.length,3);assert.equal(events[1].downloaded,160);assert.equal(events[2].stage,'hash');
deliver({ok:true,value:'installer_opened'});await pending;assert.equal(completed,true);
const failure=window.Sona3Platform.verifyUpdate({code:62010},()=>{});const failedId=sent.at(-1).id;
bridge.onmessage({data:JSON.stringify({id:failedId,ok:false,code:'network_timeout'})});await assert.rejects(failure,e=>e.code==='network_timeout');
const cancel=window.Sona3Platform.cancelUpdate();bridge.onmessage({data:JSON.stringify({id:sent.at(-1).id,ok:true})});await cancel;
assert.equal(sent.at(-1).op,'cancel-update');
console.log('PASS real bridge progress, malformed events, final response, errors and cancel');

// Exercise the actual update UI with minimal DOM and a mocked native bridge.
class Node{
 constructor(tag){this.tag=tag;this.children=[];this.hidden=false;this.disabled=false;this.textContent='';}
 append(...items){this.children.push(...items);} prepend(...items){this.children.unshift(...items);}
 setAttribute(){} removeAttribute(key){delete this[key];} remove(){this.removed=true;}
}
let nativeResolve,nativeProgress,now=0;
const body=new Node('body');
const uiWindow={Sona3Platform:{id:'android',verifyUpdate:(release,cb)=>{nativeProgress=cb;return new Promise(resolve=>nativeResolve=resolve)},cancelUpdate:async()=>{}},localStorage:storage,fetch:async()=>{},performance:{now:()=>now}};
const source=read('shared/appcore.js').replace('  global.Sona3AppCore = Object.freeze({','  global.testNotice=updateNotice;\n  global.Sona3AppCore = Object.freeze({');
vm.runInNewContext(source,{window:uiWindow,AbortController,setTimeout,clearTimeout});
uiWindow.document={body,documentElement:{lang:'ar'},getElementById:()=>null,createElement:tag=>new Node(tag)};
uiWindow.testNotice({state:'optional',release:{versionCode:62011,versionName:'6.2.10',size:4194304}});
const notice=body.children[0],meter=notice.children.find(n=>n.tag==='progress'),figures=notice.children.find(n=>n.className==='sona3-update-figures'),status=notice.children.find(n=>n.className==='sona3-update-status'),buttons=notice.children.filter(n=>n.tag==='button');
const operation=buttons[0].onclick();assert.equal(meter.hidden,false);assert.equal(meter.value,0);assert.match(figures.textContent,/0%/);assert.equal(buttons[1].disabled,true);
now=1000;nativeProgress({stage:'downloading',downloaded:1048576,total:4194304});assert.equal(meter.value,25);assert.match(figures.textContent,/1.00 \/ 4.00 MB/);
nativeProgress({stage:'retrying',downloaded:1048576,total:4194304});assert.match(status.textContent,/استئناف/);
nativeProgress({stage:'hash',downloaded:4194304,total:4194304});assert.equal(meter.value,100);assert.match(status.textContent,/SHA-256/);
nativeProgress({stage:'signature',downloaded:4194304,total:4194304});assert.match(status.textContent,/التوقيع/);
nativeProgress({stage:'ready',downloaded:4194304,total:4194304});
nativeResolve('installer_opened');await operation;assert.match(status.textContent,/فتح المثبّت/);assert.equal(meter.hidden,false);assert.equal(buttons[1].disabled,false);
assert.equal(JSON.parse(storage.getItem('sona3:android-update-receipt')).versionCode,62011);
console.log('PASS actual UI initial 0%, byte-based 25%, retry, hash, signature, installer and receipt');
const native=read('platform/android/app/src/main/java/com/sona3/app/VerifiedPilotApk.java');
assert.match(native,/private static void progress\(Activity activity[\s\S]*?activity\.runOnUiThread\(/);
assert.match(native,/setRequestProperty\("Range"/);assert.match(native,/Content-Range/);assert.match(native,/if\(!hash\(file\)\.equals\(expected\)\)/);
console.log('PASS native source guard: main-thread events, bounded range and whole-file digest');

 // Deterministic watchdog: no native events or repeated identical events must fail,
 // real byte/phase changes extend the deadline, and late replies must be ignored.
 let time=0,seq=0,scheduled=new Map(),messages=[];
 const tick=ms=>{const end=time+ms;while(true){const next=[...scheduled].filter(([,v])=>v.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!next)break;scheduled.delete(next[0]);time=next[1].at;next[1].fn();}time=end;};
 const fakeBridge={postMessage(raw){messages.push(JSON.parse(raw));}};
 const fakeWindow={Sona3Native:fakeBridge,__sona3NativeStart:{session:null,pairing:null,online:true},localStorage:storage,
 setTimeout(fn,ms){const id=++seq;scheduled.set(id,{fn,at:time+ms});return id;},clearTimeout(id){scheduled.delete(id);}};
 vm.runInNewContext(read('shared/platform.js'),{window:fakeWindow,document});
 const stall=fakeWindow.Sona3Platform.verifyUpdate({code:62013},()=>{});
 const failed=assert.rejects(stall,e=>e.code==='download_stalled');
 const stallId=messages.at(-1).id;
 const event=(id,value)=>fakeBridge.onmessage({data:JSON.stringify({id,...value})});
 event(stallId,{progress:true,stage:'connecting',downloaded:0,total:400});
 tick(44000);event(stallId,{progress:true,stage:'connecting',downloaded:0,total:400});
 tick(1000);await failed;assert.equal(messages.at(-1).op,'cancel-update');
 event(messages.at(-1).id,{ok:true});event(stallId,{ok:true,value:'installer_opened'});
 const live=fakeWindow.Sona3Platform.verifyUpdate({code:62013},()=>{});
 const liveId=messages.at(-1).id;
 tick(44000);event(liveId,{progress:true,stage:'downloading',downloaded:160,total:400});
 tick(44000);event(liveId,{progress:true,stage:'downloading',downloaded:400,total:400});
 event(liveId,{ok:true,value:'installer_opened'});await live;
 assert.equal(scheduled.size,0);
 assert.match(native,/network_dns/);assert.match(native,/network_tls/);
 console.log('PASS idle watchdog: duplicate zero, cancellation, late replies and genuine progress');
