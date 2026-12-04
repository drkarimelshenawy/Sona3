import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../shared/appcore.js',import.meta.url),'utf8')
 .replace('  global.Sona3AppCore = Object.freeze({','  global.testNoticeBuild=noticeBuild;global.testHandleNotice=handleUpdateNotice;\n  global.Sona3AppCore = Object.freeze({')
 .replace('  function updateNotice(outcome,initial=null){','  function updateNotice(outcome,initial=null){global.testOffers.push(outcome);return;')
 .replace('  async function manualUpdateCheck(check=checkUniversalUpdate,noticeTarget=0){','  async function manualUpdateCheck(check=checkUniversalUpdate,noticeTarget=0){global.testChecks.push({noticeTarget,outcome:await check()});return;');
const w={Sona3Platform:{id:'android'},testOffers:[],testChecks:[]};
vm.runInNewContext(source,{window:w});
const installed=w.Sona3AppCore.identity.buildNumber;
let pending={versionCode:installed+1,tap:false},reconciled=[];
w.document={getElementById:()=>null,documentElement:{lang:'en'}};
w.Sona3Platform.takeUpdateNotice=async()=>{let v=pending;pending=null;return v;};
w.Sona3Platform.reconcileUpdateNotice=async(...args)=>reconciled.push(args);
const active={state:'optional',release:{versionCode:installed+1}};
for(const [input,result] of [[active,installed+1],[{...active,state:'required-online-services'},installed+1],[{...active,legacyFallback:true},0],[{...active,distributionStopped:true},0],[{state:'unavailable',release:active.release},0],[{state:'optional',release:{versionCode:installed}},0],[{},0]])assert.equal(w.testNoticeBuild(input),result);
assert.equal(await w.testHandleNotice(async()=>active),true);
assert.equal(w.testOffers.length,1);
assert.equal(await w.testHandleNotice(async()=>active),false);
pending={versionCode:installed+1,tap:true};
await w.testHandleNotice(async()=>active);
assert.equal(w.testChecks[0].noticeTarget,installed+1);
assert.equal(w.testChecks[0].outcome.release.versionCode,installed+1);
pending={versionCode:installed+1,tap:true};
await w.testHandleNotice(async()=>({...active,distributionStopped:true}));
assert.equal(w.testChecks[1].outcome.distributionStopped,true);
pending={versionCode:installed+1,tap:false};
await w.testHandleNotice(async()=>({...active,release:{versionCode:installed+2}}));
assert.equal(w.testOffers.length,1);
assert.ok(reconciled.some(([code])=>code===0));
console.log('PASS: update notice routing and fresh policy cases (mock bridge/UI)');

const receiver=readFileSync(new URL('../platform/android/app/src/main/java/com/sona3/app/UpdateNoticeV2.java',import.meta.url),'utf8');
const noticeGate=receiver.slice(receiver.indexOf('static boolean allowed('),receiver.indexOf('private static String str('));
assert.match(noticeGate,/AppCoreV2State\.broadcast\(c\)/); // native mirror of anonymous enrollment, not the old broadcast switch
assert.match(noticeGate,/PilotMessagingService\.permitted\(c\)/);
assert.match(noticeGate,/IMPORTANCE_NONE/);
assert.doesNotMatch(noticeGate,/sona3-pilot-notifications|getBoolean\("enabled"/);
console.log('PASS: Android notice keeps system/channel gates without the paired-pilot preference');
