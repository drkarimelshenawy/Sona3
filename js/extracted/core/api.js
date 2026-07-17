/* === Sona3 core/api.js — v535 production candidate === */

const SONA3_CONFIG = window.SONA3_CONFIG || {};
const APPS_SCRIPT_DISABLED_MESSAGE = "هذه الوظيفة غير متاحة في هذا الإصدار.";
const LEGACY_FEATURE_DISABLED_MESSAGE = "هذه الوظيفة غير متاحة حاليًا.";

function getAppsScriptAction(payload){
    return String(payload && payload.action || "").trim() || "unknown";
}

function notifyAppsScriptDisabled(message, action){
    try{ console.warn("Sona3 Apps Script disabled:", action || "unknown", message); }catch(_){}
    try{ if(typeof showToast === "function") showToast(message, "warning", 6500); }catch(_){}
}

function buildAppsScriptDisabledResponse(payload){
    const action = getAppsScriptAction(payload);
    return {
        success:false,
        blocked:true,
        legacyBlocked:true,
        appsScriptDisabled:true,
        source:"runtime-compatibility-guard-v535",
        action:action,
        message:APPS_SCRIPT_DISABLED_MESSAGE
    };
}

async function postToApps(payload, timeoutMs){
    const blocked = buildAppsScriptDisabledResponse(payload);
    notifyAppsScriptDisabled(blocked.message, blocked.action);
    return blocked;
}

window.postToApps = postToApps;
window.SONA3_APPS_SCRIPT_GUARD = Object.freeze({
    version:"353",
    mode:"disabled",
    readEnabled:false,
    writeEnabled:false,
    caseWriteEnabled:false,
    message:APPS_SCRIPT_DISABLED_MESSAGE
});
window.__SONA3_APPS_SCRIPT_RUNTIME_DISABLED__ = true;

window.sona3LegacyWriteBlocked = function(featureLabel){
    const label = featureLabel ? "\nالوظيفة: " + featureLabel : "";
    notifyAppsScriptDisabled(LEGACY_FEATURE_DISABLED_MESSAGE + label, featureLabel || "legacy-feature");
    return true;
};

window.sona3LegacyReadBlocked = function(featureLabel){
    const label = featureLabel ? "\nالوظيفة: " + featureLabel : "";
    notifyAppsScriptDisabled(APPS_SCRIPT_DISABLED_MESSAGE + label, featureLabel || "legacy-read");
    return true;
};

function isSupabaseDistributionButton(btn){
    if(!btn || !btn.closest || !btn.closest("#distribution")) return false;
    const onclick = String(btn.getAttribute("onclick") || "");
    return /\b(saveDeliveryCampaign|deleteDeliveryCampaign|setDeliveryStatus|setDeliveryNote|markDeliveryAll|applyDeliveryBulkToVisible)\b/.test(onclick);
}

function disableLegacyCutoverButtons(root){
    const scope = root && root.querySelectorAll ? root : document;
    const selector = [
        '[onclick*="saveDeliveryCampaign"]',
        '[onclick*="deleteDeliveryCampaign"]',
        '[onclick*="setDeliveryStatus"]',
        '[onclick*="setDeliveryNote"]',
        '[onclick*="markDeliveryAll"]',
        '[onclick*="applyDeliveryBulkToVisible"]'
    ].join(',');
    try{
        scope.querySelectorAll(selector).forEach(function(btn){
            if(isSupabaseDistributionButton(btn)){
                btn.disabled = false;
                btn.removeAttribute("aria-disabled");
                btn.removeAttribute("title");
                btn.classList.remove("sona3-legacy-write-disabled");
                delete btn.dataset.sona3FullCutoverDisabled;
                return;
            }
            if(btn.dataset.sona3FullCutoverDisabled === "1") return;
            btn.dataset.sona3FullCutoverDisabled = "1";
            btn.disabled = true;
            btn.setAttribute('aria-disabled','true');
            btn.title = LEGACY_FEATURE_DISABLED_MESSAGE;
            btn.classList.add('sona3-legacy-write-disabled');
        });
    }catch(_){}
}

window.disableLegacyWriteButtons = disableLegacyCutoverButtons;
if(typeof document !== "undefined"){
    const setup = function(){
        disableLegacyCutoverButtons(document);
        try{
            const mo = new MutationObserver(function(mutations){
                mutations.forEach(function(m){
                    (m.addedNodes || []).forEach(function(node){
                        if(node && node.nodeType === 1) disableLegacyCutoverButtons(node);
                    });
                });
            });
            mo.observe(document.body || document.documentElement, {childList:true, subtree:true});
        }catch(_){}
    };
    if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", setup, {once:true});
    else setup();
}
