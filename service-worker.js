/* Sona3 V6.2.18 — atomic app shell, version owner and developer-center isolation. */
const SONA3_APP_VERSION = "v6.2.18";
const SONA3_WEB_VERSION_CODE = 62019;
const SONA3_SW_VERSION = "sona3-v6.2.18-b62019";
// Release lineage: sona3-v6.2.18-b62019
const IS_PILOT = /^appcore-2026--sona3-web-pilot-[a-z0-9]+\.web\.app$/.test(self.location.hostname);
const SONA3_STATIC_CACHE = `${SONA3_SW_VERSION}-static`;
const CACHE_READY_PATH = "__sona3_v620_release_ready__";

// لا يُفعّل البناء إذا غاب أي ملف من هذه القائمة. وهي كل الملفات التي يعتمد
// عليها index.html لتشغيل واجهة سليمة، وليس مجرد HTML منفردًا.
const CRITICAL_APP_SHELL = [
  "/", "/index.html", "/privacy.html", "/css/core/sona3-privacy.css", "/manifest.json", "/config/app-config.js",
  "/assets/branding/image-unavailable.svg",
  "/assets/icons/icon-192.png", "/assets/icons/icon-512.png", "/assets/icons/icon-maskable-192.png", "/assets/icons/icon-maskable-512.png",
  "/assets/icons/favicon-16.png", "/assets/icons/favicon-32.png", "/assets/icons/apple-touch-icon.png",
  "/css/core/sona3-early-safety-v620.css", "/dist/sona3-v620-runtime.css",
  "/shared/platform.js", "/shared/appcore.js", "/version.json",
  "/shared/push/operational-state.js", "/shared/push/broadcast-display.js", "/shared/push/universal.mjs", "/shared/push/installation.mjs",
  "/shared/appcore-v2/sdk/web/installation-v2.mjs", "/shared/appcore-v2/dashboard/installation-contract.mjs", "/shared/appcore-v2/dashboard/broadcast-contract.mjs",
  "/shared/appcore-v2/sdk/web/release-policy-v2.mjs", "/shared/appcore-v2/sdk/web/safe-activation-v2.mjs",
  "/shared/appcore-v2/dashboard/update-policy-v2.mjs", "/shared/appcore-v2/dashboard/release-presentation.mjs", "/shared/appcore-v2/dashboard/release-sources.mjs", "/shared/appcore-v2/dashboard/apk-trust.mjs",
  "/shared/push/config.mjs", "/shared/push/client.mjs", "/css/core/sona3-appcore-update.css", "/css/core/appcore-design-v1.css", "/js/extracted/core/bootstrap-flags-v620.js", "/js/extracted/sona3-v081-no-sw-guard.js",
  "/dist/sona3-v620-runtime.js", "/release-v620.json"
];

// فشل هذه الملفات لا يمنع التشغيل لأن التطبيق لا يستدعيها عند فتح الصفحة الرئيسية.
const OPTIONAL_ASSETS = [
  "/release-v607.json", "/release-v608.json", "/release-v609.json", "/release-v610-plus.json",
  "/release-v612.json", "/release-v613.json", "/release-v614.json", "/release-v615.json", "/release-v616.json", "/release-v617.json", "/release-v618.json", "/release-v619.json"
];

// Metadata is intentionally network-first. All other critical JavaScript is
// supplied atomically by the versioned app-shell cache above.
const NETWORK_FIRST_PATHS = new Set([
  "/config/app-config.js",
  "/release-v620.json", "/version.json"
]);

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
  if(destination === "script" || pathname.endsWith(".js") || pathname.endsWith(".mjs")) return "script";
  if(destination === "image" || /\.(png|jpe?g|gif|webp|svg|ico)$/.test(pathname)) return "image";
  if(pathname.endsWith(".json") || pathname.endsWith("manifest.json")) return "json";
  if(pathname.endsWith(".html") || pathname.endsWith("/")) return "html";
  return "other";
}

function validResponseFor(response, requestOrPath){
  if(!response || !response.ok) return false;

  const type = contentType(response);
  const kind = expectedKind(requestOrPath);

  if(kind === "style"){
    // Some Android localhost servers return valid .css files as text/plain,
    // application/octet-stream, or without a Content-Type header. Reject only
    // HTML/fallback documents while accepting those safe local MIME variants.
    return !type.includes("text/html") && (
      type.includes("text/css")
      || type.includes("text/plain")
      || type.includes("application/octet-stream")
      || type === ""
    );
  }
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
  if(path==='/version.json'){
    const marker=await response.clone().json();
    if(marker.schemaVersion!==2||marker.projectId!=='sona3'||marker.platform!=='web'||marker.versionCode!==SONA3_WEB_VERSION_CODE)throw Error('Mismatched deployed Web build');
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

      if(IS_PILOT) await self.skipWaiting();
      // Production waits for normal application close; pilot activates only after verified shell installation.
      // The active page keeps one coherent app version. The verified worker
      // becomes active after the application is closed normally.
    }catch(error){
      await caches.delete(SONA3_STATIC_CACHE);
      throw error;
    }
  })());
});

self.addEventListener("message", event => {
  if(event.data?.type === "SONA3_BUILD"){
    event.ports?.[0]?.postMessage({versionCode:SONA3_WEB_VERSION_CODE});
    return;
  }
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

    // Remove all obsolete custom splash assets. Startup now uses only the
    // platform-generated PWA launch screen followed directly by the app.
    const activeCache = await caches.open(SONA3_STATIC_CACHE);
    for(const asset of ["assets/branding/splash-v617.png","assets/branding/splash-bg-v619.jpg","assets/branding/splash-logo-v619.png"]){
      await activeCache.delete(scopedUrl(asset), {ignoreSearch:true}).catch(() => {});
    }

    if(self.registration.navigationPreload){
      await self.registration.navigationPreload.enable().catch(() => {});
    }

    // No clients.claim(): an already-open page is not switched midway
    // from one application build to another.
  })());
});

function isSensitive(url){
  return url.origin !== self.location.origin
    || url.pathname.startsWith("/rest/v1")
    || url.pathname.startsWith("/auth/v1")
    || url.pathname.startsWith("/functions/v1");
}

function isDeveloperCenterPath(relative){
  return relative === "/developer-center"
    || relative.startsWith("/developer-center/");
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

async function navigationResponse(event){
  // Once a verified shell controls the page, serve that same build until activation.
  if(!IS_PILOT){const cache=await healthyCache();const index=await matchStatic(cache,new Request(scopedUrl('index.html')));if(index)return index;}
  try{
    const preload = await event.preloadResponse;
    if(preload && validResponseFor(preload, event.request)){
      return preload;
    }

    return await fetchValidated(event.request, "no-store");
  }catch(_){
    const cache = await healthyCache();
    const indexRequest = new Request(scopedUrl("index.html"));
    const rootRequest = new Request(scopedUrl(""));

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

  // Developer Center is a separate static application. Let the browser fetch
  // its HTML, scripts, styles and assets directly instead of routing them
  // through the main application's app-shell cache or navigation fallback.
  if(isDeveloperCenterPath(relative)) return;

  // The public privacy document is a separate page, not the login app shell.
  if (event.request.mode === "navigate" && relative === "/privacy.html") {
    event.respondWith(networkFirstStatic(event.request));
    return;
  }

  if(event.request.mode === "navigate"){
    event.respondWith(navigationResponse(event));
    return;
  }

  // Every stylesheet is network-first, not only the newest release CSS.
  const forceNetworkFirst =
    event.request.destination === "style"
    || NETWORK_FIRST_PATHS.has(relative)
    || (IS_PILOT && (relative.startsWith("/shared/") || relative === "/config/appcore-push.mjs"));

  if(relative==='/version.json'){
    // AppCore's published marker must never be satisfied from an offline cache.
    event.respondWith(fetchValidated(event.request,'no-store').catch(()=>new Response('Version unavailable',{status:503,headers:{'Cache-Control':'no-store'}})));
    return;
  }
  if(forceNetworkFirst&&!( !IS_PILOT&&CRITICAL_APP_SHELL.includes(relative)&&!NETWORK_FIRST_PATHS.has(relative))){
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
