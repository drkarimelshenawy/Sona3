/* Sona3 V6.1.8 Interactivity Hotfix 4 — deterministic PWA update flow. */
(function(){
  "use strict";
  if(window.__SONA3_V600_PWA_UPDATE__) return;
  window.__SONA3_V600_PWA_UPDATE__ = true;
  if(!("serviceWorker" in navigator) || !/^https?:$/.test(location.protocol)) return;

  var BUILD = String((window.SONA3_CONFIG || {}).releaseCode || "v618-20260719-interactivity-hf4");
  var refreshing = false;

  function debug(stage, detail, level){
    if(window.SONA3_LOADING_DEBUG && typeof window.SONA3_LOADING_DEBUG.log === "function"){
      window.SONA3_LOADING_DEBUG.log("pwa." + stage, detail || {}, level);
    }
  }

  function activateWaiting(registration, reason){
    if(!registration || !registration.waiting) return false;
    debug("activate-waiting", {reason:reason || "update",build:BUILD});
    registration.waiting.postMessage({type:"SKIP_WAITING"});
    return true;
  }

  navigator.serviceWorker.addEventListener("controllerchange", function(){
    if(refreshing) return;
    refreshing = true;
    debug("controller-change", {build:BUILD});
    // A controller change is the only point at which a reload is required.
    window.location.reload();
  });

  window.addEventListener("load", function(){
    navigator.serviceWorker.register("/service-worker.js", {updateViaCache:"none"}).then(function(reg){
      debug("registered", {scope:reg.scope,hasWaiting:!!reg.waiting});
      activateWaiting(reg, "already-waiting");

      reg.addEventListener("updatefound", function(){
        var worker = reg.installing;
        if(!worker) return;
        debug("update-found", {build:BUILD});
        worker.addEventListener("statechange", function(){
          debug("worker-state", {state:worker.state});
          if(worker.state === "installed") activateWaiting(reg, "new-installed");
        });
      });

      // Check immediately on every launch, then conservatively in the background.
      reg.update().catch(function(error){ debug("update-check-failure", error, "warn"); });
      window.setInterval(function(){ reg.update().catch(function(){}); }, 30 * 60 * 1000);
    }).catch(function(error){
      debug("registration-failure", error, "warn");
      console.warn("Service worker registration skipped", error);
    });
  }, {once:true});
})();
