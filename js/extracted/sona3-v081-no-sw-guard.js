(function(){
  // v541: keep this as old-cache cleanup only. Service worker registration is owned by 03-tabs-pwa-bootstrap.js.
  window.__SONA3_SINGLE_FILE_TEST_BUILD__ = false;
  if(window.caches && caches.keys){
    caches.keys().then(function(keys){
      keys.filter(function(k){ return /^azkar-pwa-cache|سيستم صناع الحياة/.test(k); }).forEach(function(k){ caches.delete(k); });
    }).catch(function(){});
  }
})();
