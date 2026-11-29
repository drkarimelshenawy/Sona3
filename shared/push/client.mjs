import {readPushConfig} from './config.mjs';
import {initializeApp,getApps} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import {getMessaging,getToken,deleteToken,onMessage,isSupported} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-messaging.js';
let messaging;
let boot;
async function setup(){
 if(!boot)boot=(async()=>{
  if(!await isSupported())throw Error('Messaging unavailable');
  const {options,vapidKey}=await readPushConfig();
  const app=getApps().find(a=>a.name==='sona3-pilot')??initializeApp(options,'sona3-pilot');
  messaging=getMessaging(app);
  const registration=await navigator.serviceWorker.register(new URL('./worker.js',import.meta.url),{type:'module'});
  onMessage(messaging,message=>{
   if(message?.data?.type==='sona3_test')window.dispatchEvent(new Event('sona3:pilot-notification'));
  });
  return {registration,vapidKey};
 })().catch(error=>{boot=null;throw error;});
 return boot;
}
export async function enablePush(interactive){
 if(!globalThis.Notification)throw Error('Notifications unavailable');
 const permission=interactive&&Notification.permission!=='granted'?await Notification.requestPermission():Notification.permission;
 if(permission!=='granted')throw Error('Notifications not allowed');
 const {registration,vapidKey}=await setup();
 return getToken(messaging,{serviceWorkerRegistration:registration,vapidKey});
}
export async function disablePush(){
 await setup();
 await deleteToken(messaging);
}
