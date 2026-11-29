/* Dedicated classic Firebase Messaging worker. Generated dependencies are same-origin. */
'use strict';
self.addEventListener('notificationclick',event=>{
 if(event.notification.tag!=='sona3-pilot-test')return;
 event.notification.close();
 event.waitUntil(self.clients.openWindow(new URL('/',self.location.origin).href));
});
importScripts('./firebase-app-compat.js','./firebase-messaging-compat.js','./worker-config.js');
firebase.initializeApp(self.SONA3_PUSH_OPTIONS);
const messaging=firebase.messaging();
messaging.onBackgroundMessage(message=>{
 if(message?.data?.type!=='sona3_test')return;
 return self.registration.showNotification('صُنّاع الحياة',{
  body:'إشعار AppCore اختباري',icon:'/assets/icons/icon-192.png',tag:'sona3-pilot-test',renotify:false
 });
});
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('message',event=>{
 if(event.data?.type==='sona3-push-health'&&event.ports?.[0])
  event.ports[0].postMessage({type:'sona3-push-ready',implementation:'classic-compat-11.10.0'});
});
