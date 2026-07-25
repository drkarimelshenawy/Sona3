/* Sona3 V6.1.9 Refresh CSS Hotfix 1 — prevent unstyled UI during refresh. */
const SONA3_APP_VERSION = "v6.1.9";
const SONA3_SW_VERSION = "sona3-v619-20260725-refresh-css-hotfix1";
const SONA3_STATIC_CACHE = `${SONA3_SW_VERSION}-static`;
const CACHE_READY_PATH = "/__sona3_v619_refresh_css_hotfix1_cache_ready__";

// لا يُفعّل البناء إذا غاب أي ملف من هذه القائمة. وهي كل الملفات التي يعتمد
// عليها index.html لتشغيل واجهة سليمة، وليس مجرد HTML منفردًا.
const CRITICAL_APP_SHELL = [
  "/", "/index.html", "/manifest.json", "/config/app-config.js",
  "/assets/branding/splash-v617.png", "/assets/branding/image-unavailable.svg", "/assets/icons/icon-192.png", "/assets/icons/icon-512.png",
  "/assets/icons/favicon-16.png", "/assets/icons/favicon-32.png", "/assets/icons/apple-touch-icon.png",
  "/css/extracted/sona3-v081-inline-css.css",
  "/css/release/sona3-v600-release.css", "/css/release/sona3-v603-release.css",
  "/css/release/sona3-v605-release.css", "/css/release/sona3-v606-release.css",
  "/css/release/sona3-v607-release.css", "/css/release/sona3-v608-release.css",
  "/css/release/sona3-v610-plus-release.css", "/css/release/sona3-v612-release.css",
  "/css/release/sona3-v616-release.css", "/css/release/sona3-v617-release.css", "/css/release/sona3-v618-release.css", "/css/release/sona3-v619-release.css",
  "/js/extracted/sona3-v081-no-sw-guard.js", "/js/vendor/jszip-lite.js",
  "/js/extracted/core/auth-storage-v604.js", "/js/extracted/core/api.js",
  "/js/extracted/core/supabase-admin-bridge-v534.js", "/js/extracted/core/auth.js",
  "/js/extracted/features/images/images.js", "/js/extracted/features/cases/cases.js",
  "/js/extracted/features/cases/case-dynamic-fields-v535-plus.js", "/js/extracted/admin/settings.js",
  "/js/extracted/admin/users.js", "/js/extracted/admin/users-v603.js", "/js/extracted/admin/users-v604.js",
  "/js/extracted/features/regions/regions.js", "/js/extracted/features/reports/reports.js",
  "/js/extracted/features/distribution/distribution-core-v534.js", "/js/extracted/features/notifications/notifications.js",
  "/js/extracted/features/detailed-research/detailed-research.js", "/js/extracted/core/app/00-early-globals-loader.js",
  "/js/extracted/core/app/01-permissions-sidebar-settings.js", "/js/extracted/core/app/02-regions-loading.js",
  "/js/extracted/core/supabase-auth-bridge-v068.js", "/js/extracted/core/app/03-tabs-pwa-bootstrap.js",
  "/js/extracted/core/app/04-distribution-supabase-v534.js", "/js/extracted/core/00-build-info.js",
  "/js/extracted/core/01-core-runtime.js", "/js/extracted/ui/dark-mode.js", "/js/extracted/core/04-user-role-preset.js",
  "/js/extracted/features/print/mobile-print-preview.js", "/js/extracted/features/recent-cases/recent-cases-print.js",
  "/js/extracted/ui/events.js", "/js/extracted/ui/single-header-compact-v483.js",
  "/js/extracted/core/supabase-read-bridge-v067.js", "/js/extracted/core/supabase-write-bridge-v069.js",
  "/js/extracted/sona3-v526-operations-center.js", "/js/extracted/sona3-v084-medical-services-polish.js",
  "/js/extracted/sona3-v085-medical-supabase-bridge.js", "/js/extracted/sona3-v526-runtime-owner.js",
  "/js/extracted/core/professional-ui-sanitizer-v535.js", "/js/extracted/core/error-manager-v600.js",
  "/js/extracted/core/security/session-manager-v600.js", "/js/extracted/core/security/secure-image-client-v600.js",
  "/js/extracted/core/security/action-password-v600.js", "/js/extracted/features/print/professional-pdf-v600.js",
  "/js/extracted/core/navigation/navigation-manager-v600.js", "/js/extracted/core/security/permission-guard-v600.js",
  "/js/extracted/core/pwa-update-v600.js", "/js/extracted/release/sona3-v607-release.js",
  "/js/extracted/release/sona3-v608-release.js", "/js/extracted/release/sona3-v609-release.js",
  "/js/extracted/release/sona3-v610-plus-release.js", "/js/extracted/release/sona3-v612-release.js",
  "/js/extracted/release/sona3-v616-release.js", "/js/extracted/release/sona3-v618-release.js",
  "/js/extracted/core/runtime-interactivity-guard-v618-hf4.js", "/js/extracted/release/sona3-v619-release.js",
  "/release-v619.json"
];

// فشل هذه الملفات لا يمنع التشغيل لأن التطبيق لا يستدعيها عند فتح الصفحة الرئيسية.
const OPTIONAL_ASSETS = [
  "/release-v607.json", "/release-v608.json", "/release-v609.json", "/release-v610-plus.json",
  "/release-v612.json", "/release-v613.json", "/release-v614.json", "/release-v615.json", "/release-v616.json", "/release-v617.json", "/release-v618.json",
  "/developer-center/index.html"
];

function appRequest(path){ return new Request(path, {cache:"reload"}); }
async function putVerified(cache, path){
  const response = await fetch(appRequest(path));
  if(!response || !response.ok) throw new Error(`Critical app-shell asset failed: ${path}`);
  await cache.put(path, response.clone());
}
async function isHealthy(cacheName){
  const cache = await caches.open(cacheName);
  const marker = await cache.match(CACHE_READY_PATH);
  return !!marker;
}
async function healthyCache(){
  if(await isHealthy(SONA3_STATIC_CACHE)) return caches.open(SONA3_STATIC_CACHE);
  const keys = (await caches.keys()).filter(key => /^sona3-.*-static$/.test(key)).sort().reverse();
  for(const key of keys){ if(await isHealthy(key)) return caches.open(key); }
  return null;
}
function safeOfflinePage(){
  return new Response(`<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>صناع الحياة</title><style>html,body{margin:0;min-height:100%;background:#082b5d;color:#fff;font-family:system-ui,sans-serif}main{min-height:100vh;display:grid;place-items:center;padding:24px;text-align:center}section{max-width:430px}button{background:#fff;color:#082b5d;border:0;border-radius:10px;padding:12px 18px;font:inherit}</style><main><section><h1>التطبيق غير متاح مؤقتًا</h1><p>لم تكتمل ملفات التطبيق المطلوبة أو لا يوجد اتصال. احتفظنا بآخر نسخة سليمة ولم نعرض صفحة خام.</p><button onclick="location.reload()">إعادة المحاولة</button></section></main></html>`, {status:503, headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store"}});
}

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(SONA3_STATIC_CACHE);
    try {
      // Promise.all يرفض عند فشل أي ملف حرج؛ لا يوجد تفعيل لكاش جزئي.
      await Promise.all(CRITICAL_APP_SHELL.map(path => putVerified(cache, path)));
      await cache.put(CACHE_READY_PATH, new Response(JSON.stringify({version:SONA3_SW_VERSION, readyAt:new Date().toISOString()}), {headers:{"Content-Type":"application/json"}}));
      for(const path of OPTIONAL_ASSETS){
        try { await putVerified(cache, path); } catch (_) { /* optional: preserve verified shell */ }
      }
      // Activate the verified hotfix immediately. The current page listens for
      // controllerchange and performs one controlled reload.
      await self.skipWaiting();
    } catch (error) {
      await caches.delete(SONA3_STATIC_CACHE);
      throw error;
    }
  })());
});

self.addEventListener("message", event => {
  if(event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    // لا تلمس النسخة السابقة إلا بعد إثبات marker للبناء الجديد.
    if(!await isHealthy(SONA3_STATIC_CACHE)) return;
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key !== SONA3_STATIC_CACHE && /^sona3-.*-static$/.test(key)).map(key => caches.delete(key)));
    if(self.registration.navigationPreload) await self.registration.navigationPreload.enable().catch(() => {});
    await self.clients.claim();
  })());
});

function isSensitive(url){
  return url.origin !== self.location.origin || url.pathname.startsWith("/rest/v1") || url.pathname.startsWith("/auth/v1") || url.pathname.startsWith("/functions/v1");
}

const NETWORK_FIRST_PATHS = new Set([
  "/index.html",
  "/config/app-config.js",
  "/js/extracted/core/app/00-early-globals-loader.js",
  "/js/extracted/core/supabase-auth-bridge-v068.js",
  "/js/extracted/core/supabase-read-bridge-v067.js",
  "/js/extracted/sona3-v526-runtime-owner.js",
  "/js/extracted/core/pwa-update-v600.js",
  "/js/extracted/core/00-build-info.js",
  "/js/extracted/features/cases/cases.js",
  "/js/extracted/features/cases/case-dynamic-fields-v535-plus.js",
  "/js/extracted/core/app/04-distribution-supabase-v534.js",
  "/js/extracted/core/professional-ui-sanitizer-v535.js",
  "/js/extracted/release/sona3-v616-release.js",
  "/js/extracted/core/runtime-interactivity-guard-v618-hf4.js",
  "/js/extracted/release/sona3-v619-release.js",
  "/js/extracted/core/auth.js",
  "/js/extracted/features/notifications/notifications.js",
  "/js/extracted/core/supabase-admin-bridge-v534.js",
  "/js/extracted/sona3-v085-medical-supabase-bridge.js",
  "/css/release/sona3-v619-release.css",
  "/manifest.json"
]);

function canonicalCacheRequest(request){
  const url = new URL(typeof request === "string" ? request : request.url, self.location.origin);
  return new Request(new URL(url.pathname, self.location.origin).href, {method:"GET"});
}

async function matchStatic(cache, request){
  if(!cache) return null;
  return (await cache.match(request, {ignoreSearch:true}))
    || (await cache.match(canonicalCacheRequest(request)));
}

async function networkFirstStatic(request){
  const cache = await healthyCache();
  try{
    const response = await fetch(new Request(request, {cache:"no-store"}));
    if(response && response.ok){
      if(cache) await cache.put(canonicalCacheRequest(request), response.clone()).catch(() => {});
      return response;
    }
  }catch(_){ /* verified cache fallback below */ }
  return (await matchStatic(cache, request)) || new Response("Not available offline", {status:503, headers:{"Content-Type":"text/plain; charset=utf-8"}});
}

async function navigationResponse(event){
  try {
    const preload = await event.preloadResponse;
    if(preload) return preload;
    const response = await fetch(event.request);
    if(response && response.ok) return response;
  } catch (_) { /* use a verified shell below */ }
  const cache = await healthyCache();
  return (cache && ((await cache.match("/index.html")) || (await cache.match("/")))) || safeOfflinePage();
}

self.addEventListener("fetch", event => {
  if(event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if(isSensitive(url)) return;
  if(event.request.mode === "navigate") { event.respondWith(navigationResponse(event)); return; }
  // جميع ملفات CSS تستخدم Network First مع رجوع إلى آخر كاش موثّق،
  // حتى لا تظهر واجهة HTML خام أثناء دورة تحديث الـPWA.
  if(NETWORK_FIRST_PATHS.has(url.pathname) || url.pathname.startsWith("/css/")) {
    event.respondWith(networkFirstStatic(event.request));
    return;
  }
  event.respondWith((async () => {
    const cache = await healthyCache();
    const cached = await matchStatic(cache, event.request);
    if(cached) return cached;
    try { return await fetch(event.request); }
    catch (_) { return new Response("Not available offline", {status:503, headers:{"Content-Type":"text/plain; charset=utf-8"}}); }
  })());
});
