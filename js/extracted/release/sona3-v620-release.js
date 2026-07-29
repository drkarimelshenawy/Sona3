/* Sona3 v6.2.0 — single runtime owner for the application version. */
(function sona3V620VersionOwner(){
  "use strict";
  if(window.__SONA3_V620_VERSION_OWNER__) return;
  window.__SONA3_V620_VERSION_OWNER__ = true;

  var DEFAULT_VERSION = "v6.2.0";
  var BUILD = "v620-20260730-release";
  var applying = false;
  var currentVersion = DEFAULT_VERSION;

  function safe(fn, fallback){ try{return fn();}catch(_){return fallback;} }
  function normalize(value){
    var text = String(value == null ? "" : value).trim().replace(/^الإصدار\s*/i, "");
    if(!text) return "";
    if(!/^v/i.test(text)) text = "v" + text;
    return /^v\d+\.\d+\.\d+$/.test(text) ? text.toLowerCase() : "";
  }
  function tuple(value){
    var clean = normalize(value);
    if(!clean) return null;
    return clean.slice(1).split(".").map(function(part){ return Number(part) || 0; });
  }
  function compare(a,b){
    var left=tuple(a), right=tuple(b);
    if(!left || !right) return 0;
    for(var i=0;i<3;i++){
      if(left[i] > right[i]) return 1;
      if(left[i] < right[i]) return -1;
    }
    return 0;
  }
  function validate(value){
    var version = normalize(value);
    if(!version) return {valid:false, version:"", error:"اكتب رقم الإصدار بالصيغة v6.2.0"};
    if(compare(version, DEFAULT_VERSION) < 0){
      return {valid:false, version:version, error:"رقم الإصدار لا يمكن أن يكون أقل من " + DEFAULT_VERSION};
    }
    return {valid:true, version:version, error:""};
  }
  function candidates(){
    var settings = safe(function(){ return window.appSettings || (typeof appSettings!=="undefined" ? appSettings : null) || {}; }, {}) || {};
    return [
      settings["identity.versionLabel"], settings.appVersion,
      safe(function(){return localStorage.getItem("sona3.runtime.version");},""),
      window.__SONA3_RUNTIME_VERSION__, window.__SONA3_APP_VERSION__,
      window.SONA3_CONFIG && window.SONA3_CONFIG.appVersion,
      DEFAULT_VERSION
    ];
  }
  function resolve(){
    var best=DEFAULT_VERSION;
    candidates().forEach(function(value){
      var clean=normalize(value);
      if(clean && compare(clean,DEFAULT_VERSION)>=0 && compare(clean,best)>0) best=clean;
    });
    currentVersion=best;
    return best;
  }
  function get(){ return resolve(); }
  function label(value){ return "الإصدار " + (normalize(value) || get()); }
  function updateInputs(version){
    var design=document.getElementById("designAppVersion");
    if(design && document.activeElement!==design){ design.value=version; design.placeholder="مثال: "+version; }
    document.querySelectorAll('[name="versionLabel"]').forEach(function(input){
      if(document.activeElement!==input) input.value=version;
    });
  }
  function updateLabels(version){
    var full=label(version);
    document.querySelectorAll("#loginVersionBadge,#sidebarVersionBadge,.dt-version-footer,[data-version-format=label]").forEach(function(node){node.textContent=full;});
    var chip=document.getElementById("homeVersionChip"); if(chip) chip.textContent=version;
    document.querySelectorAll("[data-app-version],[data-sona3-version]").forEach(function(node){node.textContent=version;});
    updateInputs(version);
    return version;
  }
  function optionsFrom(value){
    if(value===true) return {persist:true};
    if(value===false) return {persist:false};
    return value && typeof value==="object" ? value : {};
  }
  function apply(value, rawOptions){
    var options=optionsFrom(rawOptions);
    var requested=normalize(value);
    var checked=requested ? validate(requested) : {valid:true,version:get(),error:""};
    var version=checked.valid ? checked.version : get();
    if(applying){ currentVersion=version; return version; }
    applying=true;
    try{
      currentVersion=version;
      window.__SONA3_APP_VERSION__=version;
      window.__SONA3_RUNTIME_VERSION__=version;
      window.__SONA3_APP_VERSION_LABEL__=label(version);
      window.__SONA3_BUILD_TAG__=BUILD;
      if(window.SONA3_CONFIG){window.SONA3_CONFIG.appVersion=version;window.SONA3_CONFIG.releaseCode=BUILD;}
      safe(function(){
        window.appSettings=Object.assign(window.appSettings||{}, {appVersion:version,"identity.versionLabel":version});
        if(typeof appSettings!=="undefined") appSettings=Object.assign(appSettings||{}, {appVersion:version,"identity.versionLabel":version});
      });
      if(options.persist!==false) safe(function(){localStorage.setItem("sona3.runtime.version",version);});
      updateLabels(version);
      if(options.emit!==false){
        document.dispatchEvent(new CustomEvent("sona3:version-changed",{detail:{version:version,label:label(version),build:BUILD,source:options.source||"v620"}}));
      }
      return version;
    }finally{ applying=false; }
  }
  function applyLabels(){ return apply(get(),{persist:false,emit:false,source:"labels"}); }

  window.SONA3_VERSION_SYNC=Object.freeze({
    apply:apply, clean:function(value){return normalize(value)||get();}, validate:validate,
    get:get, label:label, defaultVersion:DEFAULT_VERSION, build:BUILD
  });
  window.sona3GetAppVersion=get;
  window.sona3ApplyVersionLabels=applyLabels;

  window.addEventListener("storage",function(event){
    if(event.key==="sona3.runtime.version" && event.newValue) apply(event.newValue,{persist:false,source:"storage"});
  });
  window.addEventListener("soc-settings-updated",function(event){
    var detail=event&&event.detail||{}, settings=detail.settings||{}, legacy=detail.legacySettings||{};
    apply(settings["identity.versionLabel"]||legacy.appVersion||get(),{persist:true,source:"developer-center"});
  });
  document.addEventListener("sona3:session-ready",function(){apply(get(),{persist:true,source:"session"});});
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",function(){apply(get(),{persist:true,source:"boot"});},{once:true});
  else apply(get(),{persist:true,source:"boot"});
})();
