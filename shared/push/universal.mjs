import './operational-state.js';
import {installationAuth,registerInstallation,withdrawLegacyInstallation} from './installation.mjs';
import {readInstallationConfig} from './config.mjs';
import {createInstallationReporter} from '../appcore-v2/sdk/web/installation-v2.mjs';
import {capabilities,counters,installationReport} from '../appcore-v2/dashboard/installation-contract.mjs';
import {getApps} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import {getFirestore,doc,setDoc,deleteDoc,getDoc,serverTimestamp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
const state=globalThis.Sona3OperationalState;
let reporter,db,pending,lastTry=0,consentWork=Promise.resolve();
const getUid=async()=>(await installationAuth()).uid;
async function setup(){
 await installationAuth();
 if(!db){readInstallationConfig();db=getFirestore(getApps().find(a=>a.name==='sona3-installation'));}
 if(!reporter)reporter=createInstallationReporter({db,doc,setDoc,deleteDoc,serverTimestamp,getInstallationUid:getUid,hasConsent:async()=> (await state.read()).registration});
}
async function sync(identity,{pairedPush,disablePaired,interactive=false,force=false}={}){
 if(pending)return pending;
 if(!force&&Date.now()-lastTry<60000)return;
 lastTry=Date.now();
 pending=(async()=>{
  let s=await state.read(),platform=identity.platform,native=globalThis.Sona3Platform;
  if(platform==='android')await native.operationalConsent?.(s.registration&&s.metricsConsent,s.registration&&s.broadcast);
  if(s.withdrawPending){
   let revokeOK=true;
   try{if(platform==='android')await native.broadcastTopics?.(false);else await (await import('./client.mjs')).disablePush();}catch{revokeOK=false}
   try{await disablePaired?.();}catch{revokeOK=false}
   try{await setup();await reporter.withdraw('sona3',platform);await withdrawLegacyInstallation();}catch{revokeOK=false}
   if(revokeOK){await state.clearWithdrawal();await state.setLegacyProof(null);}
   else return {state:'withdrawal-pending'};
   s=await state.read();
  }
  if(!s.registration)return {state:'consent-required'};
  await setup();
  // Create the installation before any permission or FCM token request.
  const uid=await getUid(),ref=doc(db,'universalInstallations','sona3_'+platform,'items',uid);
  const existing=await getDoc(ref);
  if(!existing.exists())await reporter.report({projectId:'sona3',platform,versionCode:identity.buildNumber,features:capabilities.filter(k=>platform==='web'||k!=='safe-web-activation-v2'),pushEnabled:false,broadcastConsent:false,metrics:null});
  let token=null,pushEnabled=false,broadcastConsent=false,legacyReady=false;
  const wantsPush=platform==='android'?await native.pushPermission?.():globalThis.Notification?.permission==='granted';
  if(wantsPush||interactive){
   try{
    token=platform==='android'?await native.enablePush(interactive):await (await import('./client.mjs')).enablePush(interactive);
    pushEnabled=typeof token==='string'&&token.length>=20&&token.length<=4096;
   }catch{}
  }
  if(pushEnabled){
   try{
    const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),x=>x.toString(16).padStart(2,'0')).join('');
    const proof=s.legacyProof,uid=await getUid();
    if(proof?.uid===uid&&proof.code===identity.buildNumber&&proof.digest===digest&&Date.now()-proof.at<3600000)legacyReady=true;
    else{await registerInstallation({platform,versionCode:identity.buildNumber,pushToken:token});await state.setLegacyProof({uid,code:identity.buildNumber,digest,at:Date.now()});legacyReady=true;}
   }catch{} // legacy rules may require token or throttle; never block universal registration.
   try{await pairedPush?.(interactive);}catch{}
  }else if(s.legacyProof){
   try{await withdrawLegacyInstallation();await state.setLegacyProof(null);}catch{}
  }
  s=await state.read();if(!s.registration)return {state:'consent-required'};
  if(platform==='android'){
   try{await native.broadcastTopics?.(s.broadcast&&pushEnabled);broadcastConsent=s.broadcast&&pushEnabled;}catch{broadcastConsent=false;}
  }else broadcastConsent=s.broadcast&&pushEnabled&&legacyReady;
  const nativeMetrics=platform==='android'&&s.metricsConsent?await Promise.resolve(native.operationalMetrics?.()).catch(()=>null):null;
  let metrics=s.metricsConsent&&(s.observed||nativeMetrics?.observed)?Object.fromEntries(counters.map(k=>[k,Math.min(1000000,(s.counters?.[k]||0)+(nativeMetrics?.counters?.[k]||0))])):null;
  if(metrics&&metrics.notificationsOpened>metrics.notificationsReceived)metrics.notificationsOpened=metrics.notificationsReceived;
  const report=installationReport({projectId:'sona3',platform,versionCode:identity.buildNumber,features:capabilities.filter(k=>platform==='web'||k!=='safe-web-activation-v2'),pushEnabled,broadcastConsent,metrics});
  // Honor server cooldown across restarts too, without retrying rejected writes.
  const prior=await getDoc(doc(db,'universalInstallations','sona3_'+platform,'items',await getUid()));
  const prev=prior.data();
  if(prev&&prev.versionCode===report.versionCode&&prev.pushEnabled===report.pushEnabled&&prev.broadcastConsent===report.broadcastConsent&&Date.now()-(prev.lastSeen?.toMillis?.()||0)<3600000)return {state:'throttled'};
  return reporter.report(report);
 })().finally(()=>{pending=null});
 return pending;
}
export const readConsent=()=>state.read();
export function saveConsent(identity,value,hooks={}){
 consentWork=consentWork.catch(()=>{}).then(async()=>{
  const s=await state.consent(value);
  if(identity.platform==='android')await globalThis.Sona3Platform.operationalConsent?.(s.registration&&s.metricsConsent,s.registration&&s.broadcast).catch(()=>{});
  if(pending)await pending.catch(()=>{});
  return sync(identity,{...hooks,force:true});
 });return consentWork;
}
export const reportOperational=sync;
export const recordOperational=(kind,id)=>state.record(kind,id);
