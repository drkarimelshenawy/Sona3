// Shared classic worker/page presentation. Sona3 data-only V2 is the preferred transport.
(function(g){
 'use strict';
 const valid=d=>d?.projectId==='sona3'&&/^[a-f0-9-]{36}$/.test(d.appcoreNotificationId||'');
 g.Sona3BroadcastDisplay=Object.freeze({
  async display(message,registration,build){
   const d=message?.data;if(!valid(d))return false;
   const state=g.Sona3OperationalState,s=await state.read();
   if(!s.registration||!s.broadcast||g.Notification?.permission==='denied')return true;
   if(d.audience==='version'&&Number(d.versionCode)!==build)return true;
   if(d.audience&& !['all','version'].includes(d.audience))return true;
   const title=d.title||message.notification?.title,body=d.body||message.notification?.body;
   if(typeof title!=='string'||!title.trim()||title.length>80||typeof body!=='string'||!body.trim()||body.length>400)return true;
   const id=d.appcoreNotificationId;
   if(!await state.reserve(id))return true;
   try{await registration.showNotification(title,{body,icon:'/assets/icons/icon-192.png',tag:'sona3-v2-'+id,renotify:false,data:{sona3V2:id}});await state.record('notificationsReceived',id);}
   catch(e){await state.release(id);throw e}
   return true;
  },
  async legacy(message,registration,title,body,tag){
   const raw=message?.messageId,id=typeof raw==='string'&&/^[A-Za-z0-9:._%-]{1,180}$/.test(raw)?'legacy:'+raw:null,state=g.Sona3OperationalState;
   if(id&&!await state.reserve(id))return;
   try{await registration.showNotification(title,{body,icon:'/assets/icons/icon-192.png',tag:id?'sona3-v2-'+id:tag,renotify:false,data:id?{sona3V2:id}:undefined});if(id)await state.record('notificationsReceived',id);}
   catch(e){if(id)await state.release(id);throw e}
  }
 });
})(globalThis);
