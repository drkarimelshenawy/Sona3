import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const indexPath = path.join(root, "index.html");
const manifestPath = path.join(root, "scripts", "runtime-bundle-sources.json");
const distDir = path.join(root, "dist");
const cssOutput = "dist/sona3-v620-runtime.css";
const jsOutput = "dist/sona3-v620-runtime.js";
const releaseIdentity = JSON.parse(fs.readFileSync(path.join(root,"version.json"),"utf8"));
const buildQuery = `v${releaseIdentity.versionName}-b${releaseIdentity.versionCode}`;

function unique(values) {
  return [...new Set(values)];
}

function sourcePath(value) {
  return value.split("?")[0].replace(/^\/+/, "");
}

function discoverSources(html) {
  const css = unique(
    [...html.matchAll(/<link\b[^>]*\bhref="(css\/(?:extracted|release)\/[^"]+\.css(?:\?[^"]*)?)"[^>]*>/gi)]
      .map((match) => sourcePath(match[1]))
  );
  const bodyRuntimeStart = html.indexOf("LOCAL LIBRARY");
  const runtimeHtml = bodyRuntimeStart >= 0 ? html.slice(bodyRuntimeStart) : html;
  const js = unique(
    [...runtimeHtml.matchAll(/<script\b[^>]*\bsrc="(js\/[^"]+\.js(?:\?[^"]*)?)"[^>]*><\/script>/gi)]
      .map((match) => sourcePath(match[1]))
  );
  if (!css.length || !js.length) {
    throw new Error("تعذر اكتشاف ملفات التشغيل من index.html.");
  }
  return { css, js };
}

function readManifest(html) {
  if (fs.existsSync(manifestPath)) {
    return JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  }
  const manifest = discoverSources(html);
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}

function joinSources(files, kind) {
  return files.map((relative) => {
    const absolute = path.join(root, relative);
    if (!fs.existsSync(absolute)) {
      throw new Error(`ملف مصدر مفقود: ${relative}`);
    }
    const content = fs.readFileSync(absolute, "utf8");
    const boundary = kind === "js" ? ";\n" : "\n";
    return `/* ===== ${relative} ===== */\n${content}${boundary}`;
  }).join("\n");
}

function activateBundles(html, manifest) {
  const cssTag = `<link rel="stylesheet" href="${cssOutput}?build=${buildQuery}">`;
  const jsTag = `<script src="${jsOutput}?build=${buildQuery}"></script>`;

  let cssInserted = html.includes(cssTag);
  for (const relative of manifest.css) {
    const escaped = relative.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(
      `<link\\b[^>]*\\bhref="${escaped}(?:\\?[^"]*)?"[^>]*>\\s*`,
      "i"
    );
    html = html.replace(pattern, () => {
      if (cssInserted) return "";
      cssInserted = true;
      return `${cssTag}\n`;
    });
  }

  let jsInserted = html.includes(jsTag);
  for (const relative of manifest.js) {
    const escaped = relative.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(
      `<script\\b[^>]*\\bsrc="${escaped}(?:\\?[^"]*)?"[^>]*><\\/script>\\s*`,
      "i"
    );
    html = html.replace(pattern, () => {
      if (jsInserted) return "";
      jsInserted = true;
      return `${jsTag}\n`;
    });
  }

  if (!cssInserted || !jsInserted) {
    throw new Error("تعذر تفعيل حزم التشغيل داخل index.html.");
  }
  return html;
}

let html = fs.readFileSync(indexPath, "utf8");
const manifest = readManifest(html);
fs.mkdirSync(distDir, { recursive: true });
fs.writeFileSync(path.join(root, cssOutput), joinSources(manifest.css, "css"));
fs.writeFileSync(path.join(root, jsOutput), joinSources(manifest.js, "js"));
html = activateBundles(html, manifest);
fs.writeFileSync(indexPath, html);

console.log(
  `Built ${cssOutput} from ${manifest.css.length} files and ${jsOutput} from ${manifest.js.length} files.`
);
