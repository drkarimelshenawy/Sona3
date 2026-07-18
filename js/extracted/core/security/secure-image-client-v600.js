/* Sona3 V6.1.7 — private R2 image client: signed URLs only, memory only. */
(function(){
  "use strict";
  if(window.SONA3_SECURE_IMAGES) return;
  var CONFIG = window.SONA3_CONFIG || {};
  var BASE = String(CONFIG.r2WorkerUrl || "").replace(/\/+$/, "");
  var cache = new Map();
  function session(){ try{return JSON.parse(localStorage.getItem("sona3_v067_supabase_session") || "null");}catch(_){return null;} }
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
    try{
      var response=await fetch(BASE+"/sign-batch",{method:"POST",headers:{Authorization:"Bearer "+access,"Content-Type":"application/json"},body:JSON.stringify({keys:missing}),cache:"no-store"});
      var data=await response.json().catch(function(){return {};});
      if(!response.ok || !data || data.ok===false) return out;
      Object.keys(data.urls||{}).forEach(function(key){
        var entry=cleanEntry(data.urls[key],data.expires);
        if(valid(entry)){cache.set(key,entry);out[key]=entry.url;}
      });
      return out;
    }catch(_){ return out; }
  }
  async function urlFor(key){var map=await signBatch([key]);return map[String(key)]||"";}
  async function refreshUrlFor(key){cache.delete(String(key));return urlFor(key);}
  function clear(){cache.clear();}
  document.addEventListener("sona3:session-cleared",clear);
  window.SONA3_SECURE_IMAGES=Object.freeze({signBatch:signBatch,urlFor:urlFor,refreshUrlFor:refreshUrlFor,clear:clear});
})();
