import {installationReport} from '../../dashboard/installation-contract.mjs';
// Reuse the existing AppCore anonymous installation account. Never sign in with a user's application account.
export function createInstallationReporter({db,doc,setDoc,deleteDoc,serverTimestamp,getInstallationUid,hasConsent,clock=()=>Date.now()}){
 let last=0,lastVersion=0,lastPush=null,lastConsent=null,lastTarget='',sent=false,busy=false;
 function path(uid,projectId,platform){if(!/^[A-Za-z0-9_-]{1,128}$/.test(uid||''))throw Error('Installation authentication required');return doc(db,'universalInstallations',projectId+'_'+platform,'items',uid)}
 return {
  async report(input){
   if(busy)return {state:'skipped'};
   busy=true;
   try{if(!(await hasConsent()))return {state:'skipped'};
   const value=installationReport(input),uid=await getInstallationUid(),target=uid+':'+value.projectId+'_'+value.platform;
   if(sent&&target===lastTarget&&clock()-last<3600000&&lastVersion===value.versionCode&&lastPush===value.pushEnabled&&lastConsent===value.broadcastConsent)return {state:'throttled'};
   if(!(await hasConsent())||uid!==await getInstallationUid())return {state:'skipped'};
    await setDoc(path(uid,value.projectId,value.platform),{...value,lastSeen:serverTimestamp()});last=clock();lastTarget=target;lastVersion=value.versionCode;lastPush=value.pushEnabled;lastConsent=value.broadcastConsent;sent=true;return {state:'reported'};
   }finally{busy=false}
  },
  async withdraw(projectId,platform){if(busy)throw Error('Report in progress; retry withdrawal');busy=true;try{installationReport({projectId,platform,versionCode:1});const uid=await getInstallationUid();await deleteDoc(path(uid,projectId,platform));last=0;sent=false;}finally{busy=false}}
 };
}
