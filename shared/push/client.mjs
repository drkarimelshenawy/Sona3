import {readPushConfig} from './config.mjs';
import {initializeApp,getApps} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import {getMessaging,getToken,deleteToken,onMessage,isSupported} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-messaging.js';
let messaging;
let boot;
const fail=code=>Object.assign(Error(code),{code});
function waitForActive(registration){
 if(registration.active?.state==='activated')return Promise.resolve(registration);
 return new Promise((resolve,reject)=>{
  let worker;const finish=(error)=>{clearTimeout(timer);registration.removeEventListener('updatefound',observe);worker?.removeEventListener('statechange',check);error?reject(error):resolve(registration);};
  const check=()=>{if(registration.active?.state==='activated')finish();else if(worker?.state==='redundant')finish(fail('worker-redundant'));};
  const observe=()=>{worker?.removeEventListener('statechange',check);worker=registration.installing??registration.waiting??registration.active;worker?.addEventListener('statechange',check);check();};
  const timer=setTimeout(()=>finish(fail('worker-timeout')),15000);
  registration.addEventListener('updatefound',observe);observe();
 });
}
async function setup(){
 if(!boot)boot=(async()=>{
  if(!await isSupported())throw fail('unsupported');
  const {options,vapidKey}=await readPushConfig();
  const app=getApps().find(a=>a.name==='sona3-pilot')??initializeApp(options,'sona3-pilot');
  messaging=getMessaging(app);
  let registration;try{registration=await navigator.serviceWorker.register(new URL('./worker.js',import.meta.url),{type:'module',scope:'/shared/push/',updateViaCache:'none'});}catch{throw fail('worker-redundant');}
  await waitForActive(registration);
  onMessage(messaging,message=>{
   if(message?.data?.type==='sona3_test'){
    window.dispatchEvent(new Event('sona3:pilot-notification'));
    registration.showNotification('صُنّاع الحياة',{body:'إشعار AppCore اختباري',icon:'/assets/icons/icon-192.png',tag:'sona3-pilot-test',renotify:false}).catch(()=>{});
   }
  });
  return {registration,vapidKey};
 })().catch(error=>{boot=null;throw error;});
 return boot;
}
export async function enablePush(interactive){
 if(!globalThis.Notification)throw fail('unsupported');
 const permission=interactive&&Notification.permission!=='granted'?await Notification.requestPermission():Notification.permission;
 if(permission!=='granted')throw fail('permission-denied');
 const {registration,vapidKey}=await setup();
 return getToken(messaging,{serviceWorkerRegistration:registration,vapidKey});
}
export async function disablePush(){
 await setup();
 await deleteToken(messaging);
}
