/* ============================================================
   Azkar V476 — Stable Lock + Legacy Cleanup
   Behavior-preserving module relocation from V435 split patches.
   This file must load after app.js and before the feature/UI modules.
   ============================================================ */

window.__PATCHES_SINGLE_FILE_BUILD = {
    build: 'V418_FINAL_SAFETY_CLEANUP',
    version: '6.0.6',
    sidebarOwner: 'v417UnifiedSidebarOwner',
    permissionsOwner: 'v443CoreSplitOwners',
    distributionUxOwner: 'v415DistributionUxOwner',
    recentPrintOwner: 'v416RecentCasesAndPrintOwner',
    sidebarCleanupOwner: 'v417UnifiedSidebarOwner',
    finalSafetyOwner: 'v418FinalSafetyLayer',
    splitStatus: 'module-relocated'
};

window.__PATCHES_SPLIT_BUILD = {
    build: 'V443_CORE_UI_BATCH',
    source: 'V418_FINAL_SAFETY_CLEANUP',
    previousBatch: 'V439_MODULES_BATCH',
    splitStatus: 'core-ui-modules',
    files: 13,
    modules: [
        'js/core/01-core-runtime.js',
        'js/core/02-version-dark-mode.js',
        'js/core/03-permissions-distribution.js',
        'js/ui/dark-mode.js',
        'js/core/04-user-role-preset.js',
        'js/core/05-core-finalize.js',
        'js/features/print/mobile-print-preview.js',
        'js/features/distribution/distribution-ux.js',
        'js/compat/legacy-compatibility.js',
        'js/features/recent-cases/recent-cases-print.js',
        'js/ui/sidebar.js',
        'js/core/99-final-safety-layer.js'
    ]
};

window.__AZKAR_MODULES_BUILD = {
    build: 'V443_CORE_UI_BATCH',
    mode: 'source-modules',
    cssMode: 'split-css',
    patchesMode: 'domain-modules',
    serviceWorkerVersion: 'V467_HOSTING_READY_BATCH'
};


window.__AZKAR_CORE_UI_BUILD = {
    build: 'V443_CORE_UI_BATCH',
    source: 'V439_MODULES_BATCH',
    coreSplit: [
        'runtime',
        'version-dark-mode',
        'permissions-distribution',
        'dark-mode-ui-bridge',
        'role-presets',
        'final-bindings'
    ],
    behavior: 'preserve-global-functions'
};


window.__AZKAR_EVENTS_BUILD = {
    build: 'V451_EVENTS_MIGRATION_BATCH',
    source: 'V447_HTML_CLEANUP_BATCH',
    owner: 'v451EventDelegationOwner',
    migratedInlineClicks: 'sidebar-header-home-navigation',
    behavior: 'preserve-global-functions-and-call-order'
};


window.__AZKAR_FEATURE_MODULES_BUILD = {
    build: 'V455_FEATURE_MODULES_BATCH',
    source: 'V451_EVENTS_MIGRATION_BATCH',
    migrationType: 'path-only-domain-module-rehome',
    activeModulePaths: [
        'js/core/api.js',
        'js/core/auth.js',
        'js/features/images/images.js',
        'js/features/cases/cases.js',
        'js/admin/settings.js',
        'js/admin/users.js',
        'js/admin/role-structure-region-manager-v492.js',
        'js/features/regions/regions.js',
        'js/features/reports/reports.js',
        'js/features/distribution/distribution-core-v534.js',
        'js/features/notifications/notifications.js',
        'js/core/app/*.js',
        'js/features/recent-cases/recent-cases-print.js'
    ],
    legacyRootFiles: 'preserved-not-loaded',
    behavior: 'byte-identical-source-relocation-with-same-load-order'
};

window.__AZKAR_CSS_CLEANUP_BUILD = {
    build: 'V459_CSS_CLEANUP_BATCH',
    source: 'V455_FEATURE_MODULES_BATCH',
    migrationType: 'css-path-only-semantic-folder-map',
    activeCssIndex: 'css/index.css',
    activeCssFiles: 20,
    behavior: 'byte-identical-css-relocation-with-same-import-order'
};


window.__AZKAR_PWA_HARDENING_BUILD = {
    build: 'V463_PWA_HARDENING_BATCH',
    source: 'V459_CSS_CLEANUP_BATCH',
    serviceWorkerVersion: 'V467_HOSTING_READY_BATCH',
    changes: [
        'resilient-per-asset-precache',
        'offline-html-fallback',
        'old-cache-cleanup',
        'navigation-preload-when-supported',
        'service-worker-localhost-127-registration'
    ],
    behavior: 'pwa-cache-update-hardening-without-html-dom-changes'
};


window.__AZKAR_HOSTING_READY_BUILD = {
    build: 'V467_HOSTING_READY_BATCH',
    source: 'V463_PWA_HARDENING_BATCH',
    hostingTargets: ['Simple HTTP Server', 'Firebase Hosting', 'Netlify', 'GitHub Pages'],
    addedFiles: [
        'firebase.json',
        'netlify.toml',
        '_headers',
        '_redirects',
        '.nojekyll',
        'package.json',
        'README_HOSTING.md',
        'DEPLOYMENT_CHECKLIST.md',
        'HOSTING_ROOT_CHECK.txt'
    ],
    serviceWorkerVersion: 'V467_HOSTING_READY_BATCH',
    behavior: 'hosting-config-and-documentation-without-dom-or-feature-logic-changes'
};

window.__AZKAR_PRODUCTION_RELEASE_BUILD = {
    build: 'V471_RUNTIME_FIX_BATCH',
    source: 'V467_HOSTING_READY_BATCH',
    releaseType: 'production-clean-package',
    removedDevelopmentArtifacts: true,
    removedLegacyRootDuplicates: true,
    serviceWorkerVersion: 'V474_APP_SPLIT_BATCH',
    behavior: 'production-packaging-cleanup-without-dom-css-or-feature-logic-changes'
};

if(window.__AZKAR_MODULES_BUILD){
    window.__AZKAR_MODULES_BUILD.serviceWorkerVersion = 'V471_RUNTIME_FIX_BATCH';
}
if(window.__AZKAR_PWA_HARDENING_BUILD){
    window.__AZKAR_PWA_HARDENING_BUILD.serviceWorkerVersion = 'V471_RUNTIME_FIX_BATCH';
}
if(window.__AZKAR_HOSTING_READY_BUILD){
    window.__AZKAR_HOSTING_READY_BUILD.serviceWorkerVersion = 'V471_RUNTIME_FIX_BATCH';
}
window.__AZKAR_APP_SPLIT_BUILD = {
    build: 'V474_APP_SPLIT_BATCH',
    source: 'V471_RUNTIME_FIX_BATCH',
    migrationType: 'app-js-behavior-preserving-top-level-split',
    originalReference: 'removed-after-v474-runtime-test-and-byte-match',
    activeAppModules: [
        'js/core/app/00-early-globals-loader.js',
        'js/core/app/01-permissions-sidebar-settings.js',
        'js/core/app/02-regions-loading.js',
        'js/core/app/03-tabs-pwa-bootstrap.js',
        'js/core/app/04-distribution-supabase-v534.js',
        'js/core/app/05-background-operations-center.js',
        'js/core/app/06-final-safe-queue-patch.js',
        'js/core/app/07-distribution-performance-api.js',
        'js/core/app/08-frontend-performance-layer.js',
        'js/core/app/09-missing-performance-fixes.js'
    ],
    behavior: 'active-app-modules-concatenate-byte-identical-to-v471-app-js',
    serviceWorkerVersion: 'V474_APP_SPLIT_BATCH'
};

if(window.__AZKAR_MODULES_BUILD){
    window.__AZKAR_MODULES_BUILD.serviceWorkerVersion = 'V474_APP_SPLIT_BATCH';
}
if(window.__AZKAR_PWA_HARDENING_BUILD){
    window.__AZKAR_PWA_HARDENING_BUILD.serviceWorkerVersion = 'V474_APP_SPLIT_BATCH';
}
if(window.__AZKAR_HOSTING_READY_BUILD){
    window.__AZKAR_HOSTING_READY_BUILD.serviceWorkerVersion = 'V474_APP_SPLIT_BATCH';
}
if(window.__AZKAR_PRODUCTION_RELEASE_BUILD){
    window.__AZKAR_PRODUCTION_RELEASE_BUILD.serviceWorkerVersion = 'V474_APP_SPLIT_BATCH';
}


window.__AZKAR_V476_STABLE_LOCK_BUILD = {
    build: 'V476_STABLE_LOCK_LEGACY_CLEANUP',
    source: 'V474_APP_SPLIT_BATCH',
    releaseType: 'stable-lock-plus-legacy-cleanup',
    stableBase: 'V474_APP_SPLIT_BATCH tested OK by user',
    appJsSplit: true,
    appReferenceRemovedAfterChecksumMatch: true,
    appSplitReferenceSha256: '355731031b89f7ceb19a26aa8d49f1cfdbbb651eff6b7d541726aeab97e753e4',
    removedInactiveFiles: [
        "APP_SPLIT_MANIFEST_V474.json",
        "README_V471_RUNTIME_FIX_BATCH.md",
        "README_V474_APP_SPLIT_BATCH.md",
        "RELEASE_V470_PRODUCTION_RELEASE.json",
        "RELEASE_V471_RUNTIME_FIX_BATCH.json",
        "RELEASE_V474_APP_SPLIT_BATCH.json",
        "VALIDATION_V470.txt",
        "VALIDATION_V471.txt",
        "VALIDATION_V474.txt",
        "style.css",
        "js/core/app.v471.single-file.reference.js",
        "js/features/recent-cases-print.js"
],
    activeAppModules: [
        'js/core/app/00-early-globals-loader.js',
        'js/core/app/01-permissions-sidebar-settings.js',
        'js/core/app/02-regions-loading.js',
        'js/core/app/03-tabs-pwa-bootstrap.js',
        'js/core/app/04-distribution-supabase-v534.js',
        'js/core/app/05-background-operations-center.js',
        'js/core/app/06-final-safe-queue-patch.js',
        'js/core/app/07-distribution-performance-api.js',
        'js/core/app/08-frontend-performance-layer.js',
        'js/core/app/09-missing-performance-fixes.js'
    ],
    activeCssEntry: 'css/index.css',
    serviceWorkerVersion: 'V476_STABLE_LOCK_LEGACY_CLEANUP',
    behavior: 'documentation-stable-lock-and-inactive-reference-cleanup-without-dom-or-feature-logic-changes'
};

[
    '__AZKAR_MODULES_BUILD',
    '__AZKAR_PWA_HARDENING_BUILD',
    '__AZKAR_HOSTING_READY_BUILD',
    '__AZKAR_PRODUCTION_RELEASE_BUILD',
    '__AZKAR_APP_SPLIT_BUILD'
].forEach(function(key){
    if(window[key]){
        window[key].serviceWorkerVersion = 'V476_STABLE_LOCK_LEGACY_CLEANUP';
    }
});
if(window.__AZKAR_APP_SPLIT_BUILD){
    window.__AZKAR_APP_SPLIT_BUILD.stableLockedBy = 'V476_STABLE_LOCK_LEGACY_CLEANUP';
    window.__AZKAR_APP_SPLIT_BUILD.originalReference = 'removed-after-v474-runtime-test-and-byte-match';
}

window.__AZKAR_V477_SIDEBAR_LAYER_HOTFIX_BUILD = {
    build: 'V477_SIDEBAR_LAYER_HOTFIX',
    source: 'V476_STABLE_LOCK_LEGACY_CLEANUP',
    fixType: 'css-layer-hotfix',
    changedFiles: [
        'css/overrides/sidebar-layer-hotfix-v477.css',
        'css/index.css',
        'service-worker.js',
        'js/core/00-build-info.js'
    ],
    affectedArea: 'mobile-sidebar-layering-only',
    reason: 'app-shell-top user/sync card was rendered above the opened sidebar because it had z-index 200100 while sidePanel was lower',
    behavior: 'no-dom-no-feature-logic-change',
    serviceWorkerVersion: 'V477_SIDEBAR_LAYER_HOTFIX'
};

[
    '__AZKAR_MODULES_BUILD',
    '__AZKAR_PWA_HARDENING_BUILD',
    '__AZKAR_HOSTING_READY_BUILD',
    '__AZKAR_PRODUCTION_RELEASE_BUILD',
    '__AZKAR_APP_SPLIT_BUILD',
    '__AZKAR_V476_STABLE_LOCK_BUILD'
].forEach(function(key){
    if(window[key]){
        window[key].serviceWorkerVersion = 'V477_SIDEBAR_LAYER_HOTFIX';
    }
});

window.__AZKAR_V478_UX_PERFORMANCE_BUILD = {
    build: 'V478_UX_PERFORMANCE_BATCH',
    source: 'V477_SIDEBAR_LAYER_HOTFIX',
    changeType: 'targeted-ux-performance-batch',
    changedFiles: [
        'index.html',
        'css/index.css',
        'css/overrides/ux-performance-v478.css',
        'js/ui/ux-performance-v478.js',
        'js/core/00-build-info.js',
        'service-worker.js'
    ],
    features: [
        'distribution instant tab shell plus lazy/chunked rendering',
        'review/direct delivery rows rendered in limited batches',
        'print preview generated on demand instead of automatic heavy preview',
        'newly queued added case appears immediately in recent cases list',
        'delivery status buttons stay on one compact row on mobile',
        'lite capped compact toasts and notification bars'
    ],
    serviceWorkerVersion: 'V478_UX_PERFORMANCE_BATCH',
    behavior: 'targeted-ui-performance-without-data-schema-or-backend-contract-changes'
};

[
    '__AZKAR_MODULES_BUILD',
    '__AZKAR_PWA_HARDENING_BUILD',
    '__AZKAR_HOSTING_READY_BUILD',
    '__AZKAR_PRODUCTION_RELEASE_BUILD',
    '__AZKAR_APP_SPLIT_BUILD',
    '__AZKAR_V476_STABLE_LOCK_BUILD',
    '__AZKAR_V477_SIDEBAR_LAYER_HOTFIX_BUILD'
].forEach(function(key){
    if(window[key]){
        window[key].serviceWorkerVersion = 'V478_UX_PERFORMANCE_BATCH';
    }
});

window.__AZKAR_V479_HOME_NAV_LOADING_UX_BUILD = {
    build: 'V479_HOME_NAV_LOADING_UX_BATCH',
    source: 'V478_UX_PERFORMANCE_BATCH',
    changeType: 'targeted-home-nav-loading-ux-batch',
    changedFiles: [
        'index.html',
        'css/index.css',
        'css/overrides/home-nav-loading-v479.css',
        'js/core/app/00-early-globals-loader.js',
        'js/ui/sidebar.js',
        'js/ui/home-nav-loading-v479.js',
        'js/core/00-build-info.js',
        'service-worker.js'
    ],
    features: [
        'login Glass Pulse + Progress blocking loader with requested copy',
        'home Distribution & Delivery shortcut visible as compact full-width tile',
        'component loader state on the home Distribution shortcut while opening the section',
        'sidebar Home converted into collapsible group with Search/Add/Manage entries',
        'compact system title card on all non-home pages while preserving full home card'
    ],
    serviceWorkerVersion: 'V479_HOME_NAV_LOADING_UX_BATCH',
    behavior: 'targeted-ui-ux-only-without-backend-or-data-contract-changes'
};

[
    '__AZKAR_MODULES_BUILD',
    '__AZKAR_PWA_HARDENING_BUILD',
    '__AZKAR_HOSTING_READY_BUILD',
    '__AZKAR_PRODUCTION_RELEASE_BUILD',
    '__AZKAR_APP_SPLIT_BUILD',
    '__AZKAR_V476_STABLE_LOCK_BUILD',
    '__AZKAR_V477_SIDEBAR_LAYER_HOTFIX_BUILD',
    '__AZKAR_V478_UX_PERFORMANCE_BUILD'
].forEach(function(key){
    if(window[key]){
        window[key].serviceWorkerVersion = 'V479_HOME_NAV_LOADING_UX_BATCH';
    }
});


window.__AZKAR_V480_LOADING_SETTINGS_PRINT_BUILD = {
    build: 'V480_LOADING_SETTINGS_PRINT_BATCH',
    source: 'V479_HOME_NAV_LOADING_UX_BATCH',
    changeType: 'loading-system-settings-grid-manage-pdf-ui-batch',
    changedFiles: [
        'index.html',
        'css/index.css',
        'css/overrides/loading-system-v480.css',
        'js/ui/loading-system-v480.js',
        'js/core/00-build-info.js',
        'service-worker.js'
    ],
    features: [
        'full loading UX map primitives: top progress, component loader, skeleton, empty/retry states, button loaders',
        'settings page navigation converted to responsive card/grid buttons',
        'manage page gets a full-width PDF print preview button under CSV/Excel exports',
        'manage result rendering receives skeleton/empty/retry presentation without data-schema changes',
        'tab navigation and delivery tab switches get lightweight top progress feedback'
    ],
    serviceWorkerVersion: 'V480_LOADING_SETTINGS_PRINT_BATCH',
    behavior: 'ui-loading-and-layout-update-without-backend-or-data-contract-changes'
};

[
    '__AZKAR_MODULES_BUILD',
    '__AZKAR_PWA_HARDENING_BUILD',
    '__AZKAR_HOSTING_READY_BUILD',
    '__AZKAR_PRODUCTION_RELEASE_BUILD',
    '__AZKAR_APP_SPLIT_BUILD',
    '__AZKAR_V476_STABLE_LOCK_BUILD',
    '__AZKAR_V477_SIDEBAR_LAYER_HOTFIX_BUILD',
    '__AZKAR_V478_UX_PERFORMANCE_BUILD',
    '__AZKAR_V479_HOME_NAV_LOADING_UX_BUILD'
].forEach(function(key){
    if(window[key]){
        window[key].serviceWorkerVersion = 'V480_LOADING_SETTINGS_PRINT_BATCH';
    }
});


window.__AZKAR_V481_ULTRA_UI_BUILD = {
    build: 'V481_ULTRA_UI_LOADING_HEADER_BATCH',
    source: 'V480_LOADING_SETTINGS_PRINT_BATCH',
    visibleVersion: '5.1.0',
    changes: ['cases-progress-in-header','soft-loading-lite-motion','compact-settings-cards','scroll-compact-glass-user-header']
};

window.__AZKAR_V482_COMPACT_HEADER_STABILITY_BUILD = {
    build: 'V482_COMPACT_HEADER_STABILITY_HOTFIX',
    source: 'V481_ULTRA_UI_LOADING_HEADER_BATCH',
    changeType: 'targeted-compact-header-scroll-stability-hotfix',
    changedFiles: [
        'index.html',
        'css/index.css',
        'css/overrides/compact-header-stability-v482.css',
        'js/ui/compact-header-stability-v482.js',
        'js/core/00-build-info.js',
        'service-worker.js'
    ],
    fixes: [
        'existing top user header stays fixed at the top while compact during scroll',
        'compact header transition uses fade masking instead of width/shape morph jitter',
        'keeps the same sidebar and sync buttons without creating a duplicate header',
        'keeps V481 design settings compatibility for enable/disable and center title'
    ],
    serviceWorkerVersion: 'V482_COMPACT_HEADER_STABILITY_HOTFIX',
    behavior: 'ui-layer-only-hotfix-without-backend-data-or-main-feature-logic-changes'
};

[
    '__AZKAR_MODULES_BUILD',
    '__AZKAR_PWA_HARDENING_BUILD',
    '__AZKAR_HOSTING_READY_BUILD',
    '__AZKAR_PRODUCTION_RELEASE_BUILD',
    '__AZKAR_APP_SPLIT_BUILD',
    '__AZKAR_V476_STABLE_LOCK_BUILD',
    '__AZKAR_V477_SIDEBAR_LAYER_HOTFIX_BUILD',
    '__AZKAR_V478_UX_PERFORMANCE_BUILD',
    '__AZKAR_V479_HOME_NAV_LOADING_UX_BUILD',
    '__AZKAR_V480_LOADING_SETTINGS_PRINT_BUILD',
    '__AZKAR_V481_ULTRA_UI_BUILD'
].forEach(function(key){
    if(window[key]){
        window[key].serviceWorkerVersion = 'V482_COMPACT_HEADER_STABILITY_HOTFIX';
    }
});


window.__AZKAR_V483_SINGLE_HEADER_COMPACT_REWORK_BUILD = {
    build: 'V483_SINGLE_HEADER_COMPACT_REWORK',
    source: 'V482_COMPACT_HEADER_STABILITY_HOTFIX',
    changeType: 'targeted-single-header-compact-rework',
    changedFiles: [
        'index.html',
        'css/index.css',
        'css/overrides/single-header-compact-v483.css',
        'js/ui/single-header-compact-v483.js',
        'js/core/00-build-info.js',
        'service-worker.js'
    ],
    fixes: [
        'uses the same app-shell-top header for both normal and compact states',
        'keeps header sticky from the start to avoid normal-to-fixed scroll jump',
        'replaces full-header fade masking with internal fade between user identity and center title',
        'uses normal readable Cairo/Tahoma/Arial font for the compact title'
    ],
    serviceWorkerVersion: 'V483_SINGLE_HEADER_COMPACT_REWORK',
    behavior: 'ui-layer-only-hotfix-without-backend-data-or-main-feature-logic-changes'
};

[
    '__AZKAR_MODULES_BUILD',
    '__AZKAR_PWA_HARDENING_BUILD',
    '__AZKAR_HOSTING_READY_BUILD',
    '__AZKAR_PRODUCTION_RELEASE_BUILD',
    '__AZKAR_APP_SPLIT_BUILD',
    '__AZKAR_V476_STABLE_LOCK_BUILD',
    '__AZKAR_V477_SIDEBAR_LAYER_HOTFIX_BUILD',
    '__AZKAR_V478_UX_PERFORMANCE_BUILD',
    '__AZKAR_V479_HOME_NAV_LOADING_UX_BUILD',
    '__AZKAR_V480_LOADING_SETTINGS_PRINT_BUILD',
    '__AZKAR_V481_ULTRA_UI_BUILD',
    '__AZKAR_V482_COMPACT_HEADER_STABILITY_BUILD'
].forEach(function(key){
    if(window[key]){
        window[key].serviceWorkerVersion = 'V483_SINGLE_HEADER_COMPACT_REWORK';
    }
});


window.__AZKAR_V484_FIXED_HEADER_FROM_START_BUILD = {
    build: 'V484_FIXED_HEADER_FROM_START_HOTFIX',
    source: 'V483_SINGLE_HEADER_COMPACT_REWORK',
    changeType: 'targeted-fixed-header-from-start-hotfix',
    changedFiles: [
        'index.html',
        'css/index.css',
        'css/overrides/fixed-header-from-start-v484.css',
        'js/ui/fixed-header-from-start-v484.js',
        'js/core/00-build-info.js',
        'service-worker.js'
    ],
    fixes: [
        'keeps the existing top user header fixed from the first rendered frame instead of relying on sticky',
        'reserves stable top spacing for the fixed header to prevent content jumps',
        'keeps the same single header element and uses only internal fade between user identity and compact center title',
        'neutralizes V482 header-wide fading that made the header feel like a replacement element',
        'does not change sidebar, sync, cases, distribution, settings, Apps Script, or data schema logic'
    ],
    serviceWorkerVersion: 'V484_FIXED_HEADER_FROM_START_HOTFIX',
    behavior: 'ui-layer-only-hotfix-without-backend-data-or-main-feature-logic-changes'
};

[
    '__AZKAR_MODULES_BUILD',
    '__AZKAR_PWA_HARDENING_BUILD',
    '__AZKAR_HOSTING_READY_BUILD',
    '__AZKAR_PRODUCTION_RELEASE_BUILD',
    '__AZKAR_APP_SPLIT_BUILD',
    '__AZKAR_V476_STABLE_LOCK_BUILD',
    '__AZKAR_V477_SIDEBAR_LAYER_HOTFIX_BUILD',
    '__AZKAR_V478_UX_PERFORMANCE_BUILD',
    '__AZKAR_V479_HOME_NAV_LOADING_UX_BUILD',
    '__AZKAR_V480_LOADING_SETTINGS_PRINT_BUILD',
    '__AZKAR_V481_ULTRA_UI_BUILD',
    '__AZKAR_V482_COMPACT_HEADER_STABILITY_BUILD',
    '__AZKAR_V483_SINGLE_HEADER_COMPACT_REWORK_BUILD'
].forEach(function(key){
    if(window[key]){
        window[key].serviceWorkerVersion = 'V484_FIXED_HEADER_FROM_START_HOTFIX';
    }
});

window.__AZKAR_V485_PRINT_HEADER_LOADING_BUILD = {
    build: 'V485_PRINT_HEADER_LOADING_BATCH',
    source: 'V484_FIXED_HEADER_FROM_START_HOTFIX',
    changeType: 'targeted-print-header-loading-polish',
    changedFiles: [
        'js/features/reports/reports.js',
        'css/index.css',
        'css/overrides/print-header-loading-v485.css',
        'js/core/00-build-info.js',
        'service-worker.js'
    ],
    fixes: [
        'fixes A4 card-image printing so 4/5/6 means cases per page, each case has front and back side by side',
        'uses a real A4 printable content box so the last case does not spill to a new page because of double page margins',
        'waits for card images before auto-printing the generated print window',
        'uses a more normal readable compact-header title font',
        'makes compact-header internal fade smoother and slower',
        'shows/reserves the cases-loading progress slot inside the system title card on all tabs, preserving card height after loading'
    ],
    serviceWorkerVersion: 'V485_PRINT_HEADER_LOADING_BATCH',
    behavior: 'targeted-ui-and-print-hotfix-without-backend-data-or-schema-changes'
};

[
    '__AZKAR_MODULES_BUILD',
    '__AZKAR_PWA_HARDENING_BUILD',
    '__AZKAR_HOSTING_READY_BUILD',
    '__AZKAR_PRODUCTION_RELEASE_BUILD',
    '__AZKAR_APP_SPLIT_BUILD',
    '__AZKAR_V476_STABLE_LOCK_BUILD',
    '__AZKAR_V477_SIDEBAR_LAYER_HOTFIX_BUILD',
    '__AZKAR_V478_UX_PERFORMANCE_BUILD',
    '__AZKAR_V479_HOME_NAV_LOADING_UX_BUILD',
    '__AZKAR_V480_LOADING_SETTINGS_PRINT_BUILD',
    '__AZKAR_V481_ULTRA_UI_BUILD',
    '__AZKAR_V482_COMPACT_HEADER_STABILITY_BUILD',
    '__AZKAR_V483_SINGLE_HEADER_COMPACT_REWORK_BUILD',
    '__AZKAR_V484_FIXED_HEADER_FROM_START_BUILD'
].forEach(function(key){
    if(window[key]){
        window[key].serviceWorkerVersion = 'V485_PRINT_HEADER_LOADING_BATCH';
    }
});

window.__AZKAR_V486_PRINT_LOADING_HOTFIX_BUILD = {
    build: 'V486_PRINT_LOADING_HOTFIX',
    source: 'V485_PRINT_HEADER_LOADING_BATCH',
    changeType: 'targeted-hotfix-for-print-pagination-and-loading-card-size',
    changedFiles: [
        'js/features/reports/reports.js',
        'css/overrides/print-header-loading-v485.css',
        'js/core/00-build-info.js',
        'service-worker.js'
    ],
    fixes: [
        'card-print layout now treats 4/5/6 as cases per page and uses safe fixed row heights so Chrome Save as PDF does not push the last case to a new page',
        'print preview and browser print use the same compact page block rather than relying on a full-height A4 grid that Android Chrome may paginate internally',
        'cases-loading progress appears in the system title card on all tabs only while loading',
        'after loading ends the title card returns to its normal page size with no reserved loading slot'
    ],
    serviceWorkerVersion: 'V486_PRINT_LOADING_HOTFIX',
    behavior: 'targeted-print-and-loading-ui-hotfix-without-backend-data-or-schema-changes'
};

[
    '__AZKAR_MODULES_BUILD',
    '__AZKAR_PWA_HARDENING_BUILD',
    '__AZKAR_HOSTING_READY_BUILD',
    '__AZKAR_PRODUCTION_RELEASE_BUILD',
    '__AZKAR_APP_SPLIT_BUILD',
    '__AZKAR_V476_STABLE_LOCK_BUILD',
    '__AZKAR_V477_SIDEBAR_LAYER_HOTFIX_BUILD',
    '__AZKAR_V478_UX_PERFORMANCE_BUILD',
    '__AZKAR_V479_HOME_NAV_LOADING_UX_BUILD',
    '__AZKAR_V480_LOADING_SETTINGS_PRINT_BUILD',
    '__AZKAR_V481_ULTRA_UI_BUILD',
    '__AZKAR_V482_COMPACT_HEADER_STABILITY_BUILD',
    '__AZKAR_V483_SINGLE_HEADER_COMPACT_REWORK_BUILD',
    '__AZKAR_V484_FIXED_HEADER_FROM_START_BUILD',
    '__AZKAR_V485_PRINT_HEADER_LOADING_BUILD'
].forEach(function(key){
    if(window[key]){
        window[key].serviceWorkerVersion = 'V486_PRINT_LOADING_HOTFIX';
    }
});


window.__AZKAR_V487_DIRECT_PDF_DOWNLOAD_BUILD = {
    build: 'V487_DIRECT_PDF_DOWNLOAD',
    source: 'V486_PRINT_LOADING_HOTFIX',
    changeType: 'targeted-direct-pdf-download-for-card-images',
    changedFiles: [
        'index.html',
        'js/features/reports/reports.js',
        'js/core/00-build-info.js',
        'service-worker.js'
    ],
    fixes: [
        'adds a direct PDF download button for card images so Android Chrome Save as PDF is no longer required',
        'draws a real A4 PDF in code using fixed rows where 4/5/6 means cases per page and each case has front and back side by side',
        'keeps the existing preview and print buttons as fallback paths',
        'does not change case data, Drive URLs, image upload, loading card behavior, header behavior, or Apps Script schema'
    ],
    serviceWorkerVersion: 'V487_DIRECT_PDF_DOWNLOAD',
    behavior: 'additive-direct-download-hotfix-without-removing-existing-print-preview-flow'
};

[
    '__AZKAR_MODULES_BUILD',
    '__AZKAR_PWA_HARDENING_BUILD',
    '__AZKAR_HOSTING_READY_BUILD',
    '__AZKAR_PRODUCTION_RELEASE_BUILD',
    '__AZKAR_APP_SPLIT_BUILD',
    '__AZKAR_V476_STABLE_LOCK_BUILD',
    '__AZKAR_V477_SIDEBAR_LAYER_HOTFIX_BUILD',
    '__AZKAR_V478_UX_PERFORMANCE_BUILD',
    '__AZKAR_V479_HOME_NAV_LOADING_UX_BUILD',
    '__AZKAR_V480_LOADING_SETTINGS_PRINT_BUILD',
    '__AZKAR_V481_ULTRA_UI_BUILD',
    '__AZKAR_V482_COMPACT_HEADER_STABILITY_BUILD',
    '__AZKAR_V483_SINGLE_HEADER_COMPACT_REWORK_BUILD',
    '__AZKAR_V484_FIXED_HEADER_FROM_START_BUILD',
    '__AZKAR_V485_PRINT_HEADER_LOADING_BUILD',
    '__AZKAR_V486_PRINT_LOADING_HOTFIX_BUILD'
].forEach(function(key){
    if(window[key]){
        window[key].serviceWorkerVersion = 'V487_DIRECT_PDF_DOWNLOAD';
    }
});

window.__AZKAR_V488_CHROME_PRINT_SAFE_LAYOUT_BUILD = {
    build: 'V488_CHROME_PRINT_SAFE_LAYOUT',
    source: 'V487_DIRECT_PDF_DOWNLOAD',
    changeType: 'targeted-chrome-print-safe-layout-for-card-images',
    changedFiles: [
        'index.html',
        'js/features/reports/reports.js',
        'js/core/00-build-info.js',
        'service-worker.js'
    ],
    fixes: [
        'removes the direct PDF download button from the card image extraction UI and returns the user-facing flow to preview then browser print/save as PDF',
        'changes card print options to 4/5/6/7 cases per A4 page',
        'uses a Chrome Print safe page block that is shorter than real A4 to reduce Android Chrome pagination overflow',
        'keeps every case as one fixed row with front and back side by side',
        'uses equal row gaps and avoids breaking a case row across pages'
    ],
    serviceWorkerVersion: 'V488_CHROME_PRINT_SAFE_LAYOUT',
    behavior: 'targeted-print-layout-hotfix-without-backend-data-image-upload-or-header-changes'
};

[
    '__AZKAR_MODULES_BUILD',
    '__AZKAR_PWA_HARDENING_BUILD',
    '__AZKAR_HOSTING_READY_BUILD',
    '__AZKAR_PRODUCTION_RELEASE_BUILD',
    '__AZKAR_APP_SPLIT_BUILD',
    '__AZKAR_V476_STABLE_LOCK_BUILD',
    '__AZKAR_V477_SIDEBAR_LAYER_HOTFIX_BUILD',
    '__AZKAR_V478_UX_PERFORMANCE_BUILD',
    '__AZKAR_V479_HOME_NAV_LOADING_UX_BUILD',
    '__AZKAR_V480_LOADING_SETTINGS_PRINT_BUILD',
    '__AZKAR_V481_ULTRA_UI_BUILD',
    '__AZKAR_V482_COMPACT_HEADER_STABILITY_BUILD',
    '__AZKAR_V483_SINGLE_HEADER_COMPACT_REWORK_BUILD',
    '__AZKAR_V484_FIXED_HEADER_FROM_START_BUILD',
    '__AZKAR_V485_PRINT_HEADER_LOADING_BUILD',
    '__AZKAR_V486_PRINT_LOADING_HOTFIX_BUILD',
    '__AZKAR_V487_DIRECT_PDF_DOWNLOAD_BUILD'
].forEach(function(key){
    if(window[key]){
        window[key].serviceWorkerVersion = 'V488_CHROME_PRINT_SAFE_LAYOUT';
    }
});

window.__AZKAR_V489_DUPLEX_PRINT_LAYOUT_BUILD = {
    build: 'V489_DUPLEX_PRINT_LAYOUT',
    source: 'V488_CHROME_PRINT_SAFE_LAYOUT',
    changeType: 'targeted-duplex-print-layout-for-card-images',
    changedFiles: [
        'index.html',
        'js/features/reports/reports.js',
        'js/core/00-build-info.js',
        'service-worker.js'
    ],
    features: [
        'adds print mode switch: single-sided and duplex card printing',
        'single-sided mode supports 3/4/5/6/7 cases per A4 page, with every case as one row containing front and back side by side',
        'duplex mode supports 6/8/10/12/14 cases per A4 sheet using a fixed 2-column grid and 3/4/5/6/7 rows',
        'duplex output renders Front pages then matching Back pages in the exact same order and grid positions',
        'keeps equal spacing between rows and prevents excessive card enlargement when low counts are selected',
        'keeps Chrome Print safe page height and avoids breaking cards across pages as far as browser printing allows'
    ],
    serviceWorkerVersion: 'V489_DUPLEX_PRINT_LAYOUT',
    behavior: 'targeted-print-layout-feature-without-backend-data-image-upload-loading-or-header-changes'
};

[
    '__AZKAR_MODULES_BUILD',
    '__AZKAR_PWA_HARDENING_BUILD',
    '__AZKAR_HOSTING_READY_BUILD',
    '__AZKAR_PRODUCTION_RELEASE_BUILD',
    '__AZKAR_APP_SPLIT_BUILD',
    '__AZKAR_V476_STABLE_LOCK_BUILD',
    '__AZKAR_V477_SIDEBAR_LAYER_HOTFIX_BUILD',
    '__AZKAR_V478_UX_PERFORMANCE_BUILD',
    '__AZKAR_V479_HOME_NAV_LOADING_UX_BUILD',
    '__AZKAR_V480_LOADING_SETTINGS_PRINT_BUILD',
    '__AZKAR_V481_ULTRA_UI_BUILD',
    '__AZKAR_V482_COMPACT_HEADER_STABILITY_BUILD',
    '__AZKAR_V483_SINGLE_HEADER_COMPACT_REWORK_BUILD',
    '__AZKAR_V484_FIXED_HEADER_FROM_START_BUILD',
    '__AZKAR_V485_PRINT_HEADER_LOADING_BUILD',
    '__AZKAR_V486_PRINT_LOADING_HOTFIX_BUILD',
    '__AZKAR_V487_DIRECT_PDF_DOWNLOAD_BUILD',
    '__AZKAR_V488_CHROME_PRINT_SAFE_LAYOUT_BUILD'
].forEach(function(key){
    if(window[key]){
        window[key].serviceWorkerVersion = 'V489_DUPLEX_PRINT_LAYOUT';
    }
});


window.__AZKAR_V490_FULL_IMAGE_EDITOR_BUILD = {
    build: 'V490_FULL_IMAGE_EDITOR_BEFORE_UPLOAD',
    source: 'V489_DUPLEX_PRINT_LAYOUT',
    changeType: 'full-card-image-editor-before-upload',
    changedFiles: [
        'index.html',
        'js/features/images/images.js',
        'css/index.css',
        'css/overrides/full-image-editor-v490.css',
        'js/core/00-build-info.js',
        'service-worker.js'
    ],
    features: [
        'opens a full in-app editor after selecting or capturing a card image before upload',
        'supports left/right rotation, rectangle crop, free four-corner crop, manual corner adjustment, auto boundary proposal, auto enhancement toggle, reset, cancel, and use-image-as-is',
        'applies crop/editing before the existing internal compression and Drive upload pipeline',
        'keeps image compression quality as an internal developer setting and does not expose quality choices to data-entry users',
        'does not change Apps Script, case schema, reports, duplex print flow, or saved image URL handling'
    ],
    serviceWorkerVersion: 'V490_FULL_IMAGE_EDITOR_BEFORE_UPLOAD',
    behavior: 'targeted-image-upload-editor-without-backend-or-schema-changes'
};

[
    '__AZKAR_MODULES_BUILD',
    '__AZKAR_PWA_HARDENING_BUILD',
    '__AZKAR_HOSTING_READY_BUILD',
    '__AZKAR_PRODUCTION_RELEASE_BUILD',
    '__AZKAR_APP_SPLIT_BUILD',
    '__AZKAR_V476_STABLE_LOCK_BUILD',
    '__AZKAR_V477_SIDEBAR_LAYER_HOTFIX_BUILD',
    '__AZKAR_V478_UX_PERFORMANCE_BUILD',
    '__AZKAR_V479_HOME_NAV_LOADING_UX_BUILD',
    '__AZKAR_V480_LOADING_SETTINGS_PRINT_BUILD',
    '__AZKAR_V481_ULTRA_UI_BUILD',
    '__AZKAR_V482_COMPACT_HEADER_STABILITY_BUILD',
    '__AZKAR_V483_SINGLE_HEADER_COMPACT_REWORK_BUILD',
    '__AZKAR_V484_FIXED_HEADER_FROM_START_BUILD',
    '__AZKAR_V485_PRINT_HEADER_LOADING_BUILD',
    '__AZKAR_V486_PRINT_LOADING_HOTFIX_BUILD',
    '__AZKAR_V487_DIRECT_PDF_DOWNLOAD_BUILD',
    '__AZKAR_V488_CHROME_PRINT_SAFE_LAYOUT_BUILD',
    '__AZKAR_V489_DUPLEX_PRINT_LAYOUT_BUILD'
].forEach(function(key){
    if(window[key]){
        window[key].serviceWorkerVersion = 'V490_FULL_IMAGE_EDITOR_BEFORE_UPLOAD';
    }
});

window.__AZKAR_V492_ROLE_STRUCTURE_REGION_MANAGER_SECURITY_BUILD = {
    build: 'V492_ROLE_STRUCTURE_REGION_MANAGER_SECURITY',
    source: 'V490_FULL_IMAGE_EDITOR_BEFORE_UPLOAD',
    changeType: 'premium-final-image-editor-integration',
    changedFiles: [
        'index.html',
        'js/features/images/images.js',
        'css/index.css',
        'css/overrides/full-image-editor-v491.css',
        'css/overrides/region-manager-role-structure-v492.css',
        'js/core/00-build-info.js',
        'service-worker.js'
    ],
    features: [
        'replaces the long scrolling image editor modal with a native fullscreen premium editor',
        'keeps default crop mode as normal rectangle crop and keeps free four-corner crop as optional',
        'supports four free corners plus four edge handles for moving whole edges in free crop mode',
        'shows a review step after applying crop before final approval',
        'uses true perspective correction for free crop mode and normal crop for rectangle mode',
        'uses non-cumulative enhancement levels for print preparation',
        'adds processing overlay, one-step undo, large-image working copy protection, and simple error/status feedback',
        'keeps Smart Auto Crop hidden/postponed until it can be implemented reliably'
    ],
    serviceWorkerVersion: 'V492_ROLE_STRUCTURE_REGION_MANAGER_SECURITY',
    behavior: 'targeted-image-editor-ui-and-processing-rework-without-backend-schema-print-or-case-flow-changes'
};

[
    '__AZKAR_MODULES_BUILD',
    '__AZKAR_PWA_HARDENING_BUILD',
    '__AZKAR_HOSTING_READY_BUILD',
    '__AZKAR_PRODUCTION_RELEASE_BUILD',
    '__AZKAR_APP_SPLIT_BUILD',
    '__AZKAR_V476_STABLE_LOCK_BUILD',
    '__AZKAR_V477_SIDEBAR_LAYER_HOTFIX_BUILD',
    '__AZKAR_V478_UX_PERFORMANCE_BUILD',
    '__AZKAR_V479_HOME_NAV_LOADING_UX_BUILD',
    '__AZKAR_V480_LOADING_SETTINGS_PRINT_BUILD',
    '__AZKAR_V481_ULTRA_UI_BUILD',
    '__AZKAR_V482_COMPACT_HEADER_STABILITY_BUILD',
    '__AZKAR_V483_SINGLE_HEADER_COMPACT_REWORK_BUILD',
    '__AZKAR_V484_FIXED_HEADER_FROM_START_BUILD',
    '__AZKAR_V485_PRINT_HEADER_LOADING_BUILD',
    '__AZKAR_V486_PRINT_LOADING_HOTFIX_BUILD',
    '__AZKAR_V487_DIRECT_PDF_DOWNLOAD_BUILD',
    '__AZKAR_V488_CHROME_PRINT_SAFE_LAYOUT_BUILD',
    '__AZKAR_V489_DUPLEX_PRINT_LAYOUT_BUILD',
    '__AZKAR_V490_FULL_IMAGE_EDITOR_BUILD'
].forEach(function(key){
    if(window[key]){
        window[key].serviceWorkerVersion = 'V492_ROLE_STRUCTURE_REGION_MANAGER_SECURITY';
    }
});


window.__AZKAR_V493_REGION_MANAGER_HOTFIX = {
    build: 'V493_REGION_LIST_FIX',
    source: 'V492_ROLE_STRUCTURE_REGION_MANAGER_SECURITY',
    date: '2026-06-13',
    files: [
        'js/admin/role-structure-region-manager-v492.js',
        'js/admin/region-manager-hotfix-v493.js',
        'css/overrides/region-manager-hotfix-v493.css',
        'css/index.css',
        'index.html',
        'service-worker.js'
    ],
    changes: [
        'role alias compatibility for region_manager / manager_region and general_supervisor / supervisor_general',
        'safe AllowedRegions parsing with pipe/comma/semicolon/newline support',
        'frontend scoped rows for search, manage, incomplete, extraction, stats and recent cases',
        'region dropdowns constrained to AllowedRegions for region manager',
        'global home dashboard and latest global cases hidden for region manager',
        'users and role structure UI polish without schema changes'
    ],
    behavior: 'targeted-hotfix-without-opening-new-features'
};


window.__AZKAR_V493_REGION_LIST_FIX = {
    build: 'V493_REGION_LIST_FIX',
    source: 'V493_REGION_MANAGER_HOTFIX',
    createdAt: '2026-06-13',
    fixes: [
        'clean region selector source in user form',
        'prevent status/success/role values from appearing as AllowedRegions',
        'keep region manager dropdowns empty when no AllowedRegions are assigned instead of falling back to all regions'
    ],
    serviceWorkerVersion: 'V493_REGION_LIST_FIX'
};


window.__AZKAR_V494_STRICT_REGIONS_FIX = {
    build: 'V494_STRICT_REGIONS_FIX',
    source: 'V493_REGION_LIST_FIX',
    date: '2026-06-13',
    fixes: [
        'force regions list to load from Apps Script getPublicRegions with forceRefresh',
        'reject non-Arabic configuration keys from region picker such as afterLogin/allImages/always',
        'stop direct Google CSV regions source from polluting AllowedRegions UI',
        'persist trusted regions list locally only after strict sanitization'
    ],
    serviceWorkerVersion: 'V494_STRICT_REGIONS_FIX'
};


window.__AZKAR_V495_AUTH_GUARD_TOAST_FIX = {
  build: 'V495_AUTH_GUARD_TOAST_FIX',
  createdAt: '2026-06-13',
  notes: ['Prevent role-structure permission toast before login', 'Role definitions load only when roles section is opened by authorized user', 'Keeps V494 strict regions fixes'],
  serviceWorkerVersion: 'V495_AUTH_GUARD_TOAST_FIX'
};


window.__AZKAR_V496_ADMIN_ROLE_UI_LOCKS_FIX = {
  build: 'V496_ADMIN_ROLE_UI_LOCKS_FIX',
  createdAt: '2026-06-13',
  type: 'frontend-only',
  notes: [
    'Add visible Role Structure entry under Settings in sidebar and settings panel',
    'Open user add/edit form as premium modal screen',
    'Open role add/edit form as premium modal screen',
    'Replace Super Admin-specific lock wording with professional permission messages',
    'Keep unauthorized options visible and locked instead of hiding them'
  ],
  serviceWorkerVersion: 'V496_ADMIN_ROLE_UI_LOCKS_FIX'
};

window.__AZKAR_V497_ACCOUNT_SWITCH_STATE_FIX = {
  build: 'V497_ACCOUNT_SWITCH_STATE_FIX',
  createdAt: '2026-06-13',
  type: 'frontend-only',
  base: 'V496_ADMIN_ROLE_UI_LOCKS_FIX',
  notes: [
    'Clear leaked Region Manager UI state when switching accounts',
    'Remove Region Manager scope badge and locked global dashboard state for Super Admin/Admin accounts',
    'Reset session-scoped runtime state on logout',
    'Force safe data/regions refresh after switching from scoped user to global user'
  ],
  serviceWorkerVersion: 'V497_ACCOUNT_SWITCH_STATE_FIX'
};


window.__AZKAR_V498_SIDEBAR_LOCKS_SECURITY_UI = {
  build: 'V498_SIDEBAR_LOCKS_SECURITY_UI',
  createdAt: '2026-06-13',
  type: 'frontend-only',
  base: 'V497_ACCOUNT_SWITCH_STATE_FIX',
  notes: [
    'Normalize locked appearance for all unauthorized settings/sidebar entries',
    'Hide Users and Role Structure entries completely for accounts without canManageUsers',
    'Keep other unauthorized settings entries visible but professionally locked',
    'Guard direct settings navigation for hidden sensitive sections',
    'Keep professional permission wording without Super Admin phrasing'
  ],
  serviceWorkerVersion: 'V498_SIDEBAR_LOCKS_SECURITY_UI'
};


window.__AZKAR_V499_SIDEBAR_SELECTOR_RUNTIME_FIX = {
  build: 'V499_SIDEBAR_SELECTOR_RUNTIME_FIX',
  createdAt: '2026-06-13',
  type: 'frontend-only',
  base: 'V498_SIDEBAR_LOCKS_SECURITY_UI',
  notes: [
    'Fix invalid CSS selector construction in V498 sidebar lock normalization',
    'Prevent global UI error toasts caused by querySelectorAll selector syntax failures',
    'Keep Users and Role Structure hidden for accounts without canManageUsers',
    'Keep all non-sensitive unauthorized settings visible with professional locks'
  ],
  appsScriptChanged: false,
  serviceWorkerVersion: 'V499_SIDEBAR_SELECTOR_RUNTIME_FIX'
};

[
  '__AZKAR_MODULES_BUILD',
  '__AZKAR_PWA_HARDENING_BUILD',
  '__AZKAR_HOSTING_READY_BUILD',
  '__AZKAR_PRODUCTION_RELEASE_BUILD',
  '__AZKAR_APP_SPLIT_BUILD',
  '__AZKAR_V476_STABLE_LOCK_BUILD',
  '__AZKAR_V477_SIDEBAR_LAYER_HOTFIX_BUILD',
  '__AZKAR_V478_UX_PERFORMANCE_BUILD',
  '__AZKAR_V479_HOME_NAV_LOADING_UX_BUILD',
  '__AZKAR_V480_LOADING_SETTINGS_PRINT_BUILD',
  '__AZKAR_V481_ULTRA_UI_BUILD',
  '__AZKAR_V482_COMPACT_HEADER_STABILITY_BUILD',
  '__AZKAR_V483_SINGLE_HEADER_COMPACT_REWORK_BUILD',
  '__AZKAR_V484_FIXED_HEADER_FROM_START_BUILD',
  '__AZKAR_V485_PRINT_HEADER_LOADING_BUILD',
  '__AZKAR_V486_PRINT_LOADING_HOTFIX_BUILD',
  '__AZKAR_V487_DIRECT_PDF_DOWNLOAD_BUILD',
  '__AZKAR_V488_CHROME_PRINT_SAFE_LAYOUT_BUILD',
  '__AZKAR_V489_DUPLEX_PRINT_LAYOUT_BUILD',
  '__AZKAR_V490_FULL_IMAGE_EDITOR_BUILD',
  '__AZKAR_V493_REGION_MANAGER_HOTFIX',
  '__AZKAR_V493_REGION_LIST_FIX',
  '__AZKAR_V494_STRICT_REGIONS_FIX',
  '__AZKAR_V495_AUTH_GUARD_TOAST_FIX',
  '__AZKAR_V496_ADMIN_ROLE_UI_LOCKS_FIX',
  '__AZKAR_V497_ACCOUNT_SWITCH_STATE_FIX',
  '__AZKAR_V498_SIDEBAR_LOCKS_SECURITY_UI'
].forEach(function(key){
  if(window[key]) window[key].serviceWorkerVersion = 'V499_SIDEBAR_SELECTOR_RUNTIME_FIX';
});


window.__SONA3_V600_PROFESSIONAL_LAUNCH = Object.freeze({
  build: 'V600_PROFESSIONAL_LAUNCH',
  version: '6.0.0',
  releaseCode: 'v600-professional-launch-20260711',
  navigation: 'history-api-deep-linking',
  permissionGuard: 'hard-lock-plus-backend-enforcement',
  pdf: 'real-pdf-blob-rtl-tables',
  serviceWorkerVersion: 'sona3-v600-professional-launch-20260711'
});

window.__SONA3_V602_BUILD__ = Object.freeze({
  build: "SONA3_V602_STABLE",
  version: "6.0.2",
  releaseCode: "v602-duplex-regions-permissions-20260712",
  builtAt: "2026-07-12",
  scope: "printing-detailed-search-permissions-stability",
  serviceWorkerVersion: "sona3-v602-duplex-regions-permissions-20260712"
});


window.__SONA3_V606_BUILD__ = Object.freeze({
  build: "SONA3_V606_DYNAMIC_USERS_STABLE",
  version: "6.0.6",
  releaseCode: "v606-dynamic-users-stable-20260713",
  builtAt: "2026-07-13",
  scope: "case-data-users-permissions-lazy-loading-medical-pdf",
  serviceWorkerVersion: "sona3-v606-dynamic-users-stable-20260713"
});


window.__SONA3_V607_BUILD__ = Object.freeze({
  build: "SONA3_V607_PERMISSIONS_HEALTH_STABLE",
  version: "6.0.7",
  releaseCode: "v607-permissions-health-stable-20260714",
  builtAt: "2026-07-14",
  scope: "health-fields-recent-details-case-delete-role-sync-medical-permissions",
  serviceWorkerVersion: "sona3-v607-permissions-health-stable-20260714"
});


window.__SONA3_V608_BUILD__ = Object.freeze({
  build: "SONA3_V608_FINAL_STABLE",
  version: "6.0.8",
  releaseCode: "v608-final-health-profile-session-20260714",
  builtAt: "2026-07-14",
  scope: "health-rendering-recent-details-profile-session-loading",
  serviceWorkerVersion: "sona3-v608-final-health-profile-session-20260714"
});


window.__SONA3_V609_BUILD__ = Object.freeze({
  build: "SONA3_V609_SECURITY_STABILITY",
  version: "6.0.9",
  releaseCode: "v609-security-stability-20260714",
  builtAt: "2026-07-14",
  scope: "atomic-case-save-password-lockout-owner-overrides-authoritative-regions-expanded-audit",
  serviceWorkerVersion: "sona3-v609-security-stability-20260714"
});

window.__SONA3_V610_PLUS_BUILD__ = Object.freeze({
  build: "SONA3_V610_PLUS",
  version: "v6.1.0 plus",
  releaseCode: "v610-plus-20260714",
  builtAt: "2026-07-14",
  scope: "context-refresh-user-restore-version-sync-dark-mode-archive-rpcs",
  serviceWorkerVersion: "sona3-v610-plus-20260714"
});

window.__SONA3_V612_BUILD__ = Object.freeze({
  build:"SONA3_V612", version:"v6.1.2", releaseCode:"v612-20260716",
  base:"v6.1.0 plus", serviceWorkerVersion:"sona3-v612-20260716"
});


window.__SONA3_V613_BUILD__ = Object.freeze({
  build:"SONA3_V613", version:"v6.1.3", releaseCode:"v613-20260716",
  base:"v6.1.2 R2", serviceWorkerVersion:"sona3-v613-20260716",
  scope:"medical-deep-links-operations-preload-permission-settings-compact-actions"
});

// سجل إصدار V6.1.7 للتوافق التاريخي.
window.__SONA3_V617_BUILD__ = Object.freeze({
  build:"SONA3_V617_PRODUCTION", version:"v6.1.7", releaseCode:"v617-20260718",
  serviceWorkerVersion:"sona3-v617-20260718", scope:"verified-cache-session-security-r2-permissions-audit"
});


// المصدر التشخيصي الحالي للإصدار الإنتاجي.
window.__SONA3_V619_BUILD__ = Object.freeze({
  build:"SONA3_V619_PRODUCTION", version:"v6.1.9", releaseCode:"v619-20260721-pwa-hotfix1",
  serviceWorkerVersion:"sona3-v619-20260721-pwa-hotfix1", scope:"v619-security-delivery-splash-over-v618-hf4-pwa-cache-hotfix1"
});

// المصدر التشخيصي الحالي للإصدار الإنتاجي v6.2.0.
window.__SONA3_V620_BUILD__ = Object.freeze({
  build:"SONA3_V620_PRODUCTION", version:"v6.2.0", releaseCode:"v620-20260730-remediation2",
  serviceWorkerVersion:"sona3-v620-20260730-remediation2", scope:"central-version-owner-settings-developer-sync-phase1-phase2"
});
