/* Sona3 v6.1.9 Refresh Final Hotfix — safe PWA update lifecycle. */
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
    "v619-20260726-refresh-final-hotfix"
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

  window.addEventListener("load", function(){
    navigator.serviceWorker
      .register("/service-worker.js", {updateViaCache:"none"})
      .then(function(registration){
        debug("registered", {
          scope:registration.scope,
          build:BUILD,
          hasWaiting:!!registration.waiting
        });

        /*
         * Do not call SKIP_WAITING automatically.
         * Do not reload on controllerchange.
         *
         * The current page remains on one coherent HTML/CSS/JS build.
         * A fully verified waiting worker activates after the application
         * is closed normally, then controls the next launch.
         */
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
              debug("update-ready-next-launch", {
                controlled:!!navigator.serviceWorker.controller,
                build:BUILD
              });
            }
          });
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
