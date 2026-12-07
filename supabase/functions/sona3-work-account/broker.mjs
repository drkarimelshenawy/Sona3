const encoder = new TextEncoder();
const timestamp = () => Math.floor(Date.now() / 1000);
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const segment = /^[A-Za-z0-9_-]+$/;
const b64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)))
  .replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
const jsonSegment = obj => b64(encoder.encode(JSON.stringify(obj)));
const hexBytes = value => /^(?:[a-f\d]{2}){32}$/i.test(value)
  ? Uint8Array.from(value.match(/../g), x => parseInt(x, 16)) : null;
const key = bytes => crypto.subtle.importKey("raw", bytes, {name:"HMAC",hash:"SHA-256"}, false, ["sign"]);
const digest = async (k, value) => b64(await crypto.subtle.sign("HMAC", k, encoder.encode(value)));

function parsedTokenClaims(token) {
  const parts = token.split(".");
  if (parts.length !== 3 || !parts.every(part => segment.test(part))) return null;
  try {
    const raw = atob(parts[1].replace(/-/g, "+").replace(/_/g, "/"));
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(raw, c => c.charCodeAt(0))));
  } catch { return null; }
}

function freshPasswordSession(claims, userId, issuer, now) {
  if (!claims || !uuid.test(userId ?? "") || claims.sub !== userId ||
      claims.iss !== issuer || claims.role !== "authenticated" ||
      !uuid.test(claims.session_id ?? "") || !Number.isSafeInteger(claims.iat) ||
      claims.iat > now + 15 || claims.iat < now - 300 ||
      !Number.isSafeInteger(claims.exp) || claims.exp <= now) return null;
  const password = Array.isArray(claims.amr) && claims.amr.find(
    item => item?.method === "password" && Number.isSafeInteger(item.timestamp) &&
      item.timestamp >= now - 300 && item.timestamp <= now + 15);
  return password ? { id:claims.session_id, authenticatedAt:password.timestamp } : null;
}

function safeUrl(raw, pathname) {
  try {
    const url = new URL(raw);
    if (url.protocol === "https:" && !url.username && !url.password && !url.search && !url.hash && url.pathname === pathname)
      return url;
  } catch {}
  return null;
}

export function createSona3WorkAccountBroker(config, fetchImpl = fetch, now = timestamp) {
  const supabase = safeUrl(config.supabaseUrl, "/");
  const recipient = safeUrl(config.receiverUrl, "/api/v1/apps/sona3/work-account");
  const signatureKey = hexBytes(config.signingKeyHex ?? "");
  const identityKey = hexBytes(config.idKeyHex ?? "");
  const enabled = config.enabled === true && !!supabase && !!recipient && !!signatureKey && !!identityKey &&
    config.signingKeyHex.toLowerCase() !== config.idKeyHex.toLowerCase() &&
    typeof config.publishableKey === "string" && !!config.publishableKey;
  const platforms = new Map();
  for (const [platform, origins] of [["web", config.webOrigins], ["android", config.androidOrigins]]) {
    for (const origin of origins ?? []) {
      if (!safeUrl(origin, "/") || new URL(origin).origin !== origin || platforms.has(origin))
        throw new Error("Invalid or duplicate Sona3 work account origin");
      platforms.set(origin, platform);
    }
  }
  return async function report(request) {
    const origin = request.headers.get("Origin");
    const platform = platforms.get(origin);
    const headers = {"Cache-Control":"no-store", "Vary":"Origin", ...(platform ? {
      "Access-Control-Allow-Origin":origin, "Access-Control-Allow-Methods":"POST, OPTIONS",
      "Access-Control-Allow-Headers":"Authorization, Content-Type, apikey",
    } : {})};
    const send = status => new Response(null, {status,headers});
    if (!enabled) return send(404);
    if (!platform) return send(403);
    if (request.method === "OPTIONS") return send(204);
    if (request.method !== "POST") return send(405);

    const token = /^Bearer ([A-Za-z0-9_.-]{20,8192})$/.exec(request.headers.get("Authorization") ?? "")?.[1];
    if (!token) return send(401);
    const size = request.headers.get("Content-Length");
    if (size !== null && Number(size) > 128) return send(400);
    let body;
    try {
      if (!request.body) return send(400);
      const reader = request.body.getReader();
      let length = 0;
      const decoder = new TextDecoder("utf-8", {fatal:true});
      let text = "";
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        length += chunk.value.byteLength;
        if (length > 128) { await reader.cancel(); return send(400); }
        text += decoder.decode(chunk.value, {stream:true});
      }
      body = JSON.parse(text + decoder.decode());
    } catch { return send(400); }
    if (!body || Object.keys(body).length !== 1 || !Number.isSafeInteger(body.versionCode) ||
        body.versionCode < 1 || body.versionCode > 2147483647) return send(400);
    const supHeaders = {"apikey":config.publishableKey, "Authorization":"Bearer " + token};
    const get = path => fetchImpl(new URL(path, supabase), {
      method:"GET", headers:supHeaders, redirect:"error", signal:AbortSignal.timeout(7000),
    });
    try {
      // Supabase Auth cryptographically verifies this project’s token. Never use
      // decoded claims without first receiving the matching authenticated user.
      const auth = await get("/auth/v1/user");
      if (!auth.ok) return send(auth.status === 401 || auth.status === 403 ? 401 : 502);
      const user = await auth.json();
      const session = freshPasswordSession(parsedTokenClaims(token), user.id, supabase.origin + "/auth/v1", now());
      if (!session) return send(409);
      const res = await get("/rest/v1/profiles?select=id,display_name,username,is_active,deleted_at&id=eq." + encodeURIComponent(user.id) + "&limit=1");
      if (!res.ok) return send(502);
      const rows = await res.json();
      const profile = Array.isArray(rows) && rows.length === 1 ? rows[0] : null;
      if (profile?.id !== user.id || profile.is_active !== true || profile.deleted_at !== null) return send(403);
      const name = [profile.display_name, profile.username].find(value => typeof value === "string" && value.trim());
      const displayName = name?.trim().normalize("NFC");
      if (!displayName || Array.from(displayName).length > 120 || /[\p{Cc}\p{Cf}]/u.test(displayName)) return send(422);

      const stableKey = await key(identityKey);
      const sub = await digest(stableKey, "sona3-staff:" + user.id);
      const jti = await digest(stableKey, "sona3-session:" + user.id + ":" + session.id + ":" + session.authenticatedAt);
      const iat = now();
      const input = jsonSegment({alg:"HS256",typ:"JWT"}) + "." + jsonSegment({
        iss:"sona3-supabase-broker",aud:"appcore:sona3:work-account",sub,iat,exp:iat + 60,jti,
        displayName,platform,versionCode:body.versionCode,
      });
      const signature = await digest(await key(signatureKey), input);
      const received = await fetchImpl(recipient, {
        method:"POST", headers:{"Authorization":"Bearer " + input + "." + signature},
        redirect:"error",signal:AbortSignal.timeout(7000),
      });
      return send(received.ok ? 204 : 502);
    } catch { return send(502); }
  };
}
