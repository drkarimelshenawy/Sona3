/* Sona3 v6.1.9 SW Activation Hotfix 1 — activate verified worker, never force reload. */
(function(){
  "use strict";

  if(window.__SONA3_V600_PWA_UPDATE__) return;
  window.__SONA3_V600_PWA_UPDATE__ = true;

  if(
    !("serviceWorker" in navigator) ||
    !/^https?:$/.test(location.protocol)
  ){
    return;
  }

  var BUILD = String(
    (window.SONA3_CONFIG || {}).releaseCode ||
    "v619-20260726-sw-activation-hotfix1"
  );

  function debug(stage, detail, level){
    if(
      window.SONA3_LOADING_DEBUG &&
      typeof window.SONA3_LOADING_DEBUG.log === "function"
    ){
      window.SONA3_LOADING_DEBUG.log(
        "pwa." + stage,
        detail || {},
        level
      );
    }
  }

  function activateWaitingWorker(registration){
    if(!registration || !registration.waiting) return false;
    try{
      registration.waiting.postMessage({type:"SKIP_WAITING"});
      debug("waiting-worker-activation-requested", {build:BUILD});
      return true;
    }catch(error){
      debug("waiting-worker-activation-failure", error, "warn");
      return false;
    }
  }

  window.addEventListener("load", function(){
    navigator.serviceWorker
      .register("/service-worker.js", {updateViaCache:"none"})
      .then(function(registration){
        debug("registered", {
          scope:registration.scope,
          build:BUILD,
          hasWaiting:!!registration.waiting
        });

        // Release any worker left waiting by a previous deployment.
        activateWaitingWorker(registration);

        registration.addEventListener("updatefound", function(){
          var worker = registration.installing;
          if(!worker) return;

          debug("update-found", {build:BUILD});

          worker.addEventListener("statechange", function(){
            debug("worker-state", {
              state:worker.state,
              build:BUILD
            });

            if(worker.state === "installed"){
              activateWaitingWorker(registration);
            }
          });
        });

        /*
         * Deliberately no forced page reload on controllerchange.
         * The new verified worker activates, but the user remains on the
         * current coherent page. The next normal refresh uses the new worker.
         */
        navigator.serviceWorker.addEventListener("controllerchange", function(){
          debug("controller-changed-no-forced-reload", {build:BUILD});
        });

        registration.update().catch(function(error){
          debug("update-check-failure", error, "warn");
        });

        window.setInterval(function(){
          registration.update().catch(function(){});
        }, 30 * 60 * 1000);
      })
      .catch(function(error){
        debug("registration-failure", error, "warn");
        console.warn("Service worker registration skipped", error);
      });
  }, {once:true});
})();
