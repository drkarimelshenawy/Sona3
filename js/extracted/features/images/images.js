/* === images.js — Image Management (extracted from app.js phase 3B) === */
/* Covers: compression · upload state · crop · preview · lightbox · Drive fallback */

/* ===== A1) Image compression configuration and helpers ===== */
const IMAGE_SOURCE_HARD_LIMIT_BYTES = 25 * 1024 * 1024;
const IMAGE_TARGET_MAX_BYTES = 400 * 1024;
const IMAGE_MIN_QUALITY = 0.52;
const IMAGE_QUALITY_STEPS = [0.82, 0.76, 0.70, 0.64, 0.58, 0.52];
const IMAGE_DIMENSION_STEPS = [1400, 1200, 1000, 850];
const uploadFileState = {};

/* ===== Reusable uploader registry — additive compatibility layer ===== */
const sona3ImageUploaderRegistry = Object.create(null);
const sona3ImageUploadInputBindings = new WeakMap();
const SONA3_IMAGE_EDITOR_DEFAULT_TITLE = "تعديل صورة البطاقة";
const SONA3_IMAGE_EDITOR_DEFAULT_ARIA = "محرر صورة البطاقة";
const SONA3_IMAGE_EDITOR_DEFAULT_TOOLBAR_ARIA = "أدوات تحرير صورة البطاقة";


/* ===== Final merge: nested browser history for image viewer/editor ===== */
const SONA3_IMAGE_HISTORY_KEY = "__sona3ImageLayer";
let sona3PendingImageHistoryClose = "";

function currentSona3ImageHistoryLayer(){
    const state = window.history && window.history.state || {};
    return String(state[SONA3_IMAGE_HISTORY_KEY] || "");
}

function pushSona3ImageHistory(layer){
    if(!layer || !window.history || typeof window.history.pushState !== "function"){ return; }
    if(currentSona3ImageHistoryLayer() === layer){ return; }
    try{
        const state = Object.assign({}, window.history.state || {});
        state[SONA3_IMAGE_HISTORY_KEY] = layer;
        window.history.pushState(state, "", window.location.href);
    }catch(_){ }
}

function releaseSona3ImageHistory(layer, fromHistory){
    if(fromHistory === true || !layer || !window.history){ return false; }
    if(currentSona3ImageHistoryLayer() !== layer){ return false; }
    if(sona3PendingImageHistoryClose === layer){ return true; }
    sona3PendingImageHistoryClose = layer;
    try{ window.history.back(); return true; }
    catch(_){ sona3PendingImageHistoryClose = ""; return false; }
}

function closeSona3ImageHistoryThen(layer, callback){
    const doneCallback = typeof callback === "function" ? callback : function(){};
    if(!window.history || currentSona3ImageHistoryLayer() !== layer){
        setTimeout(doneCallback, 0);
        return;
    }
    let finished = false;
    let timer = null;
    const done = function(){
        if(finished){ return; }
        finished = true;
        if(timer){ clearTimeout(timer); }
        sona3PendingImageHistoryClose = "";
        window.removeEventListener("popstate", done);
        doneCallback();
    };
    sona3PendingImageHistoryClose = layer;
    window.addEventListener("popstate", done);
    timer = setTimeout(done, 500);
    try{ window.history.back(); }
    catch(_){ done(); }
}

function markSona3ImageHistoryPopstateHandled(){
    window.__SONA3_IMAGE_HISTORY_POPSTATE__ = true;
    setTimeout(function(){
        if(window.__SONA3_IMAGE_HISTORY_POPSTATE__ === true){
            window.__SONA3_IMAGE_HISTORY_POPSTATE__ = false;
        }
    }, 0);
}

window.addEventListener("popstate", function(){
    sona3PendingImageHistoryClose = "";
    const editor = document.getElementById("cropModal");
    if(editor && editor.style.display !== "none" && editor.getAttribute("aria-hidden") !== "true" && currentSona3ImageHistoryLayer() !== "image-editor"){
        markSona3ImageHistoryPopstateHandled();
        cancelCropImage(true);
        return;
    }
    const lightbox = document.getElementById("imgLightbox");
    if(lightbox && lightbox.classList.contains("open") && currentSona3ImageHistoryLayer() !== "image-lightbox"){
        markSona3ImageHistoryPopstateHandled();
        closeLightbox(true);
    }
});

/* Capture Escape before the shared detail-layer handler, so only the top image layer closes. */
document.addEventListener("keydown", function(event){
    if(event.key !== "Escape"){ return; }
    const editor = document.getElementById("cropModal");
    if(editor && editor.style.display !== "none" && editor.getAttribute("aria-hidden") !== "true"){
        event.preventDefault();
        event.stopImmediatePropagation();
        cancelCropImage();
        return;
    }
    const lightbox = document.getElementById("imgLightbox");
    if(lightbox && lightbox.classList.contains("open")){
        event.preventDefault();
        event.stopImmediatePropagation();
        closeLightbox();
    }
}, true);

function normalizeSona3ImageUploaderConfig(options){
    const input = options || {};
    const baseId = String(input.baseId || "").trim();
    if(!baseId){ return null; }
    return {
        baseId: baseId,
        zoneId: String(input.zoneId || "").trim(),
        previewId: String(input.previewId || "").trim(),
        placeholderId: String(input.placeholderId || "").trim(),
        wrapId: String(input.wrapId || "").trim(),
        editorTitle: String(input.editorTitle || SONA3_IMAGE_EDITOR_DEFAULT_TITLE),
        editorAriaLabel: String(input.editorAriaLabel || SONA3_IMAGE_EDITOR_DEFAULT_ARIA),
        toolbarAriaLabel: String(input.toolbarAriaLabel || SONA3_IMAGE_EDITOR_DEFAULT_TOOLBAR_ARIA),
        snapshotRootId: String(input.snapshotRootId || "").trim(),
        successMessage: String(input.successMessage || "تم اعتماد الصورة بنجاح"),
        onComplete: typeof input.onComplete === "function" ? input.onComplete : null,
        onCancel: typeof input.onCancel === "function" ? input.onCancel : null
    };
}

function getSona3ImageUploaderConfig(baseId){
    return sona3ImageUploaderRegistry[String(baseId || "")] || null;
}

function getFileSizeText(bytes){
    if(!bytes){ return "0 KB"; }
    if(bytes < 1024 * 1024){ return Math.round(bytes / 1024) + " KB"; }
    return (bytes / (1024 * 1024)).toFixed(2) + " MB";
}

function getBase64ApproxBytes(base64){
    return Math.round((String(base64 || "").length * 3) / 4);
}

function readFileAsDataUrl(file){
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = e => resolve(String(e.target.result || ""));
        reader.onerror = () => reject(new Error("تعذر قراءة الصورة"));
        reader.readAsDataURL(file);
    });
}

function loadImageFromDataUrl(dataUrl){
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error("تعذر تحميل الصورة"));
        img.src = dataUrl;
    });
}

function canvasToJpegDataUrl(img, maxSide, quality){
    let width = img.naturalWidth || img.width;
    let height = img.naturalHeight || img.height;

    if(width > maxSide || height > maxSide){
        const ratio = Math.min(maxSide / width, maxSide / height);
        width = Math.max(1, Math.round(width * ratio));
        height = Math.max(1, Math.round(height * ratio));
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    return canvas.toDataURL("image/jpeg", quality);
}

async function resizeImageFileToDataUrl(file){
    if(!file || file.size === 0){ return ""; }

    if(!file.type || !file.type.startsWith("image/")){
        throw new Error("الملف المختار ليس صورة");
    }

    if(file.size > IMAGE_SOURCE_HARD_LIMIT_BYTES){
        throw new Error("حجم الصورة كبير جدًا ولا يمكن معالجته. جرّب صورة أصغر أو صوّر البطاقة من مسافة أقرب.");
    }

    const originalDataUrl = await readFileAsDataUrl(file);
    const img = await loadImageFromDataUrl(originalDataUrl);

    let bestDataUrl = "";
    let bestSize = Infinity;

    for(const maxSide of IMAGE_DIMENSION_STEPS){
        for(const quality of IMAGE_QUALITY_STEPS){
            const dataUrl = canvasToJpegDataUrl(img, maxSide, quality);
            const base64 = dataUrl.split(",")[1] || "";
            const size = getBase64ApproxBytes(base64);

            if(size < bestSize){
                bestSize = size;
                bestDataUrl = dataUrl;
            }

            if(size <= IMAGE_TARGET_MAX_BYTES){
                return dataUrl;
            }
        }
    }

    return bestDataUrl;
}

function resizeImage(file, maxWidth, maxHeight, callback){
    resizeImageFileToDataUrl(file)
        .then(callback)
        .catch(err => {
            showToast(err.message || "حدث خطأ أثناء تجهيز الصورة", "error", 4500);
        });
}

async function imageFileToCompressedBase64(file){
    if(!file || file.size === 0){ return null; }

    const dataUrl = await resizeImageFileToDataUrl(file);
    const base64 = dataUrl.split(",")[1] || "";
    const safeName = String(file.name || "image.jpg").replace(/\.[^.]+$/, "") + ".jpg";

    return {
        name: safeName,
        mimeType: "image/jpeg",
        base64: base64
    };
}

/* ===== A2) Upload input state and source selection ===== */
function getUploadInputIds(baseId){
    return [baseId, baseId + "Camera"];
}

function getSelectedUploadFile(baseId){
    if(uploadFileState[baseId]){
        return uploadFileState[baseId];
    }

    for(const id of getUploadInputIds(baseId)){
        const input = document.getElementById(id);
        if(input && input.files && input.files[0]){
            return input.files[0];
        }
    }

    return null;
}

function rememberUploadFile(baseId, file){
    uploadFileState[baseId] = file || null;
}

function openCameraUpload(baseId, e){
    if(e){ e.stopPropagation(); e.preventDefault(); }
    const input = document.getElementById(baseId + "Camera");
    if(input){ input.click(); }
}

function openGalleryUpload(baseId, e){
    if(e){ e.stopPropagation(); }
    const input = document.getElementById(baseId);
    if(input){ input.click(); }
}

/* ===== A3) Upload input registration ===== */
function registerUploadInput(baseId, inputId, zoneId, previewId, placeholderId, wrapId){
    const input = document.getElementById(inputId);
    if(!input){ return false; }

    const previousHandler = sona3ImageUploadInputBindings.get(input);
    if(previousHandler){ input.removeEventListener("change", previousHandler); }

    const handler = function(e){
        const file = e.target.files && e.target.files[0];
        if(file){
            prepareSelectedImageForCrop(file, baseId, inputId, zoneId, previewId, placeholderId, wrapId);
        }
    };
    input.addEventListener("change", handler);
    sona3ImageUploadInputBindings.set(input, handler);
    return true;
}

function bindSona3ImageUploader(baseId){
    const config = getSona3ImageUploaderConfig(baseId);
    if(!config){ return false; }
    const galleryBound = registerUploadInput(config.baseId, config.baseId, config.zoneId, config.previewId, config.placeholderId, config.wrapId);
    const cameraBound = registerUploadInput(config.baseId, config.baseId + "Camera", config.zoneId, config.previewId, config.placeholderId, config.wrapId);
    return galleryBound || cameraBound;
}

function registerSona3ImageUploader(options){
    const input = options || {};
    const baseId = String(input.baseId || "").trim();
    const previous = baseId ? getSona3ImageUploaderConfig(baseId) : null;
    const config = normalizeSona3ImageUploaderConfig(Object.assign({}, previous || {}, input));
    if(!config){
        console.warn("Sona3 image uploader registration skipped: baseId is required");
        return null;
    }
    sona3ImageUploaderRegistry[config.baseId] = config;
    bindSona3ImageUploader(config.baseId);
    return config;
}

/* Existing four uploaders keep the exact same IDs and default editor behavior. */
registerSona3ImageUploader({baseId:'image1',zoneId:'uploadZone1',previewId:'preview1',placeholderId:'placeholder1',wrapId:'previewWrap1'});
registerSona3ImageUploader({baseId:'image2',zoneId:'uploadZone2',previewId:'preview2',placeholderId:'placeholder2',wrapId:'previewWrap2'});
registerSona3ImageUploader({baseId:'editImage1',zoneId:'editUploadZone1',previewId:'editPreview1',placeholderId:'editPlaceholder1',wrapId:'editPreviewWrap1'});
registerSona3ImageUploader({baseId:'editImage2',zoneId:'editUploadZone2',previewId:'editPreview2',placeholderId:'editPlaceholder2',wrapId:'editPreviewWrap2'});

/* ===== A4) Upload zone preview helpers ===== */
function showUploadPreview(file, zoneId, previewId, placeholderId, wrapId){
    const url = URL.createObjectURL(file);
    const img = document.getElementById(previewId);
    if(img){
        img.onerror = null;
        img.removeAttribute("data-original-src");
        img.removeAttribute("data-fallback-index");
        img.src = url;
        img.style.display='block';
    }
    const wrap = document.getElementById(wrapId);
    if(wrap){ wrap.style.display='flex'; }
    const ph = document.getElementById(placeholderId);
    if(ph){ ph.style.display='none'; }
    const zone = document.getElementById(zoneId);
    if(zone){ zone.classList.add('has-image'); }
}

/* ===== A5) Premium image editor before upload — V491 ===== */
const IMAGE_EDITOR_MAX_SOURCE_SIDE = 1800;
const IMAGE_EDITOR_OUTPUT_MAX_SIDE = 1600;
const IMAGE_EDITOR_JPEG_QUALITY = 0.94;
let cropState = null;
let imageEditorState = null;

function clampNumber(value, min, max){
    return Math.max(min, Math.min(max, value));
}

function showImageEditorToast(message, type, duration){
    const status = document.getElementById("cropEditorStatus");
    if(status){
        status.textContent = message || "تم";
        status.classList.add("show");
        clearTimeout(showImageEditorToast._timer);
        showImageEditorToast._timer = setTimeout(function(){ status.classList.remove("show"); }, duration || 1500);
        return;
    }
    if(typeof showToast === "function"){
        showToast(message, type || "info", duration || 2500);
    }
}

function snapshotCaseFormValues(baseId, uploaderConfig){
    const configuredRoot = uploaderConfig && uploaderConfig.snapshotRootId
        ? document.getElementById(uploaderConfig.snapshotRootId)
        : null;
    const root = configuredRoot || (String(baseId || "").startsWith("edit") ? document.getElementById("editModal") : document.getElementById("add"));
    const values = {};
    if(!root){ return values; }
    root.querySelectorAll("input, textarea, select").forEach(function(el){
        if(!el || !el.id || el.type === "file" || el.type === "hidden"){ return; }
        values[el.id] = el.value;
    });
    return values;
}

function restoreCaseFormValues(snapshot){
    Object.keys(snapshot || {}).forEach(function(id){
        const el = document.getElementById(id);
        if(!el || el.type === "file" || el.type === "hidden"){ return; }
        const before = String(snapshot[id] || "");
        const now = String(el.value || "");
        if(before && !now){ el.value = before; }
    });
}

function prepareSelectedImageForCrop(file, baseId, inputId, zoneId, previewId, placeholderId, wrapId){
    const uploaderConfig = getSona3ImageUploaderConfig(baseId) || normalizeSona3ImageUploaderConfig({
        baseId:baseId,
        zoneId:zoneId,
        previewId:previewId,
        placeholderId:placeholderId,
        wrapId:wrapId
    });
    if(!file || !file.type || !file.type.startsWith("image/")){
        if(typeof showToast === "function"){ showToast("الملف المختار ليس صورة", "error"); }
        return;
    }

    if(file.size > IMAGE_SOURCE_HARD_LIMIT_BYTES){
        if(typeof showToast === "function"){
            showToast("حجم الصورة كبير جدًا ولا يمكن معالجته. جرّب صورة أصغر أو صوّر البطاقة من مسافة أقرب.", "error", 4500);
        }
        return;
    }

    const reader = new FileReader();
    reader.onload = function(e){
        const img = new Image();
        img.onload = function(){
            try{
                const working = createEditorCanvasFromImage(img, IMAGE_EDITOR_MAX_SOURCE_SIDE);
                imageEditorState = {
                    file: file,
                    baseId: baseId,
                    inputId: inputId,
                    zoneId: zoneId,
                    previewId: previewId,
                    placeholderId: placeholderId,
                    wrapId: wrapId,
                    originalCanvas: cloneImageEditorCanvas(working),
                    workingCanvas: working,
                    previewCanvas: null,
                    finalCanvas: null,
                    enhancedCache: null,
                    enhanceLevel: 0,
                    cropMode: "rect",
                    stageMode: "adjust",
                    display: {x:0,y:0,w:0,h:0},
                    points: [],
                    dragging: null,
                    history: [],
                    raf: false,
                    lastMoveEvent: null,
                    uploaderConfig: uploaderConfig,
                    editorTitle: uploaderConfig && uploaderConfig.editorTitle || SONA3_IMAGE_EDITOR_DEFAULT_TITLE,
                    editorAriaLabel: uploaderConfig && uploaderConfig.editorAriaLabel || SONA3_IMAGE_EDITOR_DEFAULT_ARIA,
                    toolbarAriaLabel: uploaderConfig && uploaderConfig.toolbarAriaLabel || SONA3_IMAGE_EDITOR_DEFAULT_TOOLBAR_ARIA,
                    successMessage: uploaderConfig && uploaderConfig.successMessage || "تم اعتماد الصورة بنجاح",
                    onComplete: uploaderConfig && uploaderConfig.onComplete || null,
                    onCancel: uploaderConfig && uploaderConfig.onCancel || null,
                    formSnapshot: snapshotCaseFormValues(baseId, uploaderConfig)
                };
                cropState = imageEditorState;
                openImageEditorModal();
            }catch(err){
                console.error(err);
                if(typeof showToast === "function"){ showToast("تعذر تجهيز الصورة للتعديل", "error", 4500); }
            }
        };
        img.onerror = function(){
            if(typeof showToast === "function"){ showToast("تعذر فتح الصورة للتعديل", "error"); }
        };
        img.src = e.target.result;
    };
    reader.onerror = function(){
        if(typeof showToast === "function"){ showToast("تعذر قراءة الصورة", "error"); }
    };
    reader.readAsDataURL(file);
}

function createEditorCanvasFromImage(img, maxSide){
    let width = img.naturalWidth || img.width || 1;
    let height = img.naturalHeight || img.height || 1;
    const scale = Math.min(1, (maxSide || IMAGE_EDITOR_MAX_SOURCE_SIDE) / Math.max(width, height));
    width = Math.max(1, Math.round(width * scale));
    height = Math.max(1, Math.round(height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    return canvas;
}

function cloneImageEditorCanvas(src){
    const canvas = document.createElement("canvas");
    canvas.width = src.width;
    canvas.height = src.height;
    canvas.getContext("2d").drawImage(src, 0, 0);
    return canvas;
}

function getImageEditorDpr(){
    return Math.max(1, Math.min(3, window.devicePixelRatio || 1));
}

function getImageEditorRefs(){
    return {
        modal: document.getElementById("cropModal"),
        editor: document.getElementById("cropEditor"),
        stage: document.getElementById("cropEditorStage"),
        view: document.getElementById("cropViewCanvas"),
        layer: document.getElementById("cropLayerCanvas"),
        lens: document.getElementById("cropLens"),
        lensCanvas: document.getElementById("cropLensCanvas"),
        processing: document.getElementById("cropProcessingOverlay"),
        processingTitle: document.getElementById("cropProcessingTitle"),
        processingSub: document.getElementById("cropProcessingSub"),
        modeText: document.getElementById("cropModeText"),
        freeBtn: document.getElementById("cropFreeModeBtn"),
        rectBtn: document.getElementById("cropRectModeBtn"),
        enhanceBtn: document.getElementById("cropEnhanceBtn"),
        applyBtn: document.getElementById("cropApplyBtn"),
        useOriginalBtn: document.getElementById("cropUseOriginalBtn"),
        title: document.querySelector("#cropEditor .azkar-editor-title strong"),
        subtitle: document.getElementById("cropEditorSubtitle"),
        toolbar: document.getElementById("cropToolbar")
    };
}

function applyImageEditorContextUi(){
    const st = imageEditorState;
    const refs = getImageEditorRefs();
    if(!st){ return; }
    if(refs.title){ refs.title.textContent = st.editorTitle || SONA3_IMAGE_EDITOR_DEFAULT_TITLE; }
    if(refs.editor){ refs.editor.setAttribute("aria-label", st.editorAriaLabel || SONA3_IMAGE_EDITOR_DEFAULT_ARIA); }
    if(refs.toolbar){ refs.toolbar.setAttribute("aria-label", st.toolbarAriaLabel || SONA3_IMAGE_EDITOR_DEFAULT_TOOLBAR_ARIA); }
}

function openImageEditorModal(){
    const refs = getImageEditorRefs();
    if(!imageEditorState || !refs.modal){ return; }
    imageEditorState.cropMode = "rect";
    imageEditorState.stageMode = "adjust";
    imageEditorState.previewCanvas = null;
    imageEditorState.enhanceLevel = 0;
    imageEditorState.enhancedCache = null;
    imageEditorState.history = [];
    applyImageEditorContextUi();
    refs.modal.hidden = false;
    refs.modal.inert = false;
    refs.modal.style.display = "flex";
    refs.modal.setAttribute("aria-hidden", "false");
    pushSona3ImageHistory("image-editor");
    document.documentElement.classList.add("azkar-image-editor-open");
    document.body.classList.add("azkar-image-editor-open");
    updateImageEditorUi();
    setTimeout(function(){
        resizeImageEditorCanvas();
        fitImageEditorImage();
        resetImageEditorPoints();
        drawImageEditor();
    }, 40);
}

function closeCropModalOnly(){
    const refs = getImageEditorRefs();
    if(refs.modal){
        refs.modal.style.display = "none";
        refs.modal.setAttribute("aria-hidden", "true");
        refs.modal.inert = true;
        refs.modal.hidden = true;
    }
    document.documentElement.classList.remove("azkar-image-editor-open");
    document.body.classList.remove("azkar-image-editor-open");
    hideImageEditorLens();
    hideImageEditorProcessing();
}

function resizeImageEditorCanvas(){
    const st = imageEditorState;
    const refs = getImageEditorRefs();
    if(!st || !refs.stage || !refs.view || !refs.layer){ return; }
    const rect = refs.stage.getBoundingClientRect();
    if(rect.width < 20 || rect.height < 20){ return; }
    const ratio = getImageEditorDpr();
    [refs.view, refs.layer].forEach(function(canvas){
        canvas.width = Math.round(rect.width * ratio);
        canvas.height = Math.round(rect.height * ratio);
        canvas.style.width = rect.width + "px";
        canvas.style.height = rect.height + "px";
    });
    if(refs.lensCanvas){
        refs.lensCanvas.width = Math.round(118 * ratio);
        refs.lensCanvas.height = Math.round(118 * ratio);
    }
    fitImageEditorImage(true);
    drawImageEditor();
}

function fitImageEditorImage(keepPoints){
    const st = imageEditorState;
    const refs = getImageEditorRefs();
    if(!st || !st.workingCanvas || !refs.view){ return; }
    const stageW = refs.view.clientWidth || 1;
    const stageH = refs.view.clientHeight || 1;
    const scale = Math.min(stageW / st.workingCanvas.width, stageH / st.workingCanvas.height) * 0.94;
    const width = st.workingCanvas.width * scale;
    const height = st.workingCanvas.height * scale;
    st.display = {
        x: (stageW - width) / 2,
        y: (stageH - height) / 2,
        w: width,
        h: height
    };
    if(!keepPoints || !st.points || st.points.length !== 4){
        resetImageEditorPoints();
    }
}

function resetImageEditorPoints(){
    const st = imageEditorState;
    if(!st || !st.display){ return; }
    const d = st.display;
    const padX = d.w * 0.14;
    const padY = d.h * 0.22;
    st.points = [
        {x: d.x + padX, y: d.y + padY},
        {x: d.x + d.w - padX, y: d.y + padY},
        {x: d.x + d.w - padX, y: d.y + d.h - padY},
        {x: d.x + padX, y: d.y + d.h - padY}
    ];
    if(st.cropMode === "rect"){
        enforceImageEditorRect();
    }
}

function setImageEditorStageMode(mode){
    const st = imageEditorState;
    const refs = getImageEditorRefs();
    if(!st){ return; }
    st.stageMode = mode === "preview" ? "preview" : "adjust";
    if(refs.editor){ refs.editor.classList.toggle("preview-mode", st.stageMode === "preview"); }
    if(refs.applyBtn){ refs.applyBtn.textContent = st.stageMode === "preview" ? "اعتماد الصورة" : "تطبيق القص"; }
    if(refs.useOriginalBtn){ refs.useOriginalBtn.textContent = st.stageMode === "preview" ? "تعديل الحدود" : "كما هي"; }
    updateImageEditorUi();
}

function updateImageEditorUi(){
    const st = imageEditorState;
    const refs = getImageEditorRefs();
    if(!st){ return; }
    if(refs.freeBtn){ refs.freeBtn.classList.toggle("active", st.cropMode === "free"); }
    if(refs.rectBtn){ refs.rectBtn.classList.toggle("active", st.cropMode === "rect"); }
    if(refs.modeText){ refs.modeText.textContent = st.cropMode === "free" ? "قص حر" : "قص عادي"; }
    if(refs.enhanceBtn){
        refs.enhanceBtn.classList.toggle("active", st.enhanceLevel > 0);
        refs.enhanceBtn.classList.toggle("warning", st.enhanceLevel === 3);
        refs.enhanceBtn.title = ["بدون تحسين", "تحسين خفيف", "تحسين للطباعة", "تحسين نص"][st.enhanceLevel] || "تحسين للطباعة";
    }
}

function getImageEditorSourceCanvas(){
    const st = imageEditorState;
    if(!st || !st.workingCanvas){ return null; }
    if(st.enhanceLevel === 0){ return st.workingCanvas; }
    if(st.enhancedCache && st.enhancedCache.level === st.enhanceLevel && st.enhancedCache.source === st.workingCanvas){
        return st.enhancedCache.canvas;
    }
    const enhanced = applyImageEditorEnhancement(st.workingCanvas, st.enhanceLevel);
    st.enhancedCache = {level: st.enhanceLevel, source: st.workingCanvas, canvas: enhanced};
    return enhanced;
}

function drawImageEditor(){
    const st = imageEditorState;
    const refs = getImageEditorRefs();
    if(!st || !refs.view || !refs.layer){ return; }
    const ratio = getImageEditorDpr();
    const viewCtx = refs.view.getContext("2d");
    const layerCtx = refs.layer.getContext("2d");
    const sw = refs.view.clientWidth || 1;
    const sh = refs.view.clientHeight || 1;
    viewCtx.setTransform(ratio,0,0,ratio,0,0);
    layerCtx.setTransform(ratio,0,0,ratio,0,0);
    viewCtx.clearRect(0,0,sw,sh);
    layerCtx.clearRect(0,0,sw,sh);

    if(st.stageMode === "preview" && st.previewCanvas){
        drawCanvasContain(st.previewCanvas, viewCtx, sw, sh, 0.92);
        return;
    }

    const src = getImageEditorSourceCanvas();
    if(!src){ return; }
    viewCtx.drawImage(src, st.display.x, st.display.y, st.display.w, st.display.h);
    drawImageEditorOverlay(layerCtx, sw, sh);
}

function drawCanvasContain(canvas, ctx, width, height, paddingRatio){
    const scale = Math.min(width / canvas.width, height / canvas.height) * (paddingRatio || 0.92);
    const w = canvas.width * scale;
    const h = canvas.height * scale;
    ctx.drawImage(canvas, (width - w) / 2, (height - h) / 2, w, h);
}

function drawImageEditorOverlay(ctx, width, height){
    const st = imageEditorState;
    if(!st || !st.points || st.points.length !== 4){ return; }
    const points = st.points;
    ctx.save();
    ctx.fillStyle = "rgba(0,0,0,.36)";
    ctx.fillRect(0,0,width,height);
    ctx.globalCompositeOperation = "destination-out";
    ctx.beginPath();
    points.forEach(function(p, i){ if(i){ ctx.lineTo(p.x, p.y); }else{ ctx.moveTo(p.x, p.y); } });
    ctx.closePath();
    ctx.fill();
    ctx.globalCompositeOperation = "source-over";
    ctx.strokeStyle = "rgba(24,214,143,.98)";
    ctx.lineWidth = 2.5;
    ctx.shadowColor = "rgba(24,214,143,.33)";
    ctx.shadowBlur = 5;
    ctx.beginPath();
    points.forEach(function(p, i){ if(i){ ctx.lineTo(p.x, p.y); }else{ ctx.moveTo(p.x, p.y); } });
    ctx.closePath();
    ctx.stroke();
    ctx.shadowBlur = 0;

    points.forEach(function(p){
        ctx.beginPath();
        ctx.fillStyle = "#f8fffb";
        ctx.strokeStyle = "rgba(24,214,143,.98)";
        ctx.lineWidth = 2.5;
        ctx.arc(p.x, p.y, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
    });

    getImageEditorEdgeHandles().forEach(function(handle){
        ctx.save();
        ctx.translate(handle.x, handle.y);
        ctx.rotate(handle.angle);
        ctx.fillStyle = "rgba(24,214,143,.92)";
        ctx.strokeStyle = "rgba(255,255,255,.88)";
        ctx.lineWidth = 2;
        drawRoundRect(ctx, -14, -4.5, 28, 9, 5);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
    });
    ctx.restore();
}

function drawRoundRect(ctx, x, y, w, h, r){
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}

function getImageEditorEdgeHandles(){
    const st = imageEditorState;
    const points = st && st.points ? st.points : [];
    const out = [];
    for(let i = 0; i < 4; i++){
        const a = points[i];
        const b = points[(i + 1) % 4];
        if(!a || !b){ continue; }
        out.push({x:(a.x+b.x)/2, y:(a.y+b.y)/2, angle:Math.atan2(b.y-a.y,b.x-a.x), edge:i});
    }
    return out;
}

function getImageEditorPointerPosition(event){
    const refs = getImageEditorRefs();
    const rect = refs.layer.getBoundingClientRect();
    return {x: event.clientX - rect.left, y: event.clientY - rect.top};
}

function hitTestImageEditor(point){
    const st = imageEditorState;
    if(!st || !st.points){ return null; }
    const cornerHit = 30;
    const edgeHit = 25;
    for(let i = 0; i < st.points.length; i++){
        if(Math.hypot(point.x - st.points[i].x, point.y - st.points[i].y) < cornerHit){
            return {type:"corner", i:i};
        }
    }
    for(const handle of getImageEditorEdgeHandles()){
        if(Math.hypot(point.x - handle.x, point.y - handle.y) < edgeHit){
            return {type:"edge", i:handle.edge};
        }
    }
    return null;
}

function clampImageEditorScreenPoint(point){
    const refs = getImageEditorRefs();
    const maxW = (refs.view && refs.view.clientWidth) || 1;
    const maxH = (refs.view && refs.view.clientHeight) || 1;
    const margin = 8;
    point.x = clampNumber(point.x, margin, maxW - margin);
    point.y = clampNumber(point.y, margin, maxH - margin);
}

function enforceImageEditorRect(){
    const st = imageEditorState;
    if(!st || !st.points || st.points.length !== 4){ return; }
    const xs = st.points.map(p => p.x);
    const ys = st.points.map(p => p.y);
    const left = Math.min.apply(null, xs);
    const right = Math.max.apply(null, xs);
    const top = Math.min.apply(null, ys);
    const bottom = Math.max.apply(null, ys);
    st.points = [
        {x:left, y:top},
        {x:right, y:top},
        {x:right, y:bottom},
        {x:left, y:bottom}
    ];
}

function dragImageEditorFree(point, dx, dy){
    const st = imageEditorState;
    if(!st || !st.dragging){ return; }
    if(st.dragging.type === "corner"){
        const p = st.points[st.dragging.i];
        p.x = point.x;
        p.y = point.y;
        clampImageEditorScreenPoint(p);
    }else{
        const i = st.dragging.i;
        const j = (i + 1) % 4;
        st.points[i].x += dx;
        st.points[i].y += dy;
        st.points[j].x += dx;
        st.points[j].y += dy;
        clampImageEditorScreenPoint(st.points[i]);
        clampImageEditorScreenPoint(st.points[j]);
    }
}

function dragImageEditorRect(point, dx, dy){
    const st = imageEditorState;
    if(!st || !st.dragging){ return; }
    const xs = st.dragging.orig.map(p => p.x);
    const ys = st.dragging.orig.map(p => p.y);
    let left = Math.min.apply(null, xs);
    let right = Math.max.apply(null, xs);
    let top = Math.min.apply(null, ys);
    let bottom = Math.max.apply(null, ys);

    if(st.dragging.type === "corner"){
        const i = st.dragging.i;
        if(i === 0){ left = point.x; top = point.y; }
        else if(i === 1){ right = point.x; top = point.y; }
        else if(i === 2){ right = point.x; bottom = point.y; }
        else { left = point.x; bottom = point.y; }
    }else{
        const i = st.dragging.i;
        if(i === 0){ top += dy; }
        else if(i === 1){ right += dx; }
        else if(i === 2){ bottom += dy; }
        else { left += dx; }
    }

    const minSize = 40;
    if(right - left < minSize){
        if(st.dragging.i === 1 || st.dragging.i === 2){ right = left + minSize; } else { left = right - minSize; }
    }
    if(bottom - top < minSize){
        if(st.dragging.i === 2 || st.dragging.i === 3){ bottom = top + minSize; } else { top = bottom - minSize; }
    }

    const refs = getImageEditorRefs();
    const maxW = (refs.view && refs.view.clientWidth) || 1;
    const maxH = (refs.view && refs.view.clientHeight) || 1;
    left = clampNumber(left, 8, maxW - 48);
    right = clampNumber(right, 48, maxW - 8);
    top = clampNumber(top, 8, maxH - 48);
    bottom = clampNumber(bottom, 48, maxH - 8);
    st.points = [
        {x:left, y:top},
        {x:right, y:top},
        {x:right, y:bottom},
        {x:left, y:bottom}
    ];
}

function doImageEditorDrag(event){
    const st = imageEditorState;
    if(!st || !st.dragging){ return; }
    const point = getImageEditorPointerPosition(event);
    const dx = point.x - st.dragging.start.x;
    const dy = point.y - st.dragging.start.y;
    st.points = st.dragging.orig.map(p => ({x:p.x, y:p.y}));
    if(st.cropMode === "rect"){
        dragImageEditorRect(point, dx, dy);
    }else{
        dragImageEditorFree(point, dx, dy);
    }
    drawImageEditor();
    const focus = getImageEditorDragFocusPoint();
    showImageEditorLens(focus);
    drawImageEditorLens(focus);
}

function getImageEditorDragFocusPoint(){
    const st = imageEditorState;
    if(!st || !st.dragging){ return null; }
    if(st.dragging.type === "corner"){
        return {x:st.points[st.dragging.i].x, y:st.points[st.dragging.i].y};
    }
    const i = st.dragging.i;
    const j = (i + 1) % 4;
    return {x:(st.points[i].x + st.points[j].x) / 2, y:(st.points[i].y + st.points[j].y) / 2};
}

function showImageEditorLens(point){
    const refs = getImageEditorRefs();
    if(!refs.lens || !point){ return; }
    const size = 118;
    const margin = 12;
    const sideGap = 116;
    const verticalGap = 96;
    const width = (refs.view && refs.view.clientWidth) || 1;
    const height = (refs.view && refs.view.clientHeight) || 1;
    let x = point.x < width / 2 ? point.x + sideGap : point.x - sideGap - size;
    let y = point.y - size - verticalGap;
    if(y < margin){ y = point.y + verticalGap; }
    x = clampNumber(x, margin, width - size - margin);
    y = clampNumber(y, margin, height - size - margin);
    refs.lens.style.display = "block";
    refs.lens.style.left = x + "px";
    refs.lens.style.top = y + "px";
}

function hideImageEditorLens(){
    const refs = getImageEditorRefs();
    if(refs.lens){ refs.lens.style.display = "none"; }
}

function drawImageEditorLens(point){
    const refs = getImageEditorRefs();
    if(!point || !refs.lensCanvas || !refs.view || !refs.layer){ return; }
    const ratio = getImageEditorDpr();
    const lensCtx = refs.lensCanvas.getContext("2d");
    const sw = refs.view.clientWidth || 1;
    const sh = refs.view.clientHeight || 1;
    const zoom = 2.65;
    lensCtx.setTransform(ratio,0,0,ratio,0,0);
    lensCtx.clearRect(0,0,118,118);
    lensCtx.save();
    lensCtx.beginPath();
    lensCtx.arc(59,59,56,0,Math.PI*2);
    lensCtx.clip();
    lensCtx.translate(59,59);
    lensCtx.scale(zoom,zoom);
    lensCtx.translate(-point.x,-point.y);
    lensCtx.drawImage(refs.view,0,0,refs.view.width,refs.view.height,0,0,sw,sh);
    lensCtx.drawImage(refs.layer,0,0,refs.layer.width,refs.layer.height,0,0,sw,sh);
    lensCtx.restore();
    lensCtx.setTransform(ratio,0,0,ratio,0,0);
    lensCtx.strokeStyle = "rgba(24,214,143,.95)";
    lensCtx.lineWidth = 1.8;
    lensCtx.beginPath();
    lensCtx.moveTo(59,36);
    lensCtx.lineTo(59,82);
    lensCtx.moveTo(36,59);
    lensCtx.lineTo(82,59);
    lensCtx.stroke();
}

function screenPointsToImagePoints(points){
    const st = imageEditorState;
    if(!st || !st.workingCanvas){ return []; }
    const src = getImageEditorSourceCanvas() || st.workingCanvas;
    const d = st.display;
    return points.map(function(point){
        return {
            x: (point.x - d.x) / d.w * src.width,
            y: (point.y - d.y) / d.h * src.height
        };
    });
}

function normalImageEditorCrop(source, points){
    const left = clampNumber(Math.min.apply(null, points.map(p => p.x)), 0, source.width - 1);
    const right = clampNumber(Math.max.apply(null, points.map(p => p.x)), left + 1, source.width);
    const top = clampNumber(Math.min.apply(null, points.map(p => p.y)), 0, source.height - 1);
    const bottom = clampNumber(Math.max.apply(null, points.map(p => p.y)), top + 1, source.height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(right - left));
    canvas.height = Math.max(1, Math.round(bottom - top));
    canvas.getContext("2d").drawImage(source, left, top, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
    return canvas;
}

function distanceBetweenPoints(a, b){
    return Math.hypot(a.x - b.x, a.y - b.y);
}

function solveImageEditorLinearSystem(matrix, values){
    const n = 8;
    for(let i = 0; i < n; i++){
        let max = i;
        for(let r = i + 1; r < n; r++){
            if(Math.abs(matrix[r][i]) > Math.abs(matrix[max][i])){ max = r; }
        }
        const tmpRow = matrix[i]; matrix[i] = matrix[max]; matrix[max] = tmpRow;
        const tmpVal = values[i]; values[i] = values[max]; values[max] = tmpVal;
        let pivot = matrix[i][i] || 1e-12;
        for(let c = i; c < n; c++){ matrix[i][c] /= pivot; }
        values[i] /= pivot;
        for(let r = 0; r < n; r++){
            if(r === i){ continue; }
            const factor = matrix[r][i];
            for(let c = i; c < n; c++){ matrix[r][c] -= factor * matrix[i][c]; }
            values[r] -= factor * values[i];
        }
    }
    return values;
}

function homographyFromRectToQuad(width, height, quad){
    const dst = [
        {u:0, v:0, x:quad[0].x, y:quad[0].y},
        {u:width, v:0, x:quad[1].x, y:quad[1].y},
        {u:width, v:height, x:quad[2].x, y:quad[2].y},
        {u:0, v:height, x:quad[3].x, y:quad[3].y}
    ];
    const matrix = [];
    const values = [];
    dst.forEach(function(p){
        matrix.push([p.u,p.v,1,0,0,0,-p.x*p.u,-p.x*p.v]); values.push(p.x);
        matrix.push([0,0,0,p.u,p.v,1,-p.y*p.u,-p.y*p.v]); values.push(p.y);
    });
    return solveImageEditorLinearSystem(matrix, values);
}

function sampleImageEditorBilinear(srcData, width, height, x, y, outData, outIndex){
    if(x < 0 || y < 0 || x >= width - 1 || y >= height - 1){
        outData[outIndex + 3] = 0;
        return;
    }
    const x0 = Math.floor(x), y0 = Math.floor(y), x1 = x0 + 1, y1 = y0 + 1;
    const dx = x - x0, dy = y - y0;
    const i00 = (y0 * width + x0) * 4;
    const i10 = (y0 * width + x1) * 4;
    const i01 = (y1 * width + x0) * 4;
    const i11 = (y1 * width + x1) * 4;
    for(let k = 0; k < 4; k++){
        const v0 = srcData[i00+k] * (1-dx) + srcData[i10+k] * dx;
        const v1 = srcData[i01+k] * (1-dx) + srcData[i11+k] * dx;
        outData[outIndex+k] = v0 * (1-dy) + v1 * dy;
    }
}

function renderPerspectiveCropCanvas(source, quad){
    let outW = Math.max(distanceBetweenPoints(quad[0], quad[1]), distanceBetweenPoints(quad[3], quad[2]));
    let outH = Math.max(distanceBetweenPoints(quad[0], quad[3]), distanceBetweenPoints(quad[1], quad[2]));
    const ratio = Math.min(1, IMAGE_EDITOR_OUTPUT_MAX_SIDE / Math.max(outW, outH));
    outW = Math.max(1, Math.round(outW * ratio));
    outH = Math.max(1, Math.round(outH * ratio));
    const homography = homographyFromRectToQuad(outW, outH, quad);
    const out = document.createElement("canvas");
    out.width = outW;
    out.height = outH;
    const outCtx = out.getContext("2d");
    const srcCtx = source.getContext("2d", {willReadFrequently:true});
    const srcData = srcCtx.getImageData(0, 0, source.width, source.height).data;
    const outImage = outCtx.createImageData(outW, outH);
    const outData = outImage.data;
    for(let y = 0; y < outH; y++){
        for(let x = 0; x < outW; x++){
            const den = homography[6] * x + homography[7] * y + 1;
            const srcX = (homography[0] * x + homography[1] * y + homography[2]) / den;
            const srcY = (homography[3] * x + homography[4] * y + homography[5]) / den;
            const outIndex = (y * outW + x) * 4;
            sampleImageEditorBilinear(srcData, source.width, source.height, srcX, srcY, outData, outIndex);
        }
    }
    outCtx.putImageData(outImage, 0, 0);
    return out;
}

function applyImageEditorEnhancement(source, level){
    const canvas = cloneImageEditorCanvas(source);
    const ctx = canvas.getContext("2d", {willReadFrequently:true});
    const img = ctx.getImageData(0,0,canvas.width,canvas.height);
    const data = img.data;
    const contrast = [1,1.08,1.16,1.24][level] || 1;
    const brightness = [0,7,13,20][level] || 0;
    const sharpness = [0,.08,.12,.16][level] || 0;
    for(let i = 0; i < data.length; i += 4){
        let r = data[i], g = data[i+1], b = data[i+2];
        r = (r - 128) * contrast + 128 + brightness;
        g = (g - 128) * contrast + 128 + brightness;
        b = (b - 128) * contrast + 128 + brightness;
        if(level === 3){
            const gray = .299*r + .587*g + .114*b;
            r = g = b = (gray - 128) * 1.18 + 128 + 8;
        }
        data[i] = clampNumber(Math.round(r), 0, 255);
        data[i+1] = clampNumber(Math.round(g), 0, 255);
        data[i+2] = clampNumber(Math.round(b), 0, 255);
        data[i+3] = 255;
    }
    ctx.putImageData(img,0,0);
    if(sharpness > 0){ sharpenImageEditorCanvas(canvas, sharpness); }
    return canvas;
}

function sharpenImageEditorCanvas(canvas, amount){
    const ctx = canvas.getContext("2d", {willReadFrequently:true});
    const width = canvas.width;
    const height = canvas.height;
    const src = ctx.getImageData(0,0,width,height);
    const dst = ctx.createImageData(width,height);
    const s = src.data;
    const d = dst.data;
    for(let y = 1; y < height - 1; y++){
        for(let x = 1; x < width - 1; x++){
            const i = (y * width + x) * 4;
            for(let k = 0; k < 3; k++){
                const center = s[i+k] * (1 + 4 * amount);
                const neighbors = (s[i-4+k] + s[i+4+k] + s[i-width*4+k] + s[i+width*4+k]) * amount;
                d[i+k] = clampNumber(Math.round(center - neighbors), 0, 255);
            }
            d[i+3] = s[i+3];
        }
    }
    ctx.putImageData(dst, 0, 0);
}

function rotateEditorImage(degrees){
    const st = imageEditorState;
    if(!st || !st.workingCanvas){ return; }
    st.history.push(cloneImageEditorCanvas(st.workingCanvas));
    const source = st.workingCanvas;
    const canvas = document.createElement("canvas");
    canvas.width = source.height;
    canvas.height = source.width;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.translate(canvas.width/2, canvas.height/2);
    ctx.rotate(degrees * Math.PI / 180);
    ctx.drawImage(source, -source.width/2, -source.height/2);
    st.workingCanvas = canvas;
    st.enhancedCache = null;
    st.previewCanvas = null;
    setImageEditorStageMode("adjust");
    fitImageEditorImage(false);
    resetImageEditorPoints();
    drawImageEditor();
    showImageEditorToast("تم التدوير");
}

function cycleImageEditorEnhancement(){
    const st = imageEditorState;
    if(!st){ return; }
    st.enhanceLevel = (st.enhanceLevel + 1) % 4;
    st.enhancedCache = null;
    updateImageEditorUi();
    drawImageEditor();
    showImageEditorToast(["بدون تحسين", "تحسين خفيف", "تحسين للطباعة", "تحسين نص"][st.enhanceLevel]);
}

function setImageEditorMode(mode){
    const st = imageEditorState;
    if(!st){ return; }
    st.cropMode = mode === "free" ? "free" : "rect";
    if(st.cropMode === "rect"){ enforceImageEditorRect(); }
    updateImageEditorUi();
    drawImageEditor();
}

function showImageEditorProcessing(title, sub){
    const refs = getImageEditorRefs();
    if(refs.processingTitle){ refs.processingTitle.textContent = title || "جاري تجهيز الصورة..."; }
    if(refs.processingSub){ refs.processingSub.textContent = sub || "يتم تطبيق التعديلات وتجهيز النسخة النهائية."; }
    if(refs.processing){ refs.processing.classList.add("show"); refs.processing.setAttribute("aria-hidden", "false"); }
}

function hideImageEditorProcessing(){
    const refs = getImageEditorRefs();
    if(refs.processing){ refs.processing.classList.remove("show"); refs.processing.setAttribute("aria-hidden", "true"); }
}

function runImageEditorWithProcessing(title, sub, work){
    showImageEditorProcessing(title, sub);
    return new Promise(function(resolve){
        setTimeout(function(){
            try{
                resolve(work());
            }catch(err){
                console.error(err);
                showImageEditorToast("حدث خطأ أثناء تجهيز الصورة", "error");
                resolve(null);
            }finally{
                hideImageEditorProcessing();
            }
        }, 80);
    });
}

function confirmCropImage(){
    const st = imageEditorState;
    if(!st){ return; }
    if(st.stageMode === "preview"){
        if(!st.previewCanvas){ showImageEditorToast("لا توجد نتيجة لاعتمادها"); return; }
        runImageEditorWithProcessing("جاري اعتماد الصورة...", "يتم تجهيز النسخة النهائية والضغط الداخلي حسب إعدادات النظام.", function(){
            return cloneImageEditorCanvas(st.previewCanvas);
        }).then(function(result){
            if(result){ finalizeEditedImageCanvas(result); }
        });
        return;
    }
    if(!st.workingCanvas){ showImageEditorToast("اختر صورة أولًا"); return; }
    runImageEditorWithProcessing("جاري تطبيق القص...", "انتظر لحظة أثناء تجهيز معاينة النتيجة.", function(){
        const source = getImageEditorSourceCanvas();
        const imagePoints = screenPointsToImagePoints(st.points);
        if(st.cropMode === "rect"){
            return normalImageEditorCrop(source, imagePoints);
        }
        return renderPerspectiveCropCanvas(source, imagePoints);
    }).then(function(result){
        if(!result){ showImageEditorToast("تعذر تطبيق القص، جرّب ضبط الحدود مرة أخرى", "error"); return; }
        st.previewCanvas = result;
        setImageEditorStageMode("preview");
        drawImageEditor();
        showImageEditorToast(st.cropMode === "rect" ? "راجع نتيجة القص العادي" : "راجع نتيجة القص وتصحيح الميلان");
    });
}

function finalizeEditedImageCanvas(canvas){
    const st = imageEditorState;
    if(!st){ return; }
    canvas.toBlob(function(blob){
        if(!blob){
            showImageEditorToast("تعذر إنشاء الصورة بعد التعديل", "error");
            return;
        }
        const safeName = String(st.file.name || "card-image.jpg").replace(/\.[^.]+$/, "") + "_edited.jpg";
        const editedFile = new File([blob], safeName, {type:"image/jpeg"});
        rememberUploadFile(st.baseId, editedFile);
        showUploadPreview(editedFile, st.zoneId, st.previewId, st.placeholderId, st.wrapId);
        restoreCaseFormValues(st.formSnapshot);
        const onComplete = st.onComplete;
        const callbackContext = {
            baseId: st.baseId,
            inputId: st.inputId,
            zoneId: st.zoneId,
            previewId: st.previewId,
            placeholderId: st.placeholderId,
            wrapId: st.wrapId
        };
        const successMessage = st.successMessage || "تم اعتماد الصورة بنجاح";
        imageEditorState = null;
        cropState = null;
        closeSona3ImageHistoryThen("image-editor", function(){
            closeCropModalOnly();
            showImageEditorToast(successMessage, "success");
            if(typeof onComplete === "function"){
                try{
                    Promise.resolve(onComplete(editedFile, callbackContext)).catch(function(error){
                        console.error("Sona3 image uploader onComplete failed", error);
                    });
                }catch(error){
                    console.error("Sona3 image uploader onComplete failed", error);
                }
            }
        });
    }, "image/jpeg", 0.9);
}

function useOriginalCropImage(){
    const st = imageEditorState;
    if(!st){ return; }
    if(st.stageMode === "preview"){
        st.previewCanvas = null;
        setImageEditorStageMode("adjust");
        drawImageEditor();
        showImageEditorToast("تم الرجوع لتعديل الحدود");
        return;
    }
    st.previewCanvas = cloneImageEditorCanvas(st.originalCanvas);
    setImageEditorStageMode("preview");
    drawImageEditor();
    showImageEditorToast("راجع الصورة كما هي قبل الاعتماد");
}

function cancelCropImage(fromHistory){
    if(releaseSona3ImageHistory("image-editor", fromHistory === true)){ return; }
    const st = imageEditorState;
    if(st){
        const input = document.getElementById(st.inputId);
        if(input){ input.value = ""; }
    }
    const onCancel = st && st.onCancel;
    const callbackContext = st ? {baseId:st.baseId,inputId:st.inputId} : null;
    imageEditorState = null;
    cropState = null;
    closeCropModalOnly();
    if(typeof onCancel === "function"){
        try{ onCancel(callbackContext); }catch(error){ console.error("Sona3 image uploader onCancel failed", error); }
    }
}

function undoImageEditorStep(){
    const st = imageEditorState;
    if(!st){ return; }
    if(st.stageMode === "preview"){
        st.previewCanvas = null;
        setImageEditorStageMode("adjust");
        drawImageEditor();
        showImageEditorToast("تم الرجوع للتعديل");
        return;
    }
    if(st.history && st.history.length){
        st.workingCanvas = st.history.pop();
        st.enhancedCache = null;
        st.previewCanvas = null;
        fitImageEditorImage(false);
        resetImageEditorPoints();
        drawImageEditor();
        showImageEditorToast("تم التراجع");
    }else{
        showImageEditorToast("لا يوجد تراجع");
    }
}

(function setupPremiumImageEditorEvents(){
    function bind(){
        const refs = getImageEditorRefs();
        if(!refs.layer || refs.layer.dataset.azkarEditorBound === "1"){ return; }
        refs.layer.dataset.azkarEditorBound = "1";

        refs.layer.addEventListener("pointerdown", function(e){
            const st = imageEditorState;
            if(!st || st.stageMode !== "adjust"){ return; }
            e.preventDefault();
            refs.layer.setPointerCapture(e.pointerId);
            const point = getImageEditorPointerPosition(e);
            const hit = hitTestImageEditor(point);
            if(hit){
                st.dragging = {type:hit.type, i:hit.i, start:point, orig:st.points.map(p => ({x:p.x, y:p.y}))};
                showImageEditorLens(point);
                drawImageEditorLens(point);
            }
        });

        refs.layer.addEventListener("pointermove", function(e){
            const st = imageEditorState;
            if(!st || !st.dragging){ return; }
            e.preventDefault();
            st.lastMoveEvent = e;
            if(!st.raf){
                st.raf = true;
                requestAnimationFrame(function(){
                    st.raf = false;
                    if(st.lastMoveEvent){ doImageEditorDrag(st.lastMoveEvent); }
                });
            }
        });

        function endDrag(){
            const st = imageEditorState;
            if(st && st.dragging){
                st.dragging = null;
                hideImageEditorLens();
                drawImageEditor();
            }
        }
        refs.layer.addEventListener("pointerup", endDrag);
        refs.layer.addEventListener("pointercancel", endDrag);

        const closeBtn = document.getElementById("cropCloseBtn");
        const cancelBtn = document.getElementById("cropCancelBtn");
        const undoBtn = document.getElementById("cropUndoBtn");
        const rotateRight = document.getElementById("cropRotateRightBtn");
        const rotateLeft = document.getElementById("cropRotateLeftBtn");
        if(closeBtn){ closeBtn.addEventListener("click", cancelCropImage); }
        if(cancelBtn){ cancelBtn.addEventListener("click", cancelCropImage); }
        if(undoBtn){ undoBtn.addEventListener("click", undoImageEditorStep); }
        if(refs.freeBtn){ refs.freeBtn.addEventListener("click", function(){ setImageEditorMode("free"); }); }
        if(refs.rectBtn){ refs.rectBtn.addEventListener("click", function(){ setImageEditorMode("rect"); }); }
        if(refs.enhanceBtn){ refs.enhanceBtn.addEventListener("click", cycleImageEditorEnhancement); }
        if(rotateRight){ rotateRight.addEventListener("click", function(){ rotateEditorImage(90); }); }
        if(rotateLeft){ rotateLeft.addEventListener("click", function(){ rotateEditorImage(-90); }); }
        if(refs.applyBtn){ refs.applyBtn.addEventListener("click", confirmCropImage); }
        if(refs.useOriginalBtn){ refs.useOriginalBtn.addEventListener("click", useOriginalCropImage); }
        window.addEventListener("resize", resizeImageEditorCanvas, {passive:true});
    }
    if(document.readyState === "loading"){
        document.addEventListener("DOMContentLoaded", bind);
    }else{
        bind();
    }
})();


/* ===== A6) Existing image preview and Drive fallback ===== */
function showExistingImageInUploadZone(src, zoneId, previewId, placeholderId, wrapId){
    const originalSrc = cleanImageUrl(src || "");
    const candidates = getDriveImageCandidates(originalSrc);
    const firstSrc = candidates[0] || "";
    const img = document.getElementById(previewId);
    const wrap = document.getElementById(wrapId);
    const ph = document.getElementById(placeholderId);
    const zone = document.getElementById(zoneId);

    if(!firstSrc){
        if(img){
            img.removeAttribute("src");
            img.style.display = "none";
            img.onerror = null;
            img.removeAttribute("data-original-src");
            img.removeAttribute("data-fallback-index");
        }
        if(wrap){ wrap.style.display = "none"; }
        if(ph){ ph.style.display = "flex"; }
        if(zone){ zone.classList.remove("has-image"); }
        return;
    }

    if(img){
        img.setAttribute("data-original-src", originalSrc);
        img.setAttribute("data-fallback-index", "0");
        img.onerror = function(){ handleDriveImageError(img); };
        img.onclick = function(){ openLightbox(img.src); };
        img.src = firstSrc;
        img.style.display = "block";
    }
    if(wrap){ wrap.style.display = "flex"; }
    if(ph){ ph.style.display = "none"; }
    if(zone){ zone.classList.add("has-image"); }
}

function clearUploadZone(e, inputId, zoneId, previewId, placeholderId, wrapId){
    e.stopPropagation();
    rememberUploadFile(inputId, null);
    getUploadInputIds(inputId).forEach(id=>{
        const inp = document.getElementById(id);
        if(inp){ inp.value=''; }
    });
    const img = document.getElementById(previewId);
    if(img){
        img.removeAttribute("src");
        img.style.display='none';
        img.onerror = null;
        img.removeAttribute("data-original-src");
        img.removeAttribute("data-fallback-index");
    }
    const wrap = document.getElementById(wrapId);
    if(wrap){ wrap.style.display='none'; }
    const ph = document.getElementById(placeholderId);
    if(ph){ ph.style.display='flex'; }
    const zone = document.getElementById(zoneId);
    if(zone){ zone.classList.remove('has-image'); }
}

function handleZoneDragOver(e, zoneId){
    e.preventDefault();
    const z = document.getElementById(zoneId);
    if(z) z.classList.add('dragover');
}

function handleZoneDragLeave(zoneId){
    const z = document.getElementById(zoneId);
    if(z) z.classList.remove('dragover');
}

function handleZoneDrop(e, inputId, zoneId, previewId){
    e.preventDefault();
    handleZoneDragLeave(zoneId);
    const file = e.dataTransfer.files[0];
    if(!file || !file.type.startsWith('image/')) return;

    const config = getSona3ImageUploaderConfig(inputId);
    if(config){
        prepareSelectedImageForCrop(file, inputId, inputId, config.zoneId, config.previewId, config.placeholderId, config.wrapId);
        return;
    }

    /* Legacy fallback remains for pages that call the old handler before registration. */
    const map = {
        image1: ['uploadZone1','preview1','placeholder1','previewWrap1'],
        image2: ['uploadZone2','preview2','placeholder2','previewWrap2'],
        editImage1: ['editUploadZone1','editPreview1','editPlaceholder1','editPreviewWrap1'],
        editImage2: ['editUploadZone2','editPreview2','editPlaceholder2','editPreviewWrap2']
    };
    const ids = map[inputId];
    if(ids){
        prepareSelectedImageForCrop(file, inputId, inputId, ids[0], ids[1], ids[2], ids[3]);
    }
}

function openSona3ImageEditor(file, options){
    const config = registerSona3ImageUploader(options || {});
    if(!config || !file){ return false; }
    prepareSelectedImageForCrop(file, config.baseId, config.baseId, config.zoneId, config.previewId, config.placeholderId, config.wrapId);
    return true;
}

function imageExtensionFromMime(mime){
    const clean = String(mime || "").toLowerCase().split(";")[0].trim();
    const map = {"image/jpeg":"jpg","image/jpg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif","image/heic":"heic","image/heif":"heif","image/avif":"avif"};
    return map[clean] || "jpg";
}

async function fileFromExistingImageUrl(url, preferredName){
    const cleanUrl = String(url || "").trim();
    if(!cleanUrl){ throw new Error("لا توجد صورة حالية قابلة للتعديل"); }
    const response = await fetch(cleanUrl, {method:"GET", credentials:"omit", cache:"no-store"});
    if(!response.ok){ throw new Error("تعذر تحميل الصورة الحالية من التخزين"); }
    const blob = await response.blob();
    if(!blob || !blob.size){ throw new Error("ملف الصورة الحالية فارغ"); }
    const mime = blob.type || "image/jpeg";
    const base = String(preferredName || "current-image").replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9_-]+/g, "-") || "current-image";
    return new File([blob], base + "." + imageExtensionFromMime(mime), {type:mime, lastModified:Date.now()});
}

async function editExistingUploadImage(event, baseId){
    if(event){ event.stopPropagation(); event.preventDefault(); }
    const config = getSona3ImageUploaderConfig(baseId);
    if(!config){
        if(typeof showToast === "function") showToast("محرر الصورة غير جاهز", "error", 4500);
        return false;
    }
    const preview = document.getElementById(config.previewId);
    const source = preview && (preview.currentSrc || preview.src || preview.getAttribute("data-original-src")) || "";
    if(!source){
        if(typeof showToast === "function") showToast("لا توجد صورة حالية لتعديلها", "warning", 4000);
        return false;
    }
    try{
        if(typeof showLoader === "function") showLoader("جاري فتح الصورة الحالية داخل المحرر...");
        const file = await fileFromExistingImageUrl(source, baseId);
        return openSona3ImageEditor(file, config);
    }catch(error){
        if(typeof showToast === "function") showToast(error && error.message || "تعذر فتح الصورة الحالية داخل المحرر", "error", 5500);
        return false;
    }finally{
        if(typeof hideLoader === "function") hideLoader();
    }
}

window.registerSona3ImageUploader = registerSona3ImageUploader;
window.bindSona3ImageUploader = bindSona3ImageUploader;
window.editExistingUploadImage = editExistingUploadImage;
window.SONA3_IMAGE_EDITOR = Object.freeze({
    registerUploader: registerSona3ImageUploader,
    bindUploader: bindSona3ImageUploader,
    openFile: openSona3ImageEditor,
    editExisting: editExistingUploadImage,
    getSelectedFile: getSelectedUploadFile,
    getUploaderConfig: getSona3ImageUploaderConfig
});

/* ===== A7) Unified lightbox + original-file download ===== */
const sona3LightboxState = {displayUrl:"", originalUrl:"", fileName:"صورة", mimeType:"", r2Key:"", caseName:"", description:""};

(function(){
    const lb = document.createElement('div');
    lb.id = 'imgLightbox';
    lb.innerHTML = '<div id="imgLightboxToolbar"><button id="imgLightboxDownload" type="button" onclick="downloadLightboxOriginal()" title="تنزيل الصورة الأصلية">⬇</button><button id="imgLightboxClose" type="button" onclick="closeLightbox()" title="إغلاق">✕</button></div><img id="imgLightboxImg" src="" alt="">';
    lb.addEventListener('click', function(e){ if(e.target===lb) closeLightbox(); });
    document.addEventListener('keydown', function(e){ if(e.key === 'Escape' && lb.classList.contains('open')) closeLightbox(); });
    document.body.appendChild(lb);
})();

function lightboxOptionsFromSource(source, options){
    options = options || {};
    function fileNameFor(explicitName, caseName, description){
        if(explicitName){ return String(explicitName); }
        return [caseName, description].filter(Boolean).join(" - ") || "صورة";
    }
    if(source && typeof source === "object" && source.nodeType === 1){
        const displayUrl = source.getAttribute("data-med-image") || source.getAttribute("data-display-url") || source.currentSrc || source.src || "";
        const caseName = source.getAttribute("data-case-name") || options.caseName || "";
        const description = source.getAttribute("data-image-description") || source.alt || options.description || "صورة";
        return {
            displayUrl: displayUrl,
            originalUrl: source.getAttribute("data-med-download-url") || source.getAttribute("data-download-url") || source.getAttribute("data-original-src") || options.originalUrl || displayUrl,
            fileName: fileNameFor(source.getAttribute("data-med-download-name") || source.getAttribute("data-download-name") || options.fileName, caseName, description),
            mimeType: source.getAttribute("data-med-download-mime") || source.getAttribute("data-download-mime") || options.mimeType || "",
            r2Key: source.getAttribute("data-sona3-r2-key") || source.getAttribute("data-r2-key") || options.r2Key || "",
            caseName: caseName,
            description: description
        };
    }
    if(source && typeof source === "object"){
        const caseName = String(source.caseName || options.caseName || "");
        const description = String(source.description || source.alt || options.description || "صورة");
        return {
            displayUrl:String(source.displayUrl || source.url || options.displayUrl || ""),
            originalUrl:String(source.originalUrl || source.downloadUrl || source.url || options.originalUrl || ""),
            fileName:fileNameFor(source.fileName || source.name || options.fileName, caseName, description),
            mimeType:String(source.mimeType || source.type || options.mimeType || ""),
            r2Key:String(source.r2Key || options.r2Key || ""),
            caseName:caseName,
            description:description
        };
    }
    return {
        displayUrl:String(source || options.displayUrl || ""),
        originalUrl:String(options.originalUrl || source || ""),
        fileName:fileNameFor(options.fileName, options.caseName, options.description || "صورة"),
        mimeType:String(options.mimeType || ""),
        r2Key:String(options.r2Key || ""),
        caseName:String(options.caseName || ""),
        description:String(options.description || "صورة")
    };
}

function openLightbox(source, options){
    const lb = document.getElementById('imgLightbox');
    const image = document.getElementById('imgLightboxImg');
    if(!lb || !image){ return; }
    const state = lightboxOptionsFromSource(source, options);
    sona3LightboxState.displayUrl = state.displayUrl;
    sona3LightboxState.originalUrl = state.originalUrl;
    sona3LightboxState.fileName = state.fileName;
    sona3LightboxState.mimeType = state.mimeType;
    sona3LightboxState.r2Key = state.r2Key;
    sona3LightboxState.caseName = state.caseName;
    sona3LightboxState.description = state.description;
    image.src = state.displayUrl;
    image.alt = state.description || state.fileName || "صورة";
    const downloadButton = document.getElementById('imgLightboxDownload');
    if(downloadButton){ downloadButton.disabled = !(state.originalUrl || state.displayUrl || state.r2Key); }
    lb.classList.add('open');
    pushSona3ImageHistory("image-lightbox");
}

function closeLightbox(fromHistory){
    if(releaseSona3ImageHistory("image-lightbox", fromHistory === true)){ return; }
    const lb = document.getElementById('imgLightbox');
    if(lb){ lb.classList.remove('open'); }
    const image = document.getElementById('imgLightboxImg');
    if(image){ image.removeAttribute('src'); }
}

function sanitizeDownloadedImageName(value){
    return window.SONA3_FILE_NAMES.sanitizePart(value,"صورة",{separator:" ",maxLength:140});
}

function extensionFromDownloadUrl(url){
    try{
        const path = new URL(url, window.location.href).pathname;
        const match = path.match(/\.([a-zA-Z0-9]{2,5})$/);
        return match ? match[1].toLowerCase() : "";
    }catch(_){ return ""; }
}

function ensureDownloadedImageExtension(name, mime, url){
    if(/\.[a-zA-Z0-9]{2,5}$/.test(name)) return name;
    const ext = extensionFromDownloadUrl(url) || imageExtensionFromMime(mime);
    return name + "." + ext;
}

async function downloadLightboxOriginal(share = false){
    let url = sona3LightboxState.originalUrl || sona3LightboxState.displayUrl;
    if(sona3LightboxState.r2Key && window.SONA3_SECURE_IMAGES && typeof window.SONA3_SECURE_IMAGES.refreshUrlFor === "function"){
        try{
            const refreshed = await window.SONA3_SECURE_IMAGES.refreshUrlFor(sona3LightboxState.r2Key);
            if(refreshed){ url = refreshed; }
        }catch(_){ /* Keep the current original/signed URL as a safe fallback. */ }
    }
    if(!url){
        if(typeof showToast === "function"){ showToast("لا يوجد ملف أصلي متاح للتنزيل", "warning", 4000); }
        return;
    }
    const button = document.getElementById('imgLightboxDownload');
    if(button){ button.disabled = true; }
    try{
        if(typeof showLoader === "function"){ showLoader("جاري تنزيل الصورة الأصلية..."); }
        const response = await fetch(url, {method:"GET", credentials:"omit", cache:"no-store"});
        if(!response.ok){ throw new Error("تعذر تنزيل الملف الأصلي"); }
        const blob = await response.blob();
        if(!blob || !blob.size){ throw new Error("الملف الأصلي فارغ"); }
        const baseName = sanitizeDownloadedImageName(sona3LightboxState.fileName || [sona3LightboxState.caseName,sona3LightboxState.description].filter(Boolean).join(" - "));
        const fileName = ensureDownloadedImageExtension(baseName, blob.type || sona3LightboxState.mimeType, url);
        if (share === true && window.Sona3Platform?.shareBlob) await window.Sona3Platform.shareBlob(blob, fileName);
        else if (window.Sona3Platform?.exportBlob) await window.Sona3Platform.exportBlob(blob, fileName);
        else {
            window.SONA3_EXPORT_MANAGER.downloadBlob(blob, fileName);
            if(typeof showToast === "function"){ showToast("تم تنزيل الصورة الأصلية", "success", 3000); }
        }
    }catch(error){
        if(typeof showToast === "function"){ showToast(error && error.message || "تعذر تنزيل الصورة الأصلية", "error", 5000); }
    }finally{
        if(button){ button.disabled = false; }
        if(typeof hideLoader === "function"){ hideLoader(); }
    }
}
window.downloadLightboxOriginal = downloadLightboxOriginal;
if (window.Sona3Platform?.shareBlob) {
    const saveImage = document.getElementById("imgLightboxDownload");
    if (saveImage) {
        const shareImage = document.createElement("button");
        shareImage.type = "button";
        shareImage.className = saveImage.className;
        shareImage.textContent = "مشاركة";
        shareImage.addEventListener("click", () => downloadLightboxOriginal(true));
        saveImage.after(shareImage);
    }
}
window.SONA3_IMAGE_VIEWER = Object.freeze({
    normalizeContext: lightboxOptionsFromSource,
    open: openLightbox,
    close: closeLightbox,
    downloadOriginal: downloadLightboxOriginal
});
window.openLightbox = openLightbox;
window.closeLightbox = closeLightbox;

/* ===== Drive image URL helpers (shared with cases rendering) ===== */
function cleanImageUrl(url){
    if(!url) return "";
    return String(url).trim().replace(/^"|"$/g,'');
}

function getDriveFileId(url){
    url = cleanImageUrl(url);

    let match = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    if(match && match[1]){
        return match[1];
    }

    match = url.match(/\/d\/([a-zA-Z0-9_-]+)\//);
    if(match && match[1]){
        return match[1];
    }

    return "";
}

function ensureDirectDriveLink(url){
    url = cleanImageUrl(url);
    if(!url) return "";

    const fileId = getDriveFileId(url);

    if(fileId){
        return "";
    }

    return url;
}

function getDriveImageCandidates(url){
    url = cleanImageUrl(url);
    if(!url){ return []; }

    const fileId = getDriveFileId(url);

    if(!fileId){
        return [url];
    }

    return [];
}

function handleDriveImageError(img){
    if(!img){ return; }

    const r2Key = img.getAttribute("data-r2-key") || "";
    if(r2Key && !img.dataset.sona3SignedRetry && window.SONA3_SECURE_IMAGES && typeof window.SONA3_SECURE_IMAGES.refreshUrlFor === "function"){
        img.dataset.sona3SignedRetry = "1";
        window.SONA3_SECURE_IMAGES.refreshUrlFor(r2Key).then(function(nextUrl){
            if(nextUrl){ img.src = nextUrl; return; }
            img.classList.add("img-load-failed");
            img.title = "تعذر تجديد رابط الصورة الموقّع";
        }).catch(function(){ img.classList.add("img-load-failed"); img.title = "تعذر تجديد رابط الصورة الموقّع"; });
        return;
    }

    const original = img.getAttribute("data-original-src") || img.src || "";
    const candidates = getDriveImageCandidates(original);
    let index = Number(img.getAttribute("data-fallback-index") || "0");

    index += 1;

    if(index < candidates.length){
        img.setAttribute("data-fallback-index", String(index));
        img.src = candidates[index];
        return;
    }

    img.onerror = null;
    img.classList.add("img-load-failed");
    img.title = "تعذر عرض الصورة — يرجى مراجعة صلاحية الصورة أو إعادة رفعها";
}

function caseImageThumbHtml(url, options){
    const directUrl = ensureDirectDriveLink(url);
    if(!directUrl){ return ""; }
    options = options || {};
    const r2Key = window.__SONA3_SIGNED_IMAGE_KEYS__ && window.__SONA3_SIGNED_IMAGE_KEYS__.get(directUrl) || "";
    const originalUrl = cleanImageUrl(options.originalUrl || url || directUrl);
    const fileName = String(options.fileName || "صورة الحالة");
    const mimeType = String(options.mimeType || "");
    const description = String(options.description || "صورة الحالة");

    return `<img class="case-img-thumb" src="${escapeText(directUrl)}" data-original-src="${escapeText(originalUrl)}" data-download-url="${escapeText(originalUrl || directUrl)}" data-download-name="${escapeText(fileName)}" data-download-mime="${escapeText(mimeType)}"${r2Key ? ` data-r2-key="${escapeText(r2Key)}"` : ""} data-fallback-index="0" loading="lazy" decoding="async" onerror="handleDriveImageError(this)" onclick="openLightbox(this)" title="عرض الصورة بالحجم الكامل" alt="${escapeText(description)}">`;
}
