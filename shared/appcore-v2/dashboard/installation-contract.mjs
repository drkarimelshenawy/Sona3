// Shared wire contract; no hardware IDs, personal information, push tokens or free-form logs.
import {broadcastPlatforms} from './broadcast-contract.mjs';
export const capabilities=Object.freeze(['required-update-v2','safe-web-activation-v2','notification-receipts-v2','registration-v2','remote-config-v2','broadcast-v2','version-targeting-v2']);
export const counters=Object.freeze(['updatesSucceeded','updatesFailed','notificationsReceived','notificationsOpened']);
export function installationReport({projectId,platform,versionCode,features=[],pushEnabled=false,broadcastConsent=false,metrics=null}){
 if(!broadcastPlatforms(projectId,platform).includes(platform)||platform==='all'||!Number.isSafeInteger(versionCode)||versionCode<1||versionCode>2100000000||typeof pushEnabled!=='boolean'||typeof broadcastConsent!=='boolean'||broadcastConsent&&!pushEnabled||!Array.isArray(features)||features.length>7||features.some(k=>!capabilities.includes(k))||new Set(features).size!==features.length||platform==='android'&&features.includes('safe-web-activation-v2'))throw Error('Invalid installation');
 if(metrics===null)return {schemaVersion:2,projectId,platform,versionCode,features:[...features].sort(),pushEnabled,broadcastConsent,metrics:null};
 if(!metrics||typeof metrics!=='object'||Array.isArray(metrics)||Object.keys(metrics).some(k=>!counters.includes(k)))throw Error('Invalid metrics');
 if(counters.some(k=>!Object.hasOwn(metrics,k)))throw Error('All counters required when reported');
 const values=Object.fromEntries(counters.map(k=>[k,metrics[k]]));
 if(Object.values(values).some(v=>!Number.isSafeInteger(v)||v<0||v>1000000)||values.notificationsOpened>values.notificationsReceived)throw Error('Invalid counters');
 return {schemaVersion:2,projectId,platform,versionCode,features:[...features].sort(),pushEnabled,broadcastConsent,metrics:values};
}
export function summarizeInstallations(rows,now=Date.now()){
 const valid=rows.filter(r=>{try{installationReport(r);return r.schemaVersion===2}catch{return false}});
 const reports=valid.filter(r=>r.metrics!==null);
 return {sampled:valid.length,metricsSampled:reports.length,active24h:valid.filter(r=>r.lastSeen?.toMillis?.()>now-86400000).length,
 pushEnabled:valid.filter(r=>r.pushEnabled).length,versions:Object.entries(valid.reduce((v,r)=>(v[r.versionCode]=(v[r.versionCode]||0)+1,v),{})).map(([code,count])=>({code:Number(code),count})).sort((a,b)=>b.code-a.code),
 metrics:reports.length?Object.fromEntries(counters.map(k=>[k,reports.reduce((n,r)=>n+r.metrics[k],0)])):null};
}
