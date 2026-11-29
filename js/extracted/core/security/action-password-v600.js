/* Sona3 V600 — verifies operation passwords server-side; hashes are never sent to normal users. */
(function(){
  "use strict";
  if(window.__SONA3_ACTION_PASSWORD_V600__) return;
  window.__SONA3_ACTION_PASSWORD_V600__=true;
  var CONFIG=window.SONA3_CONFIG||{},SESSION_KEY="sona3_v067_supabase_session";
  function token(){try{return (JSON.parse((window.Sona3Platform?.sessionStorage ? window.Sona3Platform.sessionStorage.get() : localStorage.getItem("sona3_v067_supabase_session"))||"null")||{}).access_token||"";}catch(_){return "";}}
  async function verify(action,candidate){
    var access=token();if(!access)throw new Error("انتهت جلسة الدخول");
    var response=await fetch(CONFIG.supabaseUrl+"/rest/v1/rpc/verify_action_password",{method:"POST",headers:{apikey:CONFIG.supabaseAnonKey,Authorization:"Bearer "+access,"Content-Type":"application/json"},body:JSON.stringify({requested_action:action,candidate:candidate}),cache:"no-store"});
    var text=await response.text(),data=null;
    try{data=text?JSON.parse(text):null;}catch(_){data=null;}
    if(!response.ok){
      var message=data&&(data.message||data.error||data.details)||"تعذر التحقق من باسورد العملية";
      throw new Error(message);
    }
    return data===true;
  }
  window.requireActionPassword=function(action,title,note,onSuccess){
    if((typeof window.isPasswordEnabled==="function"&&!window.isPasswordEnabled(action))||(typeof window.userBypassesPassword==="function"&&window.userBypassesPassword(action))){if(typeof onSuccess==="function")onSuccess();return;}
    passwordCallback={action:String(action||""),onSuccess:onSuccess,serverVerify:true};
    var titleEl=document.getElementById("passwordTitle"),noteEl=document.getElementById("passwordNote"),input=document.getElementById("passwordInput"),modal=document.getElementById("passwordModal");
    if(titleEl)titleEl.textContent=title||"إدخال الباسورد";if(noteEl)noteEl.textContent=note||"اكتب الباسورد للمتابعة";if(input)input.value="";if(modal)modal.style.display="flex";setTimeout(function(){if(input)input.focus();},100);
  };
  window.confirmPasswordModal=async function(){
    var input=document.getElementById("passwordInput"),value=String(input&&input.value||"").trim();
    if(!passwordCallback){if(typeof window.closePasswordModal==="function")window.closePasswordModal();return;}
    if(!passwordCallback.serverVerify){
      if(typeof window.sona3VerifyInternalPassword==="function"&&window.sona3VerifyInternalPassword(value,passwordCallback.correctPassword)){var cb=passwordCallback.onSuccess;window.closePasswordModal();if(typeof cb==="function")cb();}else{if(typeof window.showToast==="function")window.showToast("الباسورد غير صحيح ❌","error");if(input){input.value="";input.focus();}}return;
    }
    try{
      if(input)input.disabled=true;
      var ok=await verify(passwordCallback.action,value);
      if(ok){var success=passwordCallback.onSuccess;window.closePasswordModal();if(typeof success==="function")success();}
      else{if(typeof window.showToast==="function")window.showToast("الباسورد غير صحيح ❌","error");if(input){input.value="";input.focus();}}
    }catch(error){if(window.SONA3_ERROR_MANAGER)window.SONA3_ERROR_MANAGER.report(error,"action-password");else if(typeof window.showToast==="function")window.showToast(error.message||"تعذر التحقق","error");}
    finally{if(input)input.disabled=false;}
  };
  try{requireActionPassword=window.requireActionPassword;confirmPasswordModal=window.confirmPasswordModal;}catch(_){}
})();
