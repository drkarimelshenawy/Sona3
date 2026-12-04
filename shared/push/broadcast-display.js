// Shared classic worker/page presentation. Sona3 data-only V2 is the preferred transport.
(function(g){
 'use strict';
 const valid=d=>d?.projectId==='sona3'&&/^[a-f0-9-]{36}$/.test(d.appcoreNotificationId||'');
 async function permitted(registration){
  const permission=g.Notification?.permission;
  if(permission!==undefined)return permission==='granted';
  // Some worker environments expose the permission only through their PushManager.
  try{return await registration.pushManager?.permissionState({userVisibleOnly:true})==='granted';}catch{return false;}
 }
 g.Sona3BroadcastDisplay=Object.freeze({
  async display(message,registration,build){
   const d=message?.data;if(!valid(d))return false;
   const state=g.Sona3OperationalState,s=await state.read();
   if(!s.registration||s.withdrawPending||!await permitted(registration))return true;
   if(d.type!=='appcore_broadcast_v2'||!((d.audience==='all'&&d.versionCode==='0')||(d.audience==='version'&&d.versionCode===String(build))))return true;
   const title=d.title||message.notification?.title,body=d.body||message.notification?.body;
   if(typeof title!=='string'||!title.trim()||title.length>80||typeof body!=='string'||!body.trim()||body.length>400)return true;
   const id=d.appcoreNotificationId;
   if(!await state.reserve(id))return true;
   try{await registration.showNotification(title,{body,icon:'/assets/icons/icon-192.png',tag:'sona3-v2-'+id,renotify:false,data:{sona3V2:id}});await state.record('notificationsReceived',id);}
   catch(e){await state.release(id);throw e}
   return true;
  },
  async legacy(message,registration,title,body,tag){
   if(!await permitted(registration))return;
   const raw=message?.messageId,id=typeof raw==='string'&&/^[A-Za-z0-9:._%-]{1,180}$/.test(raw)?'legacy:'+raw:null,state=g.Sona3OperationalState;
   let tracked=id;
   if(id)try{if(!await state.reserve(id))return;}catch{tracked=null;}
   try{await registration.showNotification(title,{body,icon:'/assets/icons/icon-192.png',tag:tracked?'sona3-v2-'+tracked:tag,renotify:false,data:tracked?{sona3V2:tracked}:undefined});if(tracked)await state.record('notificationsReceived',tracked).catch(()=>{});}
   catch(e){if(tracked)await state.release(tracked).catch(()=>{});throw e}
  }
 });
})(globalThis);
