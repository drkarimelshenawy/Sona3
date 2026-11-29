import {readPushConfig} from './config.mjs';
import {initializeApp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import {getMessaging,onBackgroundMessage} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-messaging-sw.js';

self.addEventListener('notificationclick',event=>{
 if(event.notification.tag!=='sona3-pilot-test')return;
 event.notification.close();
 event.waitUntil(self.clients.openWindow(new URL('/',self.location.origin).href));
});

// This is a dedicated push-only scope, not the main offline app worker.
self.addEventListener('install',()=>self.skipWaiting());
// Subscribe during evaluation; only the fixed test notification is displayed.
let settings;
try { settings=readPushConfig(); } catch (_) {}
if(settings)onBackgroundMessage(getMessaging(initializeApp(settings.options)),message=>{
 if(message?.data?.type!=='sona3_test')return;
 return self.registration.showNotification('صُنّاع الحياة',{
  body:'إشعار AppCore اختباري',icon:'/assets/icons/icon-192.png',tag:'sona3-pilot-test',renotify:false
 });
});
