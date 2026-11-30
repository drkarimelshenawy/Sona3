import './operational-state.js';
import './broadcast-display.js';
import {readPushConfig} from './config.mjs';
import {initializeApp,getApps} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import {getMessaging,getToken,deleteToken,onMessage,isSupported} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-messaging.js';
const currentBuild=()=>globalThis.Sona3AppCore?.identity?.buildNumber;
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
async function verifyPushWorker(registration){
 const deadline=Date.now()+20000;
 while(Date.now()<deadline){
  const worker=registration.active;
  if(worker?.state==='activated'){
   const ready=await new Promise(resolve=>{
    const channel=new MessageChannel();
    const finish=value=>{clearTimeout(timer);channel.port1.close();resolve(value);};
    const timer=setTimeout(()=>finish(false),1200);
    channel.port1.onmessage=e=>finish(e.data?.type==='sona3-push-ready'&&e.data?.implementation==='classic-compat-11.10.0'&&Number.isSafeInteger(currentBuild())&&e.data?.build===currentBuild());
    try{worker.postMessage({type:'sona3-push-health'},[channel.port2]);}catch{finish(false);}
   });
   if(ready)return;
  }
  await new Promise(resolve=>setTimeout(resolve,250));
 }
 throw fail('worker-init-unconfirmed');
}
async function setup(){
 if(!boot)boot=(async()=>{
  if(!await isSupported())throw fail('unsupported');
  const {options,vapidKey}=await readPushConfig();
  const app=getApps().find(a=>a.name==='sona3-pilot')??initializeApp(options,'sona3-pilot');
  messaging=getMessaging(app);
  let registration;try{registration=await navigator.serviceWorker.register(new URL('./worker.js',import.meta.url),{type:'classic',scope:'/shared/push/',updateViaCache:'none'});}catch(error){throw fail(error?.name==='SecurityError'?'worker-security':'worker-registration-failed');}
  await registration.update().catch(()=>{});
  await waitForActive(registration);
  // An active old module worker is not sufficient: require the new worker's initialization receipt.
  await verifyPushWorker(registration);
  onMessage(messaging,async message=>{
   const d=message?.data;
   try{if(await globalThis.Sona3BroadcastDisplay.display(message,registration,currentBuild()))return;}catch{return}
   if(d?.type==='sona3_test'){
    window.dispatchEvent(new Event('sona3:pilot-notification'));
    globalThis.Sona3BroadcastDisplay.legacy(message,registration,'صُنّاع الحياة','إشعار AppCore اختباري','sona3-pilot-test').catch(()=>{});
   }else if(d?.type==='sona3_notice'&&typeof d.title==='string'&&d.title.trim()&&d.title.length<=80&&typeof d.body==='string'&&d.body.trim()&&d.body.length<=400){
    globalThis.Sona3BroadcastDisplay.legacy(message,registration,d.title,d.body,'sona3-notice').catch(()=>{});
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
