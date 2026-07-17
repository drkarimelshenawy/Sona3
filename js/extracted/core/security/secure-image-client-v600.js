/* Sona3 V600 — private R2 image URL client with short-lived signatures. */
(function(){
  "use strict";
  if(window.SONA3_SECURE_IMAGES) return;
  var CONFIG = window.SONA3_CONFIG || {};
  var BASE = String(CONFIG.r2WorkerUrl || "").replace(/\/+$/,"");
  var cache = new Map();
  function session(){
    try{return JSON.parse(localStorage.getItem("sona3_v067_supabase_session") || "null");}catch(_){return null;}
  }
  function token(){var s=session(); return s && s.access_token || "";}
  function direct(key){return BASE + "/image/" + encodeURIComponent(String(key || ""));}
  function valid(entry){return entry && entry.url && Number(entry.expires || 0)*1000 > Date.now()+30000;}
  async function signBatch(keys){
    keys = Array.from(new Set((keys || []).map(String).filter(Boolean)));
    if(!keys.length) return {};
    var out = {}, missing=[];
    keys.forEach(function(key){var c=cache.get(key); if(valid(c)) out[key]=c.url; else missing.push(key);});
    if(!missing.length) return out;
    var access = token();
    if(!access || !BASE){ missing.forEach(function(key){out[key]=direct(key);}); return out; }
    try{
      var response = await fetch(BASE + "/sign-batch", {method:"POST",headers:{Authorization:"Bearer "+access,"Content-Type":"application/json"},body:JSON.stringify({keys:missing}),cache:"no-store"});
      var data = await response.json().catch(function(){return {};});
      if(!response.ok || !data.ok) throw new Error(data.error || "تعذر توقيع روابط الصور");
      Object.keys(data.urls || {}).forEach(function(key){
        var value=data.urls[key]; var entry=typeof value === "string" ? {url:value,expires:data.expires || 0} : value;
        cache.set(key,entry); out[key]=entry.url;
      });
      missing.forEach(function(key){ if(!out[key] && CONFIG.allowUnsignedImageFallback === true) out[key]=direct(key); });
      return out;
    }catch(error){
      console.warn("Secure image signing unavailable", error && error.message || error);
      if(CONFIG.allowUnsignedImageFallback === true) missing.forEach(function(key){out[key]=direct(key);});
      return out;
    }
  }
  async function urlFor(key){var map=await signBatch([key]); return map[String(key)] || "";}
  function clear(){cache.clear();}
  document.addEventListener("sona3:session-cleared",clear);
  window.SONA3_SECURE_IMAGES = Object.freeze({signBatch:signBatch,urlFor:urlFor,directUrl:direct,clear:clear});
})();
