(function(){
  "use strict";

  window.SONA3_CONFIG = Object.assign({
    appName: "منظومة حالات صناع الحياة أبو المطامير",
    appShortName: "صناع الحياة",
    // المصدر الوحيد المعتمد لرقم الإصدار في الواجهة. لا تُقرأ قيمة إصدار
    // موروثة من التخزين المحلي عند الإقلاع.
    appVersion: "v6.2.0",
    releaseCode: "v620-20260730-remediation2",

    supabaseUrl: "https://rnliavliecgcfpocriya.supabase.co",
    supabaseAnonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJubGlhdmxpZWNnY2Zwb2NyaXlhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE5NDQ4NDksImV4cCI6MjA5NzUyMDg0OX0.RLARW5ieM487Tyi2Eh-15hg7S_VYHWk8mtG6i1R7Z7I",
    r2WorkerUrl: "https://sona3-images-worker-test.dr-karimelshenawy.workers.dev",

    allowUnsignedImageFallback: false,
    imageSignedUrlTtlSeconds: 300,
    maxImageUploadBytes: 10485760,
    networkTimeoutMs: 20000,
    sessionStageTimeoutMs: 30000,
    startupStageTimeoutMs: 35000,
    startupLoaderWatchdogMs: 25000,
    imageSignTimeoutMs: 8000,

    caseResultsPageSize: 50,
    caseExportPageSize: 500,
    caseExportMaxRows: 100000,
    supabaseSearchLimit: 500,
    enableServerSideCasePaging: true,
    strictSupabaseOnly: true,
    enableMedicalLocalFallback: false,
    allowGoogleDriveImageFallback: false,

    enableAppsScriptLegacy: false,
    enableAppsScriptLegacyRead: false,
    enableAppsScriptLegacyWrite: false,
    enableAppsScriptCaseWrite: false,
    appsScriptDisabledPermanently: true
  }, window.SONA3_CONFIG || {}, {
    // قيمتا البناء لا تقبلان override من أي إعداد موروث.
    appVersion: "v6.2.0",
    releaseCode: "v620-20260730-remediation2"
  });
})();
