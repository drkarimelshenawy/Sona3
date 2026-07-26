/* Sona3 V6.1.9 SW Activation Hotfix 1 — verified activation without forced page reload. */
const SONA3_APP_VERSION = "v6.1.9";
const SONA3_SW_VERSION = "sona3-v619-20260726-sw-activation-hotfix1";
const SONA3_STATIC_CACHE = `${SONA3_SW_VERSION}-static`;
const CACHE_READY_PATH = "__sona3_v619_sw_activation_hotfix1_ready__";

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


const SONA3_SCOPE_URL = new URL(self.registration.scope);
const SONA3_SCOPE_PATH = SONA3_SCOPE_URL.pathname.endsWith("/")
  ? SONA3_SCOPE_URL.pathname
  : SONA3_SCOPE_URL.pathname + "/";

function scopedUrl(path){
  const clean = String(path || "").replace(/^\/+/, "");
  return new URL(clean, SONA3_SCOPE_URL).href;
}

function relativeScopePath(urlOrRequest){
  const url = new URL(
    typeof urlOrRequest === "string" ? urlOrRequest : urlOrRequest.url,
    self.location.origin
  );
  if(url.origin !== self.location.origin) return null;
  if(!url.pathname.startsWith(SONA3_SCOPE_PATH)) return null;
  return "/" + url.pathname.slice(SONA3_SCOPE_PATH.length);
}

function appRequest(path){
  return new Request(scopedUrl(path), {cache:"reload"});
}

function contentType(response){
  return String(response?.headers?.get("content-type") || "").toLowerCase();
}

function expectedKind(requestOrPath){
  let pathname = "";
  let destination = "";
  try{
    if(typeof requestOrPath === "string"){
      pathname = new URL(scopedUrl(requestOrPath)).pathname.toLowerCase();
    }else{
      pathname = new URL(requestOrPath.url).pathname.toLowerCase();
      destination = String(requestOrPath.destination || "").toLowerCase();
    }
  }catch(_){}

  if(destination === "style" || pathname.endsWith(".css")) return "style";
  if(destination === "script" || pathname.endsWith(".js")) return "script";
  if(destination === "image" || /\.(png|jpe?g|gif|webp|svg|ico)$/.test(pathname)) return "image";
  if(pathname.endsWith(".json") || pathname.endsWith("manifest.json")) return "json";
  if(pathname.endsWith(".html") || pathname.endsWith("/")) return "html";
  return "other";
}

function validResponseFor(response, requestOrPath){
  if(!response || !response.ok) return false;

  const type = contentType(response);
  const kind = expectedKind(requestOrPath);

  if(kind === "style") return type.includes("text/css");
  if(kind === "script"){
    return type.includes("javascript")
      || type.includes("ecmascript")
      || type.includes("application/octet-stream")
      || type.includes("text/plain");
  }
  if(kind === "image") return type.startsWith("image/");
  if(kind === "json"){
    return type.includes("json")
      || type.includes("manifest")
      || type.includes("text/plain");
  }
  if(kind === "html") return type.includes("text/html");
  return !type.includes("text/html");
}

async function putVerified(cache, path){
  const request = appRequest(path);
  const response = await fetch(request);
  if(!validResponseFor(response, request)){
    throw new Error(
      `Invalid critical app-shell response: ${path}; status=${response?.status || 0}; type=${contentType(response)}`
    );
  }
  await cache.put(request, response.clone());
}

function markerRequest(){
  return new Request(scopedUrl(CACHE_READY_PATH));
}

async function isHealthy(cacheName){
  const cache = await caches.open(cacheName);
  return !!(await cache.match(markerRequest()));
}

async function healthyCache(){
  if(await isHealthy(SONA3_STATIC_CACHE)){
    return caches.open(SONA3_STATIC_CACHE);
  }

  const keys = (await caches.keys())
    .filter(key => /^sona3-.*-static$/.test(key))
    .sort()
    .reverse();

  for(const key of keys){
    if(await isHealthy(key)) return caches.open(key);
  }
  return null;
}

function safeOfflinePage(){
  return new Response(
    `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>صناع الحياة</title><style>html,body{margin:0;min-height:100%;background:#082b5d;color:#fff;font-family:system-ui,sans-serif}main{min-height:100vh;display:grid;place-items:center;padding:24px;text-align:center}section{max-width:430px}button{background:#fff;color:#082b5d;border:0;border-radius:10px;padding:12px 18px;font:inherit}</style><main><section><h1>التطبيق غير متاح مؤقتًا</h1><p>تعذر تحميل ملفات التطبيق المطلوبة. أعد المحاولة عند توفر الاتصال.</p><button onclick="location.reload()">إعادة المحاولة</button></section></main></html>`,
    {
      status:503,
      headers:{
        "Content-Type":"text/html; charset=utf-8",
        "Cache-Control":"no-store"
      }
    }
  );
}

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(SONA3_STATIC_CACHE);
    try{
      // The build is not marked ready unless every critical file exists
      // and has the expected MIME type. A Cloudflare HTML fallback can no
      // longer be stored under a CSS or JavaScript URL.
      await Promise.all(
        CRITICAL_APP_SHELL.map(path => putVerified(cache, path))
      );

      await cache.put(
        markerRequest(),
        new Response(
          JSON.stringify({
            version:SONA3_SW_VERSION,
            readyAt:new Date().toISOString()
          }),
          {headers:{"Content-Type":"application/json"}}
        )
      );

      for(const path of OPTIONAL_ASSETS){
        try{ await putVerified(cache, path); }catch(_){}
      }

      // The cache is now complete and MIME-verified, so activation is safe.
      // Do not take control of already-open pages: the currently open page remains on its
      // current coherent build. The next manual refresh is controlled by this worker.
      await self.skipWaiting();
    }catch(error){
      await caches.delete(SONA3_STATIC_CACHE);
      throw error;
    }
  })());
});

self.addEventListener("message", event => {
  // Kept only for an explicit future user-controlled update action.
  if(event.data?.type === "SKIP_WAITING"){
    self.skipWaiting();
  }
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    if(!await isHealthy(SONA3_STATIC_CACHE)) return;

    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter(key =>
          key !== SONA3_STATIC_CACHE &&
          /^sona3-.*-static$/.test(key)
        )
        .map(key => caches.delete(key))
    );

    if(self.registration.navigationPreload){
      await self.registration.navigationPreload.enable().catch(() => {});
    }

    // No takeover of already-open pages: an already-open page is not switched midway
    // from one application build to another.
  })());
});

function isSensitive(url){
  return url.origin !== self.location.origin
    || url.pathname.startsWith("/rest/v1")
    || url.pathname.startsWith("/auth/v1")
    || url.pathname.startsWith("/functions/v1");
}

function canonicalCacheRequest(request){
  const relative = relativeScopePath(request);
  if(relative === null) return request;
  return new Request(scopedUrl(relative), {method:"GET"});
}

async function deleteInvalidCachedResponse(cache, request){
  if(!cache) return;
  try{
    await cache.delete(request, {ignoreSearch:true});
    await cache.delete(canonicalCacheRequest(request), {ignoreSearch:true});
  }catch(_){}
}

async function matchStatic(cache, request){
  if(!cache) return null;

  const matches = [
    await cache.match(request, {ignoreSearch:true}),
    await cache.match(canonicalCacheRequest(request), {ignoreSearch:true})
  ];

  for(const response of matches){
    if(!response) continue;
    if(validResponseFor(response, request)) return response;
    await deleteInvalidCachedResponse(cache, request);
  }

  return null;
}

async function fetchValidated(request, cacheMode){
  const response = await fetch(
    new Request(request, {cache:cacheMode || "no-store"})
  );

  if(!validResponseFor(response, request)){
    throw new Error(
      `Invalid response for ${new URL(request.url).pathname}; type=${contentType(response)}`
    );
  }

  return response;
}

async function networkFirstStatic(request){
  const cache = await healthyCache();

  try{
    const response = await fetchValidated(request, "no-store");
    if(cache){
      await cache.put(
        canonicalCacheRequest(request),
        response.clone()
      ).catch(() => {});
    }
    return response;
  }catch(_){
    return (await matchStatic(cache, request))
      || new Response(
        "Not available offline",
        {
          status:503,
          headers:{
            "Content-Type":"text/plain; charset=utf-8",
            "Cache-Control":"no-store"
          }
        }
      );
  }
}

function isSpaNavigation(relativePath){
  const path = String(relativePath || "/");
  if(path.startsWith("/developer-center")) return false;
  if(/\.[a-z0-9]{2,8}$/i.test(path)) return false;
  return true;
}

async function refreshAppShellInBackground(cache){
  if(!cache) return;
  const indexRequest = new Request(scopedUrl("index.html"));
  try{
    const response = await fetchValidated(indexRequest, "no-store");
    await cache.put(indexRequest, response.clone());
    await cache.put(new Request(scopedUrl("")), response.clone());
  }catch(_){
    /* Keep the last verified app shell. */
  }
}

async function navigationResponse(event, relativePath){
  const cache = await healthyCache();
  const indexRequest = new Request(scopedUrl("index.html"));
  const rootRequest = new Request(scopedUrl(""));

  if(isSpaNavigation(relativePath)){
    const shell =
      (await matchStatic(cache, indexRequest))
      || (await matchStatic(cache, rootRequest));

    if(shell){
      event.waitUntil(refreshAppShellInBackground(cache));
      return shell;
    }

    try{
      const response = await fetchValidated(indexRequest, "no-store");
      if(cache){
        await cache.put(indexRequest, response.clone()).catch(() => {});
        await cache.put(rootRequest, response.clone()).catch(() => {});
      }
      return response;
    }catch(_){
      return safeOfflinePage();
    }
  }

  try{
    const preload = await event.preloadResponse;
    if(preload && validResponseFor(preload, event.request)){
      return preload;
    }
    return await fetchValidated(event.request, "no-store");
  }catch(_){
    return (await matchStatic(cache, indexRequest))
      || (await matchStatic(cache, rootRequest))
      || safeOfflinePage();
  }
}

self.addEventListener("fetch", event => {
  if(event.request.method !== "GET") return;

  const url = new URL(event.request.url);
  if(isSensitive(url)) return;

  const relative = relativeScopePath(event.request);
  if(relative === null) return;

  if(event.request.mode === "navigate"){
    event.respondWith(navigationResponse(event, relative));
    return;
  }

  // Every stylesheet is network-first, not only the newest release CSS.
  const forceNetworkFirst =
    event.request.destination === "style"
    || NETWORK_FIRST_PATHS.has(relative);

  if(forceNetworkFirst){
    event.respondWith(networkFirstStatic(event.request));
    return;
  }

  event.respondWith((async () => {
    const cache = await healthyCache();
    const cached = await matchStatic(cache, event.request);
    if(cached) return cached;

    try{
      const response = await fetchValidated(event.request, "default");
      if(cache){
        await cache.put(
          canonicalCacheRequest(event.request),
          response.clone()
        ).catch(() => {});
      }
      return response;
    }catch(_){
      return new Response(
        "Not available offline",
        {
          status:503,
          headers:{
            "Content-Type":"text/plain; charset=utf-8",
            "Cache-Control":"no-store"
          }
        }
      );
    }
  })());
});
