/* Sona3 V600 — Developer Center secure bootstrap. Supabase session is the only authority. */
var currentUser = null;
var appSettings = {};
window.currentUser = null;
window.__SONA3_DEV_OWNER_VERIFIED__ = false;
window.__SONA3_DEV_CONTEXT__ = null;
window.AZKAR_MAIN_APP_URL = window.AZKAR_MAIN_APP_URL || '../index.html';
window.__SONA3_V510_DIRECT_DEV_EXIT__ = true;

var SOC_SESSION_KEY = 'sona3_v067_supabase_session';
const socNativeSession = window.__sona3DeveloperSession;
delete window.__sona3DeveloperSession;
var SOC_LEGACY_KEYS = ['azkar.soc.currentUser','azkar.soc.handoffUser','azkar.soc.skipLogin.enabled'];
function $(id){ return document.getElementById(id); }
function showToast(message, type, ms){
  var old=document.querySelector('.soc-toast');if(old)old.remove();
  var el=document.createElement('div');el.className='soc-toast '+(type||'');el.textContent=message||'';
  document.body.appendChild(el);setTimeout(function(){if(el.parentNode)el.remove();},ms||3500);
}
function showLoader(message){var m=$('socLoaderMask');if(m){$('socLoaderText').textContent=message||'جاري التحقق...';m.style.display='flex';}}
function hideLoader(){var m=$('socLoaderMask');if(m)m.style.display='none';}
function safeParse(value){try{return JSON.parse(value||'null');}catch(_){return null;}}
function normalizeRole(value){return String(value||'').toLowerCase().replace(/[\s-]+/g,'_').replace(/[^a-z0-9_]/g,'');}
function isSuperAdminUser(user){var r=normalizeRole(user&&(user.roleCode||user.role_code||user.role));return r==='super_admin'||r==='owner'||r==='system_owner';}
function showLogin(message){
  if($('loginScreen'))$('loginScreen').style.display='flex';
  if($('mainApp')){$('mainApp').style.display='none';$('mainApp').hidden=true;$('mainApp').inert=true;}
  if($('systemAdminCenter')){$('systemAdminCenter').hidden=true;$('systemAdminCenter').inert=true;}
  if($('loginError')){$('loginError').textContent=message||'يجب فتح مركز التشغيل من داخل المنظومة بعد تسجيل الدخول بصلاحية مالك النظام.';$('loginError').style.display='block';}
}
function formatSocUsername(user){var name=String(user&&(user.username||user.displayName)||'مستخدم');return name.length>12?'...'+name.slice(-9):name;}
function getSocUserInitial(user){var name=String(user&&(user.username||user.displayName)||'K').trim();var ch=name.replace(/^\.+/,'').charAt(0)||'K';return ch.toUpperCase?ch.toUpperCase():ch;}
function showApp(){
  if($('loginScreen'))$('loginScreen').style.display='none';
  if($('mainApp')){$('mainApp').hidden=false;$('mainApp').inert=false;$('mainApp').style.display='block';}
  if($('systemAdminCenter')){$('systemAdminCenter').hidden=false;$('systemAdminCenter').inert=false;}
  var user=currentUser||{};
  if($('socCurrentUser'))$('socCurrentUser').textContent=formatSocUsername(user);
  if($('socCurrentUserAvatar'))$('socCurrentUserAvatar').textContent=getSocUserInitial(user);
  setTimeout(function(){if(window.openSystemAdminCenter)window.openSystemAdminCenter('health');},50);
}
function clearLegacyBypass(){SOC_LEGACY_KEYS.forEach(function(key){try{localStorage.removeItem(key);}catch(_){}});}
function getSession(){
  if(socNativeSession !== undefined) return safeParse(socNativeSession);
  try{return safeParse(localStorage.getItem(SOC_SESSION_KEY));}catch(_){return null;}
}
function permission(context,key){
  var permissions=context&&context.permissions||{};
  var snake=String(key||'').replace(/[A-Z]/g,function(ch){return '_'+ch.toLowerCase();});
  return permissions[key]===true||permissions[snake]===true;
}
async function fetchCurrentContext(config,headers){
  var names=['current_app_context_v612','current_app_context_v610','current_app_context_v609','current_app_context_v607','current_app_context'];
  var lastError=null;
  for(var i=0;i<names.length;i++){
    var response=await fetch(config.supabaseUrl+'/rest/v1/rpc/'+names[i],{method:'POST',headers:headers,body:'{}',cache:'no-store'});
    var text=await response.text(),data=null;
    try{data=text?JSON.parse(text):null;}catch(_){}
    if(response.ok&&data)return {context:data,version:names[i]};
    lastError=new Error(data&&(data.message||data.error)||'تعذر التحقق من السياق');
  }
  throw lastError||new Error('تعذر التحقق من صلاحيات مركز التشغيل.');
}
async function validateOwnerSession(){
  var config=window.SONA3_CONFIG||{};
  var session=getSession();
  if(!config.supabaseUrl||!config.supabaseAnonKey||!session||!session.access_token)throw new Error('لا توجد جلسة دخول صالحة. عد إلى المنظومة وسجل الدخول أولًا.');
  var headers={apikey:config.supabaseAnonKey,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'};
  var authResponse=await fetch(config.supabaseUrl+'/auth/v1/user',{headers:headers,cache:'no-store'});
  if(!authResponse.ok)throw new Error('انتهت جلسة الدخول. سجل الدخول من المنظومة مرة أخرى.');
  var authUser=await authResponse.json();
  var contextResult=await fetchCurrentContext(config,headers);
  var context=contextResult.context;
  if(!context||!context.profile)throw new Error('تعذر التحقق من صلاحيات مركز التشغيل.');
  var profile=context.profile;
  var profileUserId=profile.user_id||profile.id||'';
  if(profileUserId&&authUser.id&&String(profileUserId)!==String(authUser.id))throw new Error('بيانات الجلسة لا تطابق حساب مركز التشغيل.');
  if(profile.is_active!==true||profile.deleted_at)throw new Error('الحساب غير مفعل.');
  if(!isSuperAdminUser(profile)||!permission(context,'canManageSystem'))throw new Error('مركز التشغيل متاح لمالك النظام فقط.');
  currentUser={id:authUser.id,username:profile.username,displayName:profile.display_name||profile.username,roleCode:profile.role_code,role:'super_admin',roleLabel:context.role_label||'مالك النظام',isActive:true,canManageSystem:true};
  window.currentUser=currentUser;
  window.__SONA3_DEV_CONTEXT__=Object.freeze({
    profile:Object.freeze(Object.assign({},profile)),
    permissions:Object.freeze(Object.assign({},context.permissions||{})),
    contextVersion:contextResult.version,
    permissionStamp:context.permission_stamp||context.permissionStamp||''
  });
  window.__SONA3_DEV_OWNER_VERIFIED__=true;
  window.dispatchEvent(new CustomEvent('sona3:developer-owner-verified',{detail:{contextVersion:contextResult.version}}));
  return currentUser;
}
async function enterDeveloperCenter(){
  showLoader('جاري التحقق من جلسة المالك والصلاحيات...');
  try{clearLegacyBypass();await validateOwnerSession();showApp();showToast('تم فتح مركز التشغيل بصلاحية موثقة','success',2800);return true;}
  catch(error){currentUser=null;window.currentUser=null;window.__SONA3_DEV_OWNER_VERIFIED__=false;window.__SONA3_DEV_CONTEXT__=null;showLogin(error&&error.message);return false;}
  finally{hideLoader();}
}
async function login(){return enterDeveloperCenter();}
function clearSocSession(){currentUser=null;window.currentUser=null;window.__SONA3_DEV_OWNER_VERIFIED__=false;window.__SONA3_DEV_CONTEXT__=null;clearLegacyBypass();}
function hasMainAppReturnMarker(){
  try{var saved=safeParse(sessionStorage.getItem('sona3.developer.return'));return !!(saved&&saved.pending);}catch(_){return false;}
}
function returnToMainApp(){
  clearSocSession();
  var completed=false;
  function fallback(){if(completed)return;completed=true;window.location.replace('/');}
  if(hasMainAppReturnMarker() && window.history && window.history.length>1){
    window.addEventListener('pagehide',function(){completed=true;},{once:true});
    setTimeout(fallback,900);
    try{window.history.back();return true;}catch(_){}
  }
  fallback();
  return true;
}
window.SONA3_EXIT_DEVELOPER_CENTER=returnToMainApp;
function logout(){return returnToMainApp();}
function doExitSystemAdminMode(){return returnToMainApp();}
function exitSystemAdminMode(){showSocConfirm('الخروج من وضع المطور','هل تريد الخروج من وضع المطور والعودة للمنظومة؟',doExitSystemAdminMode);return false;}
function confirmDeveloperLogout(){return exitSystemAdminMode();}
function showSocConfirm(title,message,onConfirm){
  var old=document.querySelector('.soc-confirm-overlay');if(old)old.remove();document.body.classList.add('soc-confirm-open');
  var overlay=document.createElement('div');overlay.className='soc-confirm-overlay';
  overlay.innerHTML='<div class="soc-confirm-dialog" role="dialog" aria-modal="true"><h3></h3><p></p><div class="soc-confirm-actions"><button type="button" class="soc-confirm-ok">خروج</button><button type="button" class="soc-confirm-cancel">إلغاء</button></div></div>';
  overlay.querySelector('h3').textContent=title||'تأكيد';overlay.querySelector('p').textContent=message||'هل تريد المتابعة؟';
  function close(){document.body.classList.remove('soc-confirm-open');if(overlay.parentNode)overlay.remove();}
  overlay.querySelector('.soc-confirm-cancel').addEventListener('click',close);overlay.querySelector('.soc-confirm-ok').addEventListener('click',function(){close();if(typeof onConfirm==='function')onConfirm();});overlay.addEventListener('click',function(e){if(e.target===overlay)close();});document.body.appendChild(overlay);
}
function activateTab(id){document.querySelectorAll('.tab-content').forEach(function(el){el.classList.remove('active');});var el=$(id);if(el)el.classList.add('active');}
function closeSidebar(){}
function mainAppUrl(){return new URL('/',window.location.origin).href;}
function openMainApp(newTab){if(newTab===false)return returnToMainApp();window.open(mainAppUrl(),'_blank','noopener');return true;}

window.addEventListener('DOMContentLoaded',function(){
  clearLegacyBypass();
  if($('loginBtn'))$('loginBtn').addEventListener('click',enterDeveloperCenter);
  if($('returnToMainBtn'))$('returnToMainBtn').addEventListener('click',function(){openMainApp(false);});
  enterDeveloperCenter();
});
window.isSocSkipLoginEnabled=function(){return false;};
window.setSocSkipLoginEnabled=function(){return false;};
