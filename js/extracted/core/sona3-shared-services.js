/* Sona3 v6.1.9 — shared cross-feature services.
   Central owners: generated file names, layer history, tabular export, profile display names. */
(function(){
  "use strict";
  if(window.__SONA3_SHARED_SERVICES_V619__) return;
  window.__SONA3_SHARED_SERVICES_V619__ = true;

  function asText(value){ return value == null ? "" : String(value); }
  function uniqueText(values){
    return Array.from(new Set((values || []).filter(Boolean).map(function(value){ return String(value); })));
  }

  /* ---------------- Generated file names ---------------- */
  function dateStamp(value){
    var date = value instanceof Date ? value : new Date();
    var year = date.getFullYear();
    var month = String(date.getMonth() + 1).padStart(2, "0");
    var day = String(date.getDate()).padStart(2, "0");
    return year + "-" + month + "-" + day;
  }
  function sanitizePart(value, fallback, options){
    options = options || {};
    var separator = options.separator === " " ? " " : "_";
    var maxLength = Math.max(16, Number(options.maxLength) || 80);
    var text = asText(value)
      .replace(/\.[A-Za-z0-9]{1,8}$/u, "")
      .replace(/[\u0000-\u001F\u007F]/g, " ")
      .replace(/[\\/:*?"<>|]+/g, " ")
      .replace(/[\s_]+/g, separator)
      .replace(/^[._\-\s]+|[._\-\s]+$/g, "")
      .replace(separator === "_" ? /_+/g : / {2,}/g, separator);
    if(!text){
      if(fallback === "") return "";
      text = asText(fallback == null ? "مستند" : fallback)
        .replace(/[\\/:*?"<>|]+/g, " ")
        .replace(/[\s_]+/g, separator)
        .replace(/^[._\-\s]+|[._\-\s]+$/g, "") || "مستند";
    }
    return text.slice(0, maxLength).replace(/[._\-\s]+$/g, "") || "مستند";
  }
  function buildFileName(parts, extension, options){
    options = options || {};
    var stamp = options.dateStamp || dateStamp(options.date);
    var clean = (Array.isArray(parts) ? parts : [parts])
      .map(function(part){ return sanitizePart(part, "", {maxLength:options.partMaxLength || 80}); })
      .filter(Boolean)
      .map(function(part){
        return part.replace(new RegExp("(?:_|-)?" + stamp.replace(/-/g, "\\-") + "$"), "");
      })
      .filter(Boolean);
    if(!clean.length) clean.push("مستند");
    if(options.includeDate !== false) clean.push(stamp);
    var base = clean.join("_").replace(/_+/g, "_").slice(0, Number(options.maxLength) || 180).replace(/_+$/g, "");
    var ext = asText(extension).replace(/^\.+/, "").replace(/[^A-Za-z0-9]/g, "");
    return ext ? base + "." + ext : base;
  }
  window.SONA3_FILE_NAMES = Object.freeze({
    dateStamp: dateStamp,
    sanitizePart: sanitizePart,
    build: buildFileName
  });

  /* ---------------- Shared Blob / CSV / Excel export ---------------- */
  function csvCell(value){
    var text = asText(value);
    return /[",\n\r]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
  }
  function xmlCell(value){
    return asText(value).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");
  }
  function ensureExtension(fileName, extension){
    var ext = asText(extension).replace(/^\.+/, "").replace(/[^A-Za-z0-9]/g, "");
    var name = asText(fileName).trim() || ("مستند" + (ext ? "." + ext : ""));
    if(ext && !new RegExp("\\." + ext + "$", "i").test(name)) name += "." + ext;
    return name;
  }
  function downloadBlob(blob, fileName){
    if(!(blob instanceof Blob)) blob = new Blob([blob == null ? "" : blob]);
    const adapter = window.Sona3Platform;
    if (adapter?.exportBlob) {
      const name = asText(fileName).trim() || "مستند";
      adapter.exportBlob(blob, name).catch(error => window.alert(error.message));
      return name;
    }
    var link = document.createElement("a");
    var url = URL.createObjectURL(blob);
    link.href = url;
    link.download = asText(fileName).trim() || "مستند";
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function(){ URL.revokeObjectURL(url); }, 1500);
    return link.download;
  }
  function spreadsheetXml(options){
    options = options || {};
    var headers = Array.isArray(options.headers) ? options.headers : [];
    var rows = Array.isArray(options.rows) ? options.rows : [];
    var widths = Array.isArray(options.widths) ? options.widths : [];
    var sheetName = sanitizePart(options.sheetName || "البيانات", "البيانات", {separator:" ", maxLength:28});
    var columnCount = Math.max(1, headers.length);
    var columns = headers.map(function(_, index){
      var width = Number(widths[index]);
      return '<Column ss:AutoFitWidth="' + (width > 0 ? "0" : "1") + '"' + (width > 0 ? ' ss:Width="' + width + '"' : "") + '/>';
    }).join("");
    var header = '<Row ss:StyleID="Header">' + headers.map(function(label){
      return '<Cell><Data ss:Type="String">' + xmlCell(label) + '</Data></Cell>';
    }).join("") + '</Row>';
    var body = rows.map(function(row){
      row = Array.isArray(row) ? row : [];
      return '<Row>' + headers.map(function(_, index){
        return '<Cell ss:StyleID="Text"><Data ss:Type="String">' + xmlCell(row[index]) + '</Data></Cell>';
      }).join("") + '</Row>';
    }).join("");
    var filter = options.autoFilter === false ? "" : '<AutoFilter x:Range="R1C1:R' + Math.max(1, rows.length + 1) + 'C' + columnCount + '" xmlns="urn:schemas-microsoft-com:office:excel"/>';
    var freeze = options.freezeHeader === false ? "" : '<FreezePanes/><FrozenNoSplit/><SplitHorizontal>1</SplitHorizontal><TopRowBottomPane>1</TopRowBottomPane><ActivePane>2</ActivePane>';
    var rtl = options.rtl === false ? "" : '<DisplayRightToLeft/>';
    return '<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?>' +
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
      '<Styles><Style ss:ID="Default" ss:Name="Normal"><Alignment ss:Vertical="Center" ss:Horizontal="Right"/><Font ss:FontName="Arial" ss:Size="11"/></Style><Style ss:ID="Header"><Alignment ss:Horizontal="Center" ss:Vertical="Center"/><Font ss:FontName="Arial" ss:Size="11" ss:Bold="1"/><Interior ss:Color="#D9EDE9" ss:Pattern="Solid"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1"/><Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1"/><Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1"/></Borders><NumberFormat ss:Format="@"/></Style><Style ss:ID="Text"><Alignment ss:Horizontal="Right" ss:Vertical="Center" ss:WrapText="1"/><NumberFormat ss:Format="@"/></Style></Styles>' +
      '<Worksheet ss:Name="' + xmlCell(sheetName) + '"><Table>' + columns + header + body + '</Table>' + filter + '<WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel">' + rtl + freeze + '<ProtectObjects>False</ProtectObjects><ProtectScenarios>False</ProtectScenarios></WorksheetOptions></Worksheet></Workbook>';
  }
  function exportCSV(options){
    options = options || {};
    var headers = Array.isArray(options.headers) ? options.headers : [];
    var rows = Array.isArray(options.rows) ? options.rows : [];
    var lines = [];
    if(headers.length) lines.push(headers.map(csvCell).join(","));
    rows.forEach(function(row){ lines.push((Array.isArray(row) ? row : []).map(csvCell).join(",")); });
    var content = (options.bom === false ? "" : "\uFEFF") + lines.join(options.newLine || "\r\n");
    var name = ensureExtension(options.fileName || buildFileName([options.title || "كشف البيانات"], "csv"), "csv");
    downloadBlob(new Blob([content], {type:"text/csv;charset=utf-8;"}), name);
    return name;
  }
  function exportExcel(options){
    options = options || {};
    var content = spreadsheetXml(options);
    var name = ensureExtension(options.fileName || buildFileName([options.title || "كشف البيانات"], "xls"), "xls");
    downloadBlob(new Blob([content], {type:"application/vnd.ms-excel;charset=utf-8;"}), name);
    return name;
  }
  window.SONA3_EXPORT_MANAGER = Object.freeze({
    csvCell: csvCell,
    xmlCell: xmlCell,
    ensureExtension: ensureExtension,
    downloadBlob: downloadBlob,
    exportCSV: exportCSV,
    exportExcel: exportExcel,
    spreadsheetXml: spreadsheetXml
  });

  /* ---------------- Unified history owner for modal/detail layers ---------------- */
  var layerCounter = 0;
  var activeLayer = null;
  var layerRecords = Object.create(null);
  var LAYER_STATE_KEY = "__sona3Layer";
  function layerMarker(state){ return state && state[LAYER_STATE_KEY] || null; }
  function buildLayerUrl(key, id, options){
    options = options || {};
    if(options.url) return String(options.url);
    var url = new URL(window.location.href);
    url.hash = "sona3-layer=" + encodeURIComponent(String(key || "layer")) + (id ? "&id=" + encodeURIComponent(String(id)) : "");
    return url.pathname + url.search + url.hash;
  }
  function callLayerClose(record, meta){
    if(!record || record.hidden) return;
    record.hidden = true;
    try{ if(typeof record.onClose === "function") record.onClose(meta || {}); }
    catch(error){ console.error("SONA3 layer close failed", error); }
  }
  function callLayerRestore(record, meta){
    if(!record) return;
    record.hidden = false;
    record.closing = false;
    if(typeof record.onRestore !== "function") return;
    setTimeout(function(){
      var marker = layerMarker(history.state);
      if(activeLayer !== record || !marker || marker.token !== record.token || marker.key !== record.key) return;
      try{ record.onRestore(Object.assign({id:record.id,key:record.key,fromHistory:true}, meta || {})); }
      catch(error){ console.error("SONA3 layer restore failed", error); }
    }, 0);
  }
  function runAfterClose(record){
    if(!record) return;
    var callbacks = record.afterClose || [];
    record.afterClose = [];
    callbacks.forEach(function(callback){
      try{ if(typeof callback === "function") setTimeout(callback, 0); }
      catch(error){ console.error("SONA3 layer afterClose failed", error); }
    });
  }
  function finishLayer(record, meta){
    if(!record) return;
    callLayerClose(record, meta);
    if(activeLayer === record) activeLayer = null;
    runAfterClose(record);
  }
  function openLayer(options){
    options = options || {};
    var key = String(options.key || "").trim();
    if(!key) throw new Error("SONA3_LAYER_HISTORY.open requires a layer key");
    var id = String(options.id == null ? "" : options.id);
    var existing = activeLayer;
    if(existing && existing.key !== key){
      finishLayer(existing, {reason:"replaced", fromHistory:false});
    }
    if(existing && existing.key === key){
      existing.id = id;
      existing.onClose = typeof options.onClose === "function" ? options.onClose : existing.onClose;
      existing.onRestore = typeof options.onRestore === "function" ? options.onRestore : existing.onRestore;
      existing.closeOnEscape = options.closeOnEscape !== false;
      existing.canCloseOnEscape = typeof options.canCloseOnEscape === "function" ? options.canCloseOnEscape : existing.canCloseOnEscape;
      existing.hidden = false;
      existing.closing = false;
      existing.snapshot = Object.assign({}, existing.snapshot || {}, options.snapshot || {});
      var replacementState = Object.assign({}, history.state || {}, options.state || {});
      replacementState[LAYER_STATE_KEY] = {key:key,id:id,token:existing.token};
      if(window.history && typeof history.replaceState === "function") history.replaceState(replacementState, "", buildLayerUrl(key,id,options));
      return existing;
    }
    var record = {
      key:key,
      id:id,
      token:String(++layerCounter),
      onClose:typeof options.onClose === "function" ? options.onClose : null,
      onRestore:typeof options.onRestore === "function" ? options.onRestore : null,
      closeOnEscape:options.closeOnEscape !== false,
      canCloseOnEscape:typeof options.canCloseOnEscape === "function" ? options.canCloseOnEscape : null,
      snapshot:Object.assign({}, options.snapshot || {}),
      hidden:false,
      closing:false,
      afterClose:[]
    };
    activeLayer = record;
    layerRecords[record.token] = record;
    if(window.history && typeof history.pushState === "function"){
      var state = Object.assign({}, history.state || {}, options.state || {});
      state[LAYER_STATE_KEY] = {key:key,id:id,token:record.token};
      history.pushState(state, "", buildLayerUrl(key,id,options));
    }
    return record;
  }
  function closeLayer(key, options){
    options = options || {};
    var record = activeLayer;
    if(!record || (key && record.key !== String(key))){
      if(typeof options.afterClose === "function") setTimeout(options.afterClose, 0);
      return false;
    }
    if(typeof options.afterClose === "function") record.afterClose.push(options.afterClose);
    var marker = layerMarker(history.state);
    var ownsHistory = !!(marker && marker.key === record.key && marker.token === record.token);
    if(!options.fromHistory && ownsHistory && window.history && typeof history.back === "function"){
      record.closing = true;
      callLayerClose(record, {reason:options.reason || "close", fromHistory:false});
      history.back();
      return true;
    }
    finishLayer(record, {reason:options.reason || (options.fromHistory ? "back" : "close"), fromHistory:!!options.fromHistory});
    return true;
  }
  function replaceLayerId(key, id, options){
    options = Object.assign({}, options || {}, {key:key,id:id});
    return openLayer(options);
  }
  window.addEventListener("popstate", function(){
    var marker = layerMarker(history.state);
    var record = activeLayer;
    if(record && marker && marker.key === record.key && marker.token === record.token) return;
    if(record) finishLayer(record, {reason:"back", fromHistory:true});
    if(!marker || !marker.token) return;
    var restored = layerRecords[String(marker.token)];
    if(!restored || restored.key !== marker.key) return;
    restored.id = String(marker.id == null ? restored.id : marker.id);
    activeLayer = restored;
    callLayerRestore(restored, {reason:"forward", state:history.state || {}});
  });
  document.addEventListener("keydown", function(event){
    if(event.key !== "Escape" || !activeLayer || activeLayer.closeOnEscape === false) return;
    if(activeLayer.canCloseOnEscape && !activeLayer.canCloseOnEscape(event)) return;
    closeLayer(activeLayer.key, {reason:"escape"});
  });
  window.SONA3_LAYER_HISTORY = Object.freeze({
    open: openLayer,
    close: closeLayer,
    replace: replaceLayerId,
    closeCurrent: function(options){ return closeLayer(activeLayer && activeLayer.key, options); },
    isActive: function(key){ return !!activeLayer && (!key || activeLayer.key === String(key)); },
    active: function(){ return activeLayer ? {key:activeLayer.key,id:activeLayer.id,closing:activeLayer.closing,snapshot:Object.assign({},activeLayer.snapshot||{})} : null; },
    buildUrl: buildLayerUrl
  });

  /* ---------------- Shared profile-name resolver ---------------- */
  var profileCache = Object.create(null);
  var profilePending = Object.create(null);
  function hasProfile(id){ return Object.prototype.hasOwnProperty.call(profileCache, String(id)); }
  function currentProfileName(options){
    options = options || {};
    if(options.currentUserName) return String(options.currentUserName);
    var user = null;
    try{
      user = window.currentUser || (window.SONA3_SESSION_MANAGER && window.SONA3_SESSION_MANAGER.getUser && window.SONA3_SESSION_MANAGER.getUser());
    }catch(_){ user = null; }
    return user && (user.displayName || user.display_name || user.username) || "";
  }
  async function fetchProfiles(ids, options){
    options = options || {};
    if(typeof options.fetcher === "function") return await options.fetcher(ids);
    if(typeof options.request !== "function") return [];
    var path = "/rest/v1/profiles?select=id,username,display_name&id=in.(" + ids.map(encodeURIComponent).join(",") + ")";
    var requestOptions = {};
    if(typeof options.headers === "function") requestOptions.headers = options.headers();
    else if(options.headers) requestOptions.headers = options.headers;
    return await options.request(path, requestOptions);
  }
  async function resolveProfiles(ids, options){
    options = options || {};
    ids = uniqueText(ids);
    var currentId = String(options.currentUserId || "");
    var currentName = currentProfileName(options);
    if(currentId && currentName && ids.indexOf(currentId) !== -1) profileCache[currentId] = currentName;
    var missing = ids.filter(function(id){ return !hasProfile(id) && !profilePending[id]; });
    if(missing.length){
      var promise = fetchProfiles(missing, options).then(function(rows){
        (Array.isArray(rows) ? rows : []).forEach(function(profile){
          if(profile && profile.id) profileCache[String(profile.id)] = profile.display_name || profile.username || "";
        });
        missing.forEach(function(id){ if(!hasProfile(id)) profileCache[id] = ""; });
      }).catch(function(error){
        console.warn((options.context || "profile") + " names skipped", error && error.message || error);
      }).finally(function(){ missing.forEach(function(id){ delete profilePending[id]; }); });
      missing.forEach(function(id){ profilePending[id] = promise; });
    }
    var waits = Array.from(new Set(ids.map(function(id){ return profilePending[id]; }).filter(Boolean)));
    if(waits.length) await Promise.all(waits);
    var result = Object.create(null);
    ids.forEach(function(id){ result[id] = profileCache[id] || ""; });
    return result;
  }
  window.SONA3_PROFILE_RESOLVER = Object.freeze({
    resolve: resolveProfiles,
    label: function(id, fallback){
      if(!id) return "";
      return profileCache[String(id)] || (fallback == null ? "اسم المستخدم غير متاح" : String(fallback));
    },
    seed: function(id, name){ if(id) profileCache[String(id)] = asText(name); },
    clear: function(id){ if(id) delete profileCache[String(id)]; else profileCache = Object.create(null); },
    snapshot: function(ids){
      var out = Object.create(null);
      (ids ? uniqueText(ids) : Object.keys(profileCache)).forEach(function(id){ out[id] = profileCache[id] || ""; });
      return out;
    }
  });
})();
