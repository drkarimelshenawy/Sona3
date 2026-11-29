/* Sona3 V6.1.7 — private R2 image client: signed URLs only, memory only. */
(function(){
  "use strict";
  if(window.SONA3_SECURE_IMAGES) return;
  var CONFIG = window.SONA3_CONFIG || {};
  var BASE = String(CONFIG.r2WorkerUrl || "").replace(/\/+$/, "");
  var cache = new Map();
  var IMAGE_SIGN_TIMEOUT_MS = Math.max(3000, Number(CONFIG.imageSignTimeoutMs) || 8000);
  function debug(stage,detail,level){
    if(window.SONA3_LOADING_DEBUG && typeof window.SONA3_LOADING_DEBUG.log === "function") return window.SONA3_LOADING_DEBUG.log("images."+stage,detail||{},level);
    try{ console[level === "error" ? "error" : level === "warn" ? "warn" : "info"]("[SONA3:IMAGES]",stage,detail||{}); }catch(_){ }
  }
  function session(){ try{return JSON.parse((window.Sona3Platform?.sessionStorage ? window.Sona3Platform.sessionStorage.get() : localStorage.getItem("sona3_v067_supabase_session")) || "null");}catch(_){return null;} }
  function token(){var s=session(); return s && s.access_token || "";}
  function epochMs(value){
    if(typeof value === "string" && !/^\d+(?:\.\d+)?$/.test(value)) { var parsed=Date.parse(value); return Number.isFinite(parsed)?parsed:0; }
    var n=Number(value)||0; return n && n < 100000000000 ? n*1000 : n;
  }
  function valid(entry){return !!(entry && typeof entry.url === "string" && /^https:\/\//i.test(entry.url) && entry.expiresAt > Date.now()+30000);}
  function cleanEntry(value, fallbackExpires){
    var raw=typeof value === "string" ? {url:value} : (value || {});
    var expires=epochMs(raw.expires || raw.expires_at || raw.expiresAt || fallbackExpires);
    // لا نخزّن رابطًا بلا انتهاء معروف؛ يعاد طلبه بدل استخدامه بلا تحقق.
    if(!expires) expires=Date.now()+Math.max(60,Number(CONFIG.imageSignedUrlTtlSeconds)||300)*1000;
    return {url:String(raw.url || ""),expiresAt:expires};
  }
  async function signBatch(keys){
    keys=Array.from(new Set((keys||[]).map(String).filter(Boolean)));
    if(!keys.length) return {};
    var out={},missing=[];
    keys.forEach(function(key){var entry=cache.get(key);if(valid(entry))out[key]=entry.url;else missing.push(key);});
    if(!missing.length) return out;
    var access=token();
    // لا يوجد /image fallback؛ عند غياب الجلسة تكون النتيجة فارغة وتعرض الواجهة Placeholder.
    if(!access || !BASE) return out;
    var controller=typeof AbortController === "function" ? new AbortController() : null;
    var timer=controller ? setTimeout(function(){controller.abort();},IMAGE_SIGN_TIMEOUT_MS) : null;
    try{
      debug("sign-batch.start",{count:missing.length,timeoutMs:IMAGE_SIGN_TIMEOUT_MS});
      var response=await fetch(BASE+"/sign-batch",{method:"POST",headers:{Authorization:"Bearer "+access,"Content-Type":"application/json"},body:JSON.stringify({keys:missing}),cache:"no-store",signal:controller ? controller.signal : undefined});
      var data=await response.json().catch(function(){return {};});
      if(!response.ok || !data || data.ok===false){
        debug("sign-batch.response-invalid",{status:response.status,count:missing.length},"warn");
        return out;
      }
      Object.keys(data.urls||{}).forEach(function(key){
        var entry=cleanEntry(data.urls[key],data.expires);
        if(valid(entry)){cache.set(key,entry);out[key]=entry.url;}
      });
      debug("sign-batch.success",{requested:missing.length,signed:Object.keys(data.urls||{}).length});
      return out;
    }catch(error){
      debug("sign-batch.failure",{count:missing.length,message:error && error.name === "AbortError" ? "timeout" : error && error.message || String(error)},"warn");
      return out;
    }finally{
      if(timer) clearTimeout(timer);
    }
  }
  async function urlFor(key){var map=await signBatch([key]);return map[String(key)]||"";}
  async function refreshUrlFor(key){cache.delete(String(key));return urlFor(key);}
  function clear(){cache.clear();}
  document.addEventListener("sona3:session-cleared",clear);
  window.SONA3_SECURE_IMAGES=Object.freeze({signBatch:signBatch,urlFor:urlFor,refreshUrlFor:refreshUrlFor,clear:clear});
})();
