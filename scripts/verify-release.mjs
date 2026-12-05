import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const marker = JSON.parse(fs.readFileSync(path.join(root,"version.json"),"utf8"));
const expectedVersion = `v${marker.versionName}`;
const expectedBuild = `${expectedVersion}-b${marker.versionCode}`;
const expectedCache = `sona3-${expectedBuild}`;
const expectedQuery = expectedBuild;
const failures = [];

function fail(message) {
  failures.push(message);
}

function read(relative) {
  return fs.readFileSync(path.join(root, relative), "utf8");
}

function walk(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === ".git") return [];
    const full = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

function localRefs(html) {
  return [...html.matchAll(/<(?:script|link|img)\b[^>]*\b(?:src|href)="([^"]+)"/gi)]
    .map((match) => match[1])
    .filter((value) => !/^(?:https?:|data:|blob:|#)/i.test(value))
    .map((value) => value.split("?")[0]);
}

function validateHtml(relative) {
  const html = read(relative);
  const labelIds = new Set(
    [...html.matchAll(/<label\b[^>]*\bfor="([^"]+)"/gi)].map((match) => match[1])
  );

  if (/\son[a-z]+\s*=/i.test(html)) fail(`${relative}: static inline event handler`);
  if (/<script(?![^>]*\bsrc=)[^>]*>/i.test(html)) fail(`${relative}: inline script`);
  if (/<style\b/i.test(html)) fail(`${relative}: inline style block`);

  for (const match of html.matchAll(/<button\b([^>]*)>/gi)) {
    if (!/\btype\s*=/i.test(match[1])) fail(`${relative}: button without type`);
  }

  for (const match of html.matchAll(/<(input|select|textarea)\b([^>]*)>/gi)) {
    const attrs = match[2];
    if (/\btype\s*=\s*["']hidden["']/i.test(attrs)) continue;
    const id = attrs.match(/\bid\s*=\s*["']([^"']+)/i)?.[1] || "";
    const before = html.slice(0, match.index);
    const nestedLabel = before.lastIndexOf("<label") > before.lastIndexOf("</label>");
    const named = nestedLabel
      || /\baria-label(?:ledby)?\s*=|\btitle\s*=/i.test(attrs)
      || (id && labelIds.has(id));
    if (!named) fail(`${relative}: unnamed ${match[1]}${id ? `#${id}` : ""}`);
  }

  for (const ref of localRefs(html)) {
    const resolved = path.resolve(path.dirname(path.join(root, relative)), ref);
    if (!resolved.startsWith(root) || !fs.existsSync(resolved)) {
      fail(`${relative}: missing local reference ${ref}`);
    }
  }
  return html;
}

const files = walk(root);
for (const file of files.filter((item) => item.endsWith(".js"))) {
  try {
    execFileSync(process.execPath, ["--check", file], { stdio: "pipe" });
  } catch {
    fail(`JavaScript syntax: ${path.relative(root, file)}`);
  }
}
for (const file of files.filter((item) => item.endsWith(".json"))) {
  try {
    JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    fail(`JSON syntax: ${path.relative(root, file)}`);
  }
}

const mainHtml = validateHtml("index.html");
validateHtml("privacy.html");
const developerHtml = validateHtml("developer-center/index.html");
const mainScripts = [...mainHtml.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/gi)].map((match) => match[1]);
const mainStyles = [...mainHtml.matchAll(/<link\b[^>]*\brel="stylesheet"[^>]*\bhref="([^"]+)"/gi)].map((match) => match[1]);
if (mainScripts.length !== 6) fail(`index.html: expected 6 scripts, found ${mainScripts.length}`);
const localStyles=mainStyles.filter(value=>!/^https?:/i.test(value)).map(value=>value.split("?")[0]);
if(JSON.stringify(localStyles)!==JSON.stringify(["css/core/sona3-early-safety-v620.css","dist/sona3-v620-runtime.css","css/core/appcore-design-v1.css"]))fail("index.html: unexpected local stylesheets");
if (!mainScripts.every((value) => value.includes(`build=${expectedQuery}`))) {
  fail("index.html: inconsistent JavaScript build query");
}
if (!mainStyles.filter((value) => !/^https?:/i.test(value)).every((value) => value.includes(`build=${expectedQuery}`))) {
  fail("index.html: inconsistent CSS build query");
}

const allJavaScript = files
  .filter((item) => item.endsWith(".js"))
  .map((item) => fs.readFileSync(item, "utf8"))
  .join("\n");
if (/\beval\s*\(|new\s+Function\s*\(/.test(allJavaScript)) {
  fail("Dynamic JavaScript evaluation remains");
}

const release = JSON.parse(read("release-v620.json"));
if (release.version !== expectedVersion || release.release !== expectedVersion) fail("release-v620.json: version mismatch");
if (release.build !== expectedBuild || release.cache_build_key !== expectedCache) fail("release-v620.json: build mismatch");
if (release.production !== true) fail("release-v620.json: production flag is not true");

const versionFiles = [
  "config/app-config.js",
  "js/extracted/core/bootstrap-flags-v620.js",
  "js/extracted/core/00-build-info.js",
  "js/extracted/core/pwa-update-v600.js",
  "js/extracted/release/sona3-v620-release.js",
  "service-worker.js",
];
for (const relative of versionFiles) {
  const source = read(relative);
  if (!source.includes(expectedVersion)) fail(`${relative}: missing ${expectedVersion}`);
  if (!source.includes(expectedBuild) && !source.includes(expectedCache)) fail(`${relative}: missing current build`);
}

const versionOwner = read("js/extracted/release/sona3-v620-release.js");
// Canonical marker is checked against every active delivery identity; drift blocks release.
if(marker.schemaVersion!==2||marker.projectId!=="sona3"||marker.platform!=="web"||!/^\d+\.\d+\.\d+$/.test(marker.versionName)||!Number.isSafeInteger(marker.versionCode)||marker.versionCode<=0)fail("Invalid canonical release identity");
if(JSON.parse(read("package.json")).version!==marker.versionName||JSON.parse(read("manifest.json")).version!==expectedVersion)fail("Package/PWA version drift");
const gradle=read("platform/android/app/build.gradle");
if(!gradle.includes("versionCode "+marker.versionCode+"; versionName '"+marker.versionName+"'"))fail("Android version drift");
if(!read("shared/appcore.js").includes("version:'"+marker.versionName+"', buildNumber:"+marker.versionCode))fail("AppCore version drift");
if(!read("service-worker.js").includes("SONA3_WEB_VERSION_CODE = "+marker.versionCode+";")||!read("service-worker.js").includes('SONA3_SW_VERSION = "'+expectedCache+'"'))fail("Worker version drift");
if(!versionOwner.includes('DEFAULT_VERSION = "'+expectedVersion+'"'))fail("Runtime version drift");
for(const id of ["loginVersionBadge","sidebarVersionBadge","homeVersionChip","designAppVersion"]){const line=mainHtml.split("\n").find(l=>l.includes('id="'+id+'"'));if(!line?.includes(expectedVersion))fail("Static version drift: "+id);}
if(!read("developer-center/js/extracted/developer-center/admin/system-operation-center-rebuild.js").includes("var expected='"+expectedVersion+"'"))fail("Developer diagnostics version drift");
if (/localStorage\.getItem\(["']sona3\.runtime\.version/.test(versionOwner)) {
  fail("Runtime version owner reads a localStorage version");
}
if (!versionOwner.includes("version !== DEFAULT_VERSION")) fail("Runtime version lock is missing");
if (!mainHtml.includes('id="designAppVersion"') || !mainHtml.includes("readonly aria-readonly=\"true\"")) {
  fail("Design version field is not immutable");
}

const eventModule = read("js/extracted/core/declarative-events-v620.js");
for (const match of mainHtml.matchAll(/data-sona3-on[a-z]+="([^"]+)"/gi)) {
  if (!new RegExp(`\\b${match[1]}\\s*:`).test(eventModule)) {
    fail(`Declarative event ${match[1]} has no implementation`);
  }
}

const distributionBridge = read("js/extracted/core/app/04-distribution-supabase-v534.js");
const runtimeOwner = read("js/extracted/sona3-v526-runtime-owner.js");
const v619 = read("js/extracted/release/sona3-v619-release.js");
if (!distributionBridge.includes("window.SONA3_DISTRIBUTION = Object.freeze")) fail("Distribution owner is missing");
if (!runtimeOwner.includes("ownedDeliverySwitch") || !runtimeOwner.includes("window.SONA3_DISTRIBUTION.switchTab")) {
  fail("Runtime owner can overwrite the distribution owner");
}
if (!v619.includes("window.switchDeliveryTab=window.SONA3_DISTRIBUTION.switchTab")) {
  fail("Release compatibility layer can overwrite the distribution owner");
}

const caseWrites = read("js/extracted/core/supabase-write-bridge-v069.js");
const guard = read("js/extracted/core/security/permission-guard-v600.js");
if (!caseWrites.includes("__sona3Owner") || !caseWrites.includes("__SONA3_CASE_WRITE_OWNER__")) {
  fail("Case write ownership metadata is missing");
}
if (!guard.includes("wrapped.__sona3Owner = fn.__sona3Owner")) fail("Permission guard does not preserve case ownership");

const deliveryUi = read("js/extracted/features/distribution/distribution-core-v534.js");
const notifications = read("js/extracted/features/notifications/notifications.js");
if (!deliveryUi.includes('document.addEventListener("toggle"')) fail("Distribution cold-toggle listener is missing");
if (!notifications.includes('document.addEventListener("toggle"')) fail("Notification cold-toggle listener is missing");

const developerBootstrap = read("developer-center/js/extracted/developer-center/standalone-soc.js");
const developerCore = read("developer-center/js/extracted/developer-center/admin/system-operation-center-rebuild.js");
if (!developerBootstrap.includes("validateOwnerSession") || !developerBootstrap.includes("/auth/v1/user")) {
  fail("Developer center does not verify the Supabase user");
}
if (!developerBootstrap.includes("profileUserId") || !developerBootstrap.includes("__SONA3_DEV_OWNER_VERIFIED__=true")) {
  fail("Developer center identity/owner verification is incomplete");
}
if (!developerCore.includes("__SONA3_DEV_CONTEXT__") || !developerCore.includes("if(!isSuperAdmin())")) {
  fail("Developer operations do not require verified server context");
}
if (!developerBootstrap.includes("permissionStamp")) fail("Developer context stamp is not retained");
if (/localStorage\.getItem\([^)]*(?:currentUser|soc\.currentUser|handoffUser)/.test(developerCore)) {
  fail("Developer authorization reads a cached user");
}
if (!developerCore.includes("غير مُختبر") || !developerCore.includes("تحتاج بيئة Staging")) {
  fail("Developer health report does not distinguish unverified backend tests");
}
const adminRender = developerCore.match(/function renderAdminTools\(\)[\s\S]*?\n  function setupAdminToolsSchema/)?.[0] || "";
if (/نسخة احتياطية كاملة|استرجاع إعدادات/.test(adminRender)) {
  fail("Developer center still renders unsupported backup/restore controls");
}

if (/index\.html\?fromDeveloper|fromDeveloperBack/.test(developerBootstrap + developerCore + runtimeOwner)) {
  fail("Developer exit/entry still uses the failing explicit index.html return route");
}
if (!developerBootstrap.includes("history.back()") || !developerBootstrap.includes("window.location.replace('/')")) {
  fail("Developer exit does not use history return with root fallback");
}
for (const label of ["استكمال القوائم الافتراضية","استكمال الأدوار الافتراضية","استعادة الافتراضي","استكمال القوالب الافتراضية"]) {
  const renderOnly = developerCore.match(/function render(?:Lookups|Roles|Identity|Outputs)\([\s\S]*?\n  function /g)?.join("\n") || "";
  if (renderOnly.includes(label)) fail(`Developer center still renders unsupported control: ${label}`);
}
for (const dependency of ["case_form_sections","case_fields","lookup_lists","lookup_options","roles","permissions","role_permissions","system_settings","settings","output_templates","output_template_fields","audit_logs","save_role_definition_v607"]) {
  if (!developerCore.includes(dependency)) fail(`Developer health coverage misses ${dependency}`);
}
if (!fs.existsSync(path.join(root,"tests/developer-center-e2e.mjs")) || !fs.existsSync(path.join(root,"tests/staging-rls.mjs"))) {
  fail("Developer browser/Staging tests are missing");
}

const serviceWorker = read("service-worker.js");
const shellMatch = serviceWorker.match(/const CRITICAL_APP_SHELL = \[([\s\S]*?)\];/);
if (!shellMatch) {
  fail("Service worker critical shell is missing");
} else {
  const shell = new Set([...shellMatch[1].matchAll(/"([^"]+)"/g)].map((match) => match[1].replace(/^\//, "")));
  for (const ref of localRefs(mainHtml)) {
    if (!shell.has(ref.replace(/^\//, ""))) fail(`Service worker shell misses active asset ${ref}`);
  }
}


if (mainHtml.includes('id="sona3AppSplash"') || mainHtml.includes('splash-logo-v619') || mainHtml.includes('splash-bg-v619')) {
  fail("Custom in-app splash is still present");
}
const manifest = JSON.parse(read("manifest.json"));
if (manifest.start_url !== "/" || manifest.id !== "/") fail("PWA start URL/id must use root");
if (shellMatch && /splash-(?:bg|logo)-v619/.test(shellMatch[1])) fail("Service worker still precaches custom splash assets");
const releaseCss = read("css/release/sona3-v619-release.css");
if (!releaseCss.includes("#sidePanel .sidebar-dark-toggle{left:54px!important}")) fail("Sidebar dark-mode/close-button spacing fix is missing");
const detailedResearchSource = read("js/extracted/features/detailed-research/detailed-research.js");
const uiSanitizerSource = read("js/extracted/core/professional-ui-sanitizer-v535.js");
if (!detailedResearchSource.includes("تأكد من قص حدود الصور بشكل ملائم للطباعة.")) fail("Detailed research image guidance is stale");
if (!detailedResearchSource.includes("+ إضافة فرد من العائلة") || !detailedResearchSource.includes("+ إضافة حالة مرضية")) fail("Detailed research compact collection editors are missing");
if (detailedResearchSource.includes('data-dr-table="family"') || detailedResearchSource.includes('data-dr-table="patients"')) fail("Detailed research horizontal sub-tables remain");
if (!detailedResearchSource.includes("هل الديون مجدولة شهريًا؟")) fail("Debt scheduling label is incorrect");
if (!uiSanitizerSource.includes("MESSAGE_SCOPE_SELECTOR") || uiSanitizerSource.includes("|جدول|")) fail("UI sanitizer can still rewrite static form labels");

const medicalBridgeSource = read("js/extracted/sona3-v085-medical-supabase-bridge.js");
const medicalSaveSegment = medicalBridgeSource.match(/async function saveRemoteForm\(\)\{[\s\S]*?\n  async function deleteRemote/)?.[0] || "";
for (const token of ["fetchWithTimeout", "REQUEST_TIMEOUT_MS", "refreshRemoteAfterSave", "upsertSavedRemoteItem"]) {
  if (!medicalBridgeSource.includes(token)) fail(`Medical save stability misses ${token}`);
}
for (const column of ["expected_cost", "requested_amount", "approved_amount", "paid_amount"]) {
  if (!medicalBridgeSource.includes(`${column}: nullableNumberValue`)) fail(`Medical finance field is not nullable: ${column}`);
}
if (medicalSaveSegment.includes("await loadRemote()")) fail("Medical save still blocks on full list refresh");
if (!fs.existsSync(path.join(root,"tests/medical-save-flow.mjs"))) fail("Medical save browserless regression test is missing");

const bundleManifest = JSON.parse(read("scripts/runtime-bundle-sources.json"));
const expectedCssBundle = bundleManifest.css.map((relative) =>
  `/* ===== ${relative} ===== */\n${read(relative)}\n`
).join("\n");
const expectedJsBundle = bundleManifest.js.map((relative) =>
  `/* ===== ${relative} ===== */\n${read(relative)};\n`
).join("\n");
if (read("dist/sona3-v620-runtime.css") !== expectedCssBundle) fail("Runtime CSS bundle is stale");
if (read("dist/sona3-v620-runtime.js") !== expectedJsBundle) fail("Runtime JavaScript bundle is stale");

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}

console.log(
  `PASS: ${files.length} files; syntax, references, version lock, permissions, developer guard, distribution owner, bundles and PWA shell are valid.`
);
