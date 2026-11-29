/* AppCore boundary remains inactive until sona3 is registered in AppCore's allowlist. */
(function (global) {
  'use strict';
  const identity = Object.freeze({projectId: 'sona3', baselineVersion: '6.2.0', platform: global.Sona3Platform.id});
  const defaults = Object.freeze({maintenance: false, flags: {}, source: 'local'});
  global.Sona3AppCore = Object.freeze({
    identity,
    async readConfig() { return defaults; },
    async registerDevice() { return {status: 'pending', reason: 'AppCore platform registration required'}; },
    async reportHealth() { return {status: 'pending', reason: 'AppCore platform registration required'}; }
  });
})(window);
