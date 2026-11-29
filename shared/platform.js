/* Shared runtime boundary; existing business/UI bundles run unchanged on both platforms. */
(function (global) {
  'use strict';
  const android = Boolean(global.Sona3Native && typeof global.Sona3Native.platform === 'function');
  const platform = android ? 'android' : 'web';
  const unsupported = async () => ({status: 'pending', reason: 'Native adapter unavailable'});
  global.Sona3Platform = Object.freeze({
    id: platform,
    capabilities: Object.freeze({camera: android, files: android, notifications: false, secureStorage: false}),
    selectFile: unsupported,
    notify: unsupported,
    update: unsupported,
    print: async () => { if(android) global.Sona3Native.printPage(); else global.print(); },
    networkOnline: () => android ? global.Sona3Native.networkOnline() : navigator.onLine,
    onNetworkChange: callback => {
      const handler = () => callback(navigator.onLine);
      global.addEventListener('online', handler);
      global.addEventListener('offline', handler);
      return () => { global.removeEventListener('online', handler); global.removeEventListener('offline', handler); };
    }
  });
})(window);
