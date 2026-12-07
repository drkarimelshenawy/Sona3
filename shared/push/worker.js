/* Dedicated classic Firebase Messaging worker. Generated dependencies are same-origin. */
'use strict';
importScripts('./operational-state.js','./broadcast-display.js');
const SONA3_WEB_BUILD=62021;
self.addEventListener('notificationclick',event=>{
 const id=event.notification.data?.sona3V2;
 if(!id&&!['sona3-pilot-test','sona3-notice'].includes(event.notification.tag))return;
 event.stopImmediatePropagation();event.notification.close();
 event.waitUntil((async()=>{if(id)await self.Sona3OperationalState.record('notificationsOpened',id).catch(()=>{});await self.clients.openWindow(new URL('/',self.location.origin).href);})());
});
importScripts('./firebase-app-compat.js','./firebase-messaging-compat.js','./worker-config.js');
firebase.initializeApp(self.SONA3_PUSH_OPTIONS);
const messaging=firebase.messaging();
messaging.onBackgroundMessage(async message=>{
 const d=message?.data;
 // Firebase auto-displays notification payloads in the background. Avoid a second display.
 // Data-only Sona3 V2 messages are rendered and counted by this worker.
 if(d?.appcoreNotificationId&&message.notification)return;
 try{if(await self.Sona3BroadcastDisplay.display(message,self.registration,SONA3_WEB_BUILD))return;}catch{return;}
 if(d?.type==='sona3_test')return self.Sona3BroadcastDisplay.legacy(message,self.registration,'صُنّاع الحياة','إشعار AppCore اختباري','sona3-pilot-test');
 if(d?.type==='sona3_notice'&&typeof d.title==='string'&&d.title.trim()&&d.title.length<=80&&typeof d.body==='string'&&d.body.trim()&&d.body.length<=400)
  return self.Sona3BroadcastDisplay.legacy(message,self.registration,d.title,d.body,'sona3-notice');
});
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('message',event=>{
 if(event.data?.type==='sona3-push-health'&&event.ports?.[0])
  event.ports[0].postMessage({type:'sona3-push-ready',implementation:'classic-compat-11.10.0',build:SONA3_WEB_BUILD});
});
