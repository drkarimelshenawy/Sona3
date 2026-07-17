/* Sona3 V6.1.6 Final Production — resilient service worker with regression-safe deep-link offline fallback. */
const SONA3_SW_VERSION = "sona3-v616-20260717";
const SONA3_STATIC_CACHE = SONA3_SW_VERSION + "-static";
const APP_SHELL = [
  '/',
  '/index.html',
  '/manifest.json',
  '/release-v608.json',
  '/release-v609.json',
  '/release-v610-plus.json',
  '/release-v612.json',
  '/release-v613.json',
  '/release-v614.json',
  '/release-v615.json',
  '/release-v616.json',
  '/assets/icons/icon.svg',
  '/assets/icons/icon-192.png',
  '/assets/icons/icon-512.png',
  '/css/extracted/sona3-v081-inline-css.css',
  '/css/release/sona3-v600-release.css',
  '/css/release/sona3-v603-release.css',
  '/css/release/sona3-v605-release.css',
  '/css/release/sona3-v606-release.css',
  '/css/release/sona3-v607-release.css',
  '/css/release/sona3-v608-release.css',
  '/css/release/sona3-v610-plus-release.css',
  '/css/release/sona3-v612-release.css',
  '/css/release/sona3-v616-release.css',
  '/config/app-config.js',
  '/js/extracted/sona3-v081-no-sw-guard.js',
  '/js/vendor/jszip-lite.js',
  '/js/extracted/core/auth-storage-v604.js',
  '/js/extracted/core/api.js',
  '/js/extracted/core/supabase-admin-bridge-v534.js',
  '/js/extracted/core/auth.js',
  '/js/extracted/features/images/images.js',
  '/js/extracted/features/cases/cases.js',
  '/js/extracted/features/cases/case-dynamic-fields-v535-plus.js',
  '/js/extracted/admin/settings.js',
  '/js/extracted/admin/users.js',
  '/js/extracted/admin/users-v603.js',
  '/js/extracted/admin/users-v604.js',
  '/js/extracted/features/regions/regions.js',
  '/js/extracted/features/reports/reports.js',
  '/js/extracted/features/distribution/distribution-core-v534.js',
  '/js/extracted/features/notifications/notifications.js',
  '/js/extracted/features/detailed-research/detailed-research.js',
  '/js/extracted/core/app/00-early-globals-loader.js',
  '/js/extracted/core/app/01-permissions-sidebar-settings.js',
  '/js/extracted/core/app/02-regions-loading.js',
  '/js/extracted/core/supabase-auth-bridge-v068.js',
  '/js/extracted/core/app/03-tabs-pwa-bootstrap.js',
  '/js/extracted/core/app/04-distribution-supabase-v534.js',
  '/js/extracted/core/00-build-info.js',
  '/js/extracted/core/01-core-runtime.js',
  '/js/extracted/ui/dark-mode.js',
  '/js/extracted/core/04-user-role-preset.js',
  '/js/extracted/features/print/mobile-print-preview.js',
  '/js/extracted/features/recent-cases/recent-cases-print.js',
  '/js/extracted/ui/events.js',
  '/js/extracted/ui/single-header-compact-v483.js',
  '/js/extracted/core/supabase-read-bridge-v067.js',
  '/js/extracted/core/supabase-write-bridge-v069.js',
  '/js/extracted/sona3-v526-operations-center.js',
  '/js/extracted/sona3-v084-medical-services-polish.js',
  '/js/extracted/sona3-v085-medical-supabase-bridge.js',
  '/js/extracted/sona3-v526-runtime-owner.js',
  '/js/extracted/core/professional-ui-sanitizer-v535.js',
  '/js/extracted/core/error-manager-v600.js',
  '/js/extracted/core/security/session-manager-v600.js',
  '/js/extracted/core/security/secure-image-client-v600.js',
  '/js/extracted/core/security/action-password-v600.js',
  '/js/extracted/features/print/professional-pdf-v600.js',
  '/js/extracted/core/navigation/navigation-manager-v600.js',
  '/js/extracted/core/security/permission-guard-v600.js',
  '/js/extracted/core/pwa-update-v600.js',
  '/js/extracted/release/sona3-v607-release.js',
  '/js/extracted/release/sona3-v608-release.js',
  '/js/extracted/release/sona3-v609-release.js',
  '/js/extracted/release/sona3-v610-plus-release.js',
  '/js/extracted/release/sona3-v612-release.js',
  '/js/extracted/release/sona3-v616-release.js',
  '/developer-center/index.html',
  '/developer-center/css/extracted/sona3-v082-inline-soc-css.css',
  '/developer-center/css/release/sona3-v610-plus-developer.css',
  '/developer-center/js/extracted/inline-script-001.js',
  '/developer-center/js/extracted/developer-center/core/api.js',
  '/developer-center/js/extracted/developer-center/standalone-soc.js',
  '/developer-center/js/extracted/developer-center/admin/system-operation-center-rebuild.js',
  '/developer-center/js/extracted/developer-center/release/sona3-v610-plus-developer.js',
  '/developer-center/js/extracted/inline-script-006.js'
];

self.addEventListener("install", event => {
  event.waitUntil((async()=>{
    const cache=await caches.open(SONA3_STATIC_CACHE);
    await Promise.allSettled(APP_SHELL.map(async path=>{
      const response=await fetch(new Request(path,{cache:"reload"}));
      if(response && response.ok) await cache.put(path,response);
    }));
  })());
});
self.addEventListener("message", event=>{if(event.data && event.data.type==="SKIP_WAITING") self.skipWaiting();});
self.addEventListener("activate", event=>{
  event.waitUntil((async()=>{
    const keys=await caches.keys();
    await Promise.all(keys.filter(k=>k!==SONA3_STATIC_CACHE && (/^sona3-|^azkar-pwa-cache|^سيستم صناع الحياة/.test(k))).map(k=>caches.delete(k)));
    if(self.registration.navigationPreload) await self.registration.navigationPreload.enable().catch(()=>{});
    await self.clients.claim();
  })());
});
function sensitive(url){return url.origin!==self.location.origin || url.pathname.startsWith("/rest/v1") || url.pathname.startsWith("/auth/v1") || url.pathname.startsWith("/functions/v1");}
async function navigationResponse(event){
  try{const preload=await event.preloadResponse;if(preload)return preload;const response=await fetch(event.request);if(response&&response.ok){const cache=await caches.open(SONA3_STATIC_CACHE);cache.put("/index.html",response.clone());}return response;}
  catch(_){return (await caches.match("/index.html")) || (await caches.match("/")) || new Response("Offline",{status:503,headers:{"Content-Type":"text/plain; charset=utf-8"}});}
}
self.addEventListener("fetch", event=>{
  if(event.request.method!=="GET") return;
  const url=new URL(event.request.url);if(sensitive(url)) return;
  if(event.request.mode==="navigate"){event.respondWith(navigationResponse(event));return;}
  event.respondWith((async()=>{
    const cached=await caches.match(event.request);
    const network=fetch(event.request).then(async response=>{if(response&&response.ok){const cache=await caches.open(SONA3_STATIC_CACHE);await cache.put(event.request,response.clone());}return response;}).catch(()=>null);
    return cached || (await network) || new Response("Not available offline",{status:503});
  })());
});
