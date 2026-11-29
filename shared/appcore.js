/* Public AppCore v1 config client; no user or case information is transmitted. */
(function (global) {
  'use strict';
  const projectId = 'sona3';
  const platform = global.Sona3Platform.id;
  const identity = Object.freeze({projectId, platform, version: '6.2.1-dev', buildNumber: 62001});
  const endpoint = 'https://appcore-poc.dr-karimelshenawy.workers.dev/api/v1/apps/sona3/' + platform + '/config';
  const cacheKey = 'appcore:v1:sona3:' + platform;
  const defaults = () => ({maintenance:false, flags:{}, revision:0, source:'local'});
  function validate(value, now) {
    if (!value || typeof value !== 'object' || Array.isArray(value) ||
        Object.keys(value).sort().join(',') !== ['schemaVersion','projectId','platform','revision','expiresAt','maintenance','flags'].sort().join(',') ||
        value.schemaVersion !== 1 || value.projectId !== projectId || value.platform !== platform ||
        !Number.isSafeInteger(value.revision) || value.revision < 1 ||
        !Number.isSafeInteger(value.expiresAt) || value.expiresAt <= now || value.expiresAt > now + 86400000 ||
        typeof value.maintenance !== 'boolean' || !value.flags || typeof value.flags !== 'object' ||
        Array.isArray(value.flags) || Object.keys(value.flags).length > 50) throw Error('Invalid AppCore config');
    for (const [key, flag] of Object.entries(value.flags)) {
      if (!/^[a-z][a-z0-9_]{0,39}$/.test(key) || typeof flag !== 'boolean' || ['constructor','prototype'].includes(key)) throw Error('Invalid AppCore flag');
    }
    return value;
  }
  async function readConfig({fetchImpl=global.fetch.bind(global), storage=global.localStorage, now=Date.now()}={}) {
    let previous;
    try { previous = validate(JSON.parse(storage.getItem(cacheKey)), now); } catch (_) {}
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      let response;
      try { response = await fetchImpl(endpoint, {credentials:'omit', redirect:'error', cache:'no-store', signal:controller.signal}); }
      finally { clearTimeout(timer); }
      if (!response.ok) throw Error('AppCore unavailable');
      const current = validate(await response.json(), now);
      if (previous && current.revision < previous.revision) throw Error('Stale revision');
      try { storage.setItem(cacheKey, JSON.stringify(current)); } catch (_) {}
      return {...current, source:'network'};
    } catch (_) { return previous ? {...previous, source:'cache'} : defaults(); }
  }
  global.Sona3AppCore = Object.freeze({
    identity, readConfig,
    async registerDevice() { return {status:'pending', reason:'No verified scoped device registration protocol'}; },
    async reportHealth() { return {status:'pending', reason:'No anonymous telemetry ingestion protocol'}; }
  });
})(window);
