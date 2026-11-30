// Dedicated anonymous Firebase installation; never use Supabase identity/session data.
import {readInstallationConfig} from './config.mjs';
import {initializeApp,getApps} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import {initializeAuth,indexedDBLocalPersistence,signInAnonymously} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
let authPromise;
export async function installationAuth(){
 if(!authPromise)authPromise=(async()=>{
  const {options}=readInstallationConfig();
  const app=getApps().find(a=>a.name==='sona3-installation')??initializeApp(options,'sona3-installation');
  const auth=initializeAuth(app,{persistence:indexedDBLocalPersistence});
  await auth.authStateReady();
  const user=auth.currentUser??(await signInAnonymously(auth)).user;
  if(!user.isAnonymous)throw Error('Wrong installation auth');
  return user;
 })().catch(e=>{authPromise=null;throw e});
 return authPromise;
}
export async function registerInstallation({platform,versionCode,pushToken}){
 if(!['web','android'].includes(platform)||!Number.isSafeInteger(versionCode)||versionCode<62000||
  (pushToken!==undefined&&(typeof pushToken!=='string'||pushToken.length<20||pushToken.length>4096)))throw Error('Invalid installation');
 const user=await installationAuth(),uid=user.uid;
 if(!/^[A-Za-z0-9_-]{1,128}$/.test(uid))throw Error('Invalid installation identity');
 const token=await user.getIdToken();
 const fields={platform:{stringValue:platform},versionCode:{integerValue:String(versionCode)}};
 if(pushToken!==undefined)fields.pushToken={stringValue:pushToken};
 const name='projects/appcore-2026/databases/(default)/documents/sona3Installations/'+uid;
 const response=await fetch('https://firestore.googleapis.com/v1/projects/appcore-2026/databases/(default)/documents:commit',{
  method:'POST',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(10000),headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
  body:JSON.stringify({writes:[{update:{name,fields},updateMask:{fieldPaths:Object.keys(fields)},updateTransforms:[{fieldPath:'lastSeen',setToServerValue:'REQUEST_TIME'}]}]})
 });
 if(!response.ok){await response.body?.cancel();throw Error('Installation registration not accepted');}
 if(!(await response.json()).commitTime)throw Error('Registration not confirmed');
 return uid;
}

export async function withdrawLegacyInstallation(){
 const user=await installationAuth(),token=await user.getIdToken();
 const url='https://firestore.googleapis.com/v1/projects/appcore-2026/databases/(default)/documents/sona3Installations/'+user.uid;
 const r=await fetch(url,{method:'DELETE',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(10000),headers:{Authorization:'Bearer '+token}});
 if(!r.ok&&r.status!==404)throw Error('Legacy withdrawal unconfirmed');
}
