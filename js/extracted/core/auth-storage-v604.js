/* Sona3 V6.0.6 — Remember-me session policy.
 * Persists Supabase refresh tokens only when the user explicitly allows it.
 * Passwords are never stored.
 */
(function(){
  "use strict";
  if(window.SONA3_AUTH_STORAGE) return;

  const SESSION_KEY = "sona3_v067_supabase_session";
  const USER_KEY = "currentUser";
  const PREF_KEY = "sona3.rememberMe";
  const USERNAME_KEY = "sona3.rememberedUsername";
  const TAB_MARKER = "sona3.sessionActiveInTab";

  function safeGet(storage,key){ try{return storage.getItem(key);}catch(_){return null;} }
  function safeSet(storage,key,value){ try{storage.setItem(key,value);}catch(_){} }
  function safeRemove(storage,key){ try{storage.removeItem(key);}catch(_){} }
  function rememberEnabled(){
    const raw=safeGet(localStorage,PREF_KEY);
    return raw===null ? true : raw==="true";
  }
  function clearAuthData(){
    if (window.Sona3Platform?.sessionStorage) window.Sona3Platform.sessionStorage.remove(); else localStorage.removeItem("sona3_v067_supabase_session");
    safeRemove(localStorage,USER_KEY);
    safeRemove(sessionStorage,TAB_MARKER);
  }
  function prepareStartup(){
    if(!rememberEnabled() && safeGet(sessionStorage,TAB_MARKER)!=="1") clearAuthData();
  }
  function setRemember(enabled,username){
    const yes=enabled===true;
    safeSet(localStorage,PREF_KEY,yes ? "true" : "false");
    if(yes && String(username||"").trim()) safeSet(localStorage,USERNAME_KEY,String(username).trim());
    if(!yes) safeRemove(localStorage,USERNAME_KEY);
    if(!yes) safeSet(sessionStorage,TAB_MARKER,"1");
  }
  function afterSessionSaved(){
    if(!rememberEnabled()) safeSet(sessionStorage,TAB_MARKER,"1");
  }
  function onSessionCleared(){ safeRemove(sessionStorage,TAB_MARKER); }
  function populateLogin(){
    const checkbox=document.getElementById("loginRememberMe");
    const username=document.getElementById("loginUsername");
    const enabled=rememberEnabled();
    if(checkbox) checkbox.checked=enabled;
    const remembered=safeGet(localStorage,USERNAME_KEY)||"";
    if(username && enabled && !username.value && remembered) username.value=remembered;
  }

  prepareStartup();
  window.SONA3_AUTH_STORAGE=Object.freeze({
    sessionKey:SESSION_KEY,
    rememberEnabled,
    prepareStartup,
    setRemember,
    afterSessionSaved,
    onSessionCleared,
    clearAuthData,
    populateLogin
  });
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",populateLogin,{once:true});
  else populateLogin();
})();
