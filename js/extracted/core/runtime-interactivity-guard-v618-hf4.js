/* Sona3 V6.1.8 HF4 — startup interactivity diagnostics and stale-lock guard.
   Scope: frontend session/loading lifecycle only. No permissions or data logic. */
(function(){
  "use strict";
  if(window.__SONA3_V618_INTERACTIVITY_GUARD_HF4__) return;
  window.__SONA3_V618_INTERACTIVITY_GUARD_HF4__ = true;

  var BUILD = "v618-20260719-interactivity-hf4";
  var MAX = 300;
  var entries = [];
  var persistTimer = 0;
  var startedAt = Date.now();
  var lastHeartbeatAt = Date.now();
  var firstPointerAt = 0;

  function compact(value){
    if(value == null) return null;
    if(value instanceof Error) return {name:value.name||"Error",message:value.message||String(value),stack:value.stack||""};
    if(typeof value === "object"){
      try{return JSON.parse(JSON.stringify(value));}catch(_){return String(value);}
    }
    return value;
  }
  function persist(){
    persistTimer = 0;
    try{ sessionStorage.setItem("sona3.runtime.debug.hf4", JSON.stringify(entries.slice(-MAX))); }catch(_){ }
  }
  function log(stage, detail, level){
    var item = {at:new Date().toISOString(),ms:Date.now(),stage:String(stage||"unknown"),detail:compact(detail)||{}};
    entries.push(item);
    if(entries.length > MAX) entries.splice(0,entries.length-MAX);
    if(!persistTimer) persistTimer = setTimeout(persist,750);
    try{ console[level === "error" ? "error" : level === "warn" ? "warn" : "info"]("[SONA3:HF4]",item.stage,item.detail); }catch(_){ }
    return item;
  }
  function loadPersisted(){
    try{
      var old = JSON.parse(sessionStorage.getItem("sona3.runtime.debug.hf4")||"[]");
      if(Array.isArray(old)) entries = old.slice(-120);
    }catch(_){ }
  }
  loadPersisted();

  function isVisible(node){
    if(!node || node.hidden || node.getAttribute("aria-hidden") === "true") return false;
    try{
      var style = getComputedStyle(node);
      if(style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) return false;
      var rect = node.getBoundingClientRect();
      return rect.width > 1 && rect.height > 1;
    }catch(_){ return false; }
  }
  function mainVisible(){
    var app = document.getElementById("mainApp");
    return isVisible(app);
  }
  function activeDialogExists(){
    var selectors = [
      ".modal-overlay",
      ".v603-modal-backdrop.open",
      ".v496-admin-modal-backdrop",
      ".azkar-image-editor-overlay",
      ".v613-confirm-overlay",
      ".med-modal.open",
      ".v086-med-permission-modal",
      "#sideOverlay.open"
    ];
    return selectors.some(function(selector){
      try{return Array.prototype.some.call(document.querySelectorAll(selector),isVisible);}catch(_){return false;}
    });
  }
  function hasVisibleV603(){
    var node = document.querySelector(".v603-modal-backdrop.open");
    return isVisible(node);
  }
  function hasVisibleV496(){
    return isVisible(document.querySelector(".v496-admin-modal-backdrop")) ||
      isVisible(document.querySelector("#userFormBox.v496-admin-modal")) ||
      isVisible(document.querySelector("#roleDefinitionFormBox.v496-admin-modal"));
  }
  function hasVisibleImageEditor(){
    return isVisible(document.querySelector(".azkar-image-editor-overlay"));
  }

  function releaseStaleLocks(reason){
    if(!mainVisible()) return;
    var body = document.body;
    var html = document.documentElement;
    if(!body) return;
    var changed = [];

    if(body.classList.contains("v603-modal-open") && !hasVisibleV603()){
      body.classList.remove("v603-modal-open"); changed.push("v603-modal-open");
    }
    if(body.classList.contains("v496-admin-modal-open") && !hasVisibleV496()){
      body.classList.remove("v496-admin-modal-open"); changed.push("v496-admin-modal-open");
    }
    if(body.classList.contains("azkar-image-editor-open") && !hasVisibleImageEditor()){
      body.classList.remove("azkar-image-editor-open"); changed.push("azkar-image-editor-open");
    }

    var dialogVisible = activeDialogExists();
    if(!dialogVisible){
      if(body.style.overflow === "hidden"){
        body.style.removeProperty("overflow"); changed.push("body.inline-overflow");
      }
      if(html.style.overflow === "hidden"){
        html.style.removeProperty("overflow"); changed.push("html.inline-overflow");
      }
      if(body.style.touchAction === "none"){
        body.style.removeProperty("touch-action"); changed.push("body.touch-action");
      }
      if(html.style.touchAction === "none"){
        html.style.removeProperty("touch-action"); changed.push("html.touch-action");
      }
    }

    var loader = document.getElementById("globalLoader");
    var manager = window.SONA3_LOADER_MANAGER;
    var hasBlocking = !!(manager && manager.active && typeof manager.active.forEach === "function" && (function(){
      var yes=false;
      manager.active.forEach(function(state){if(state && state.visible !== false && state.blocking !== false) yes=true;});
      return yes;
    })());
    if(isVisible(loader) && !hasBlocking){
      loader.hidden = true;
      loader.setAttribute("aria-hidden","true");
      loader.style.setProperty("display","none","important");
      changed.push("orphan-global-loader");
    }

    var soft = document.getElementById("softLoadingBar");
    var softText = document.getElementById("softLoadingText");
    if(soft && soft.classList.contains("open") && /بيانات النظام|تحميل الحالات|استعادة الجلسة|تهيئة التطبيق/i.test(String(softText && softText.textContent || ""))){
      soft.classList.remove("open");
      changed.push("startup-soft-loader");
    }

    if(changed.length) log("stale-locks.released",{reason:reason||"check",changed:changed},"warn");
  }

  function snapshot(reason){
    var body = document.body;
    var loader = document.getElementById("globalLoader");
    var soft = document.getElementById("softLoadingBar");
    var center = null;
    try{center=document.elementFromPoint(Math.floor(innerWidth/2),Math.floor(innerHeight/2));}catch(_){ }
    return log("snapshot",{
      reason:reason||"manual",
      build:BUILD,
      readyState:document.readyState,
      mainVisible:mainVisible(),
      bodyClasses:body ? Array.from(body.classList) : [],
      bodyOverflow:body ? getComputedStyle(body).overflowY : "",
      htmlOverflow:getComputedStyle(document.documentElement).overflowY,
      scrollY:window.scrollY,
      scrollHeight:document.documentElement.scrollHeight,
      viewport:innerHeight,
      globalLoaderVisible:isVisible(loader),
      softLoaderOpen:!!(soft&&soft.classList.contains("open")),
      activeLoaders:window.SONA3_LOADER_MANAGER&&window.SONA3_LOADER_MANAGER.active ? window.SONA3_LOADER_MANAGER.active.size : null,
      casesLoading:window.__SONA3_CASES_LOADING__===true,
      backgroundDepth:Number(window.__SONA3_BACKGROUND_CASE_LOAD_DEPTH__||0),
      centerElement:center ? (center.id || center.className || center.tagName) : ""
    });
  }

  window.SONA3_RUNTIME_DEBUG_HF4 = Object.freeze({log:log,snapshot:snapshot,releaseStaleLocks:releaseStaleLocks});
  window.sona3GetRuntimeDebug = function(){return entries.slice();};
  window.sona3ExportRuntimeDebug = function(){
    snapshot("export");
    return entries.map(function(e){return e.at+" | "+e.stage+" | "+JSON.stringify(e.detail);}).join("\n");
  };

  window.addEventListener("error",function(event){log("window.error",{message:event.message||"",file:event.filename||"",line:event.lineno||0,column:event.colno||0,error:compact(event.error)},"error");});
  window.addEventListener("unhandledrejection",function(event){log("promise.unhandled",compact(event.reason),"error");});
  document.addEventListener("pointerdown",function(event){
    if(!firstPointerAt) firstPointerAt=Date.now();
    log("input.pointerdown",{target:event.target&&(event.target.id||event.target.className||event.target.tagName),x:event.clientX,y:event.clientY});
  },{capture:true,passive:true});
  document.addEventListener("click",function(event){log("input.click",{target:event.target&&(event.target.id||event.target.className||event.target.tagName)});},{capture:true,passive:true});
  window.addEventListener("scroll",function(){log("input.scroll",{scrollY:window.scrollY});},{passive:true});

  try{
    if(typeof PerformanceObserver === "function"){
      var observer = new PerformanceObserver(function(list){
        list.getEntries().forEach(function(entry){
          if(entry.duration >= 120) log("performance.longtask",{duration:Math.round(entry.duration),start:Math.round(entry.startTime)},entry.duration>=1000?"error":"warn");
        });
      });
      observer.observe({entryTypes:["longtask"]});
    }
  }catch(_){ }

  setInterval(function(){
    var now=Date.now(),drift=now-lastHeartbeatAt-1200;
    lastHeartbeatAt=now;
    if(drift>350) log("heartbeat.delay",{driftMs:drift},drift>1500?"error":"warn");
    if(now-startedAt<45000) releaseStaleLocks("startup-heartbeat");
  },1200);

  document.addEventListener("sona3:app-interactive",function(){
    releaseStaleLocks("app-interactive");
    setTimeout(function(){snapshot("app-interactive+250ms");},250);
  });
  document.addEventListener("sona3:data-refresh-success",function(event){
    releaseStaleLocks("data-refresh-success");
    log("data.refresh.success",event&&event.detail||{});
  });
  document.addEventListener("sona3:data-refresh-error",function(event){log("data.refresh.error",event&&event.detail||{},"warn");});

  function boot(){
    releaseStaleLocks("boot");
    snapshot("boot");
    setTimeout(function(){releaseStaleLocks("boot+500ms");},500);
    setTimeout(function(){releaseStaleLocks("boot+2500ms");snapshot("boot+2500ms");},2500);
  }
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded",boot,{once:true});
  else boot();
})();
