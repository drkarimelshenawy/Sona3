/* Sona3 V6.0.2 — professional Arabic PDF tables. Creates a real PDF Blob for direct download or browser PDF preview. */
(function(){
  "use strict";
  if(window.SONA3_PROFESSIONAL_PDF) return;

  function safeText(value){
    if(value == null) return "";
    if(typeof value === "object"){ try{return JSON.stringify(value);}catch(_){return String(value);} }
    return String(value).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,"").trim();
  }
  function fileName(options){
    options=options||{};
    var parts=options.fileNameParts&&options.fileNameParts.length?options.fileNameParts:[options.fileName||options.title||"تقرير الحالات"];
    return window.SONA3_FILE_NAMES.build(parts,"pdf");
  }
  function withoutPdfExtension(name){return String(name||"").replace(/\.pdf$/i,"");}
  function stripDateSuffix(name){return String(name||"").replace(/(?:_|\s|-)+\d{4}-\d{2}-\d{2}$/u,"");}
  function toBytes(dataUrl){
    var binary=atob(String(dataUrl).split(",")[1] || ""), out=new Uint8Array(binary.length);
    for(var i=0;i<binary.length;i++) out[i]=binary.charCodeAt(i)&255;
    return out;
  }
  function concat(parts){
    var total=parts.reduce(function(n,p){return n+p.length;},0), out=new Uint8Array(total), pos=0;
    parts.forEach(function(p){out.set(p,pos);pos+=p.length;}); return out;
  }
  function textBytes(value){return new TextEncoder().encode(String(value));}
  function jpegSize(bytes){
    var i=2;
    while(i<bytes.length){
      if(bytes[i]!==255){i++;continue;} while(bytes[i]===255)i++;
      var marker=bytes[i++]; if(marker===217||marker===218) break;
      var len=(bytes[i]<<8)+bytes[i+1];
      if([192,193,194,195,197,198,199,201,202,203,205,206,207].indexOf(marker)>=0){return {h:(bytes[i+3]<<8)+bytes[i+4],w:(bytes[i+5]<<8)+bytes[i+6]};}
      i+=len;
    }
    throw new Error("تعذر قراءة صفحة PDF");
  }
  function pdfFromJpegs(images, orientation){
    var pageW=orientation==="landscape"?841.89:595.28, pageH=orientation==="landscape"?595.28:841.89;
    var objects=[null], add=function(parts){objects.push(Array.isArray(parts)?parts:[parts]);return objects.length-1;}, set=function(n,p){objects[n]=Array.isArray(p)?p:[p];};
    var pagesNum=add(""), catalogNum=add(""), pageNums=[];
    images.forEach(function(bytes,index){
      var dim=jpegSize(bytes), imageNum=add(["<< /Type /XObject /Subtype /Image /Width "+dim.w+" /Height "+dim.h+" /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length "+bytes.length+" >>\nstream\n",bytes,"\nendstream"]);
      var content="q "+pageW.toFixed(2)+" 0 0 "+pageH.toFixed(2)+" 0 0 cm /P"+index+" Do Q\n", cb=textBytes(content);
      var contentNum=add(["<< /Length "+cb.length+" >>\nstream\n",cb,"\nendstream"]);
      pageNums.push(add("<< /Type /Page /Parent "+pagesNum+" 0 R /MediaBox [0 0 "+pageW.toFixed(2)+" "+pageH.toFixed(2)+"] /Resources << /XObject << /P"+index+" "+imageNum+" 0 R >> >> /Contents "+contentNum+" 0 R >>"));
    });
    set(pagesNum,"<< /Type /Pages /Kids ["+pageNums.map(function(n){return n+" 0 R";}).join(" ")+"] /Count "+pageNums.length+" >>");
    set(catalogNum,"<< /Type /Catalog /Pages "+pagesNum+" 0 R >>");
    var parts=[],offsets=[0],length=0,push=function(v){var b=v instanceof Uint8Array?v:textBytes(v);parts.push(b);length+=b.length;};
    push("%PDF-1.4\n%Sona3 V602\n");
    for(var i=1;i<objects.length;i++){offsets[i]=length;push(i+" 0 obj\n");objects[i].forEach(push);push("\nendobj\n");}
    var xref=length;push("xref\n0 "+objects.length+"\n0000000000 65535 f \n");
    for(var j=1;j<objects.length;j++)push(String(offsets[j]).padStart(10,"0")+" 00000 n \n");
    push("trailer\n<< /Size "+objects.length+" /Root "+catalogNum+" 0 R >>\nstartxref\n"+xref+"\n%%EOF");
    return new Blob([concat(parts)],{type:"application/pdf"});
  }
  function fit(text, max){text=safeText(text);return text.length>max?text.slice(0,Math.max(1,max-1))+"…":text;}
  function wrap(ctx,text,maxWidth,maxLines){
    text=safeText(text); if(!text)return [""];
    var words=text.split(/\s+/), lines=[],line="";
    for(var i=0;i<words.length;i++){
      var test=line?line+" "+words[i]:words[i];
      if(ctx.measureText(test).width<=maxWidth){line=test;continue;}
      if(line)lines.push(line); line=words[i];
      while(ctx.measureText(line).width>maxWidth && line.length>1){
        var cut=line.length-1; while(cut>1&&ctx.measureText(line.slice(0,cut)+"…").width>maxWidth)cut--;
        lines.push(line.slice(0,cut)+"…"); line=line.slice(cut);
        if(lines.length>=maxLines)return lines;
      }
      if(lines.length>=maxLines)return lines;
    }
    if(line&&lines.length<maxLines)lines.push(line);
    if(lines.length>maxLines)lines=lines.slice(0,maxLines);
    return lines;
  }
  function rounded(ctx,x,y,w,h,r){
    ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();
  }
  function normalizedTable(headers, rows){
    headers=(headers||[]).map(safeText); rows=(rows||[]).map(function(row){
      row=Array.isArray(row)?row:headers.map(function(h){return row&&row[h];});
      return headers.map(function(_,i){return safeText(row[i]);});
    });
    return {headers:headers,rows:rows};
  }
  async function renderPages(options){
    options=options||{}; var table=normalizedTable(options.headers,options.rows);
    if(!table.headers.length)throw new Error("لا توجد أعمدة داخل التقرير");
    var landscape=options.orientation||((table.headers.length>6)?"landscape":"portrait");
    var W=landscape==="landscape"?1684:1190,H=landscape==="landscape"?1190:1684,scale=W/(landscape==="landscape"?1123:794);
    var margin=Math.round(38*scale), top=Math.round(118*scale), footer=Math.round(38*scale), headerH=Math.round(42*scale);
    var baseFont=Math.max(10,Math.min(20,Number(options.fontSize)||14))*scale;
    var rowH=Math.max(Math.round(45*scale),Math.round(baseFont*2.65));
    var rowsPer=Math.max(8,Math.floor((H-top-footer-headerH)/rowH));
    var pages=Math.max(1,Math.ceil(table.rows.length/rowsPer)), images=[];
    var sample=table.rows.slice(0,Math.min(80,table.rows.length)), weights=table.headers.map(function(h,i){
      var longest=Math.min(48,Math.max(safeText(h).length,...sample.map(function(r){return safeText(r[i]).length;})));
      return Math.max(5,Math.sqrt(longest+4));
    });
    if(table.headers[0]==="م"||table.headers[0]==="#")weights[0]=2.4;
    var sum=weights.reduce(function(a,b){return a+b;},0), usable=W-margin*2, widths=weights.map(function(w){return usable*w/sum;});
    if(document.fonts&&document.fonts.ready)await document.fonts.ready.catch(function(){});
    for(var p=0;p<pages;p++){
      var canvas=document.createElement("canvas");canvas.width=W;canvas.height=H;var ctx=canvas.getContext("2d",{alpha:false});
      ctx.fillStyle="#fff";ctx.fillRect(0,0,W,H);ctx.direction="rtl";ctx.textBaseline="middle";
      ctx.fillStyle="#0b5d52";rounded(ctx,margin,Math.round(26*scale),usable,Math.round(68*scale),Math.round(12*scale));ctx.fill();
      ctx.fillStyle="#fff";ctx.textAlign="right";ctx.font="700 "+Math.round(22*scale)+"px Cairo,Arial,sans-serif";
      ctx.fillText(fit(options.title||"تقرير الحالات",90),W-margin-Math.round(18*scale),Math.round(56*scale));
      ctx.textAlign="left";ctx.font="500 "+Math.round(11*scale)+"px Cairo,Arial,sans-serif";
      ctx.fillText("عدد السجلات: "+table.rows.length+"  |  "+new Date().toLocaleString("ar-EG"),margin+Math.round(18*scale),Math.round(56*scale));
      var x=W-margin,y=top;
      ctx.font="700 "+Math.round(baseFont)+"px Cairo,Arial,sans-serif";
      table.headers.forEach(function(h,i){var w=widths[i];x-=w;ctx.fillStyle="#e7f3f1";ctx.fillRect(x,y,w,headerH);ctx.strokeStyle="#8baaa5";ctx.lineWidth=1;ctx.strokeRect(x,y,w,headerH);ctx.fillStyle="#123b36";ctx.textAlign="center";ctx.fillText(fit(h,28),x+w/2,y+headerH/2);});
      var slice=table.rows.slice(p*rowsPer,(p+1)*rowsPer);y+=headerH;
      slice.forEach(function(row,ri){
        x=W-margin;var fill=ri%2===0?"#ffffff":"#f7faf9";
        ctx.font="500 "+Math.round(baseFont*.92)+"px Cairo,Arial,sans-serif";
        row.forEach(function(value,i){var w=widths[i];x-=w;ctx.fillStyle=fill;ctx.fillRect(x,y,w,rowH);ctx.strokeStyle="#c8d8d5";ctx.strokeRect(x,y,w,rowH);ctx.fillStyle="#172927";ctx.textAlign="center";var lines=wrap(ctx,value,w-Math.round(10*scale),2);var lineH=Math.round(baseFont*1.12),start=y+rowH/2-(lines.length-1)*lineH/2;lines.forEach(function(line,li){ctx.fillText(line,x+w/2,start+li*lineH);});});
        y+=rowH;
      });
      ctx.strokeStyle="#0b5d52";ctx.lineWidth=Math.max(1,scale);ctx.beginPath();ctx.moveTo(margin,H-footer);ctx.lineTo(W-margin,H-footer);ctx.stroke();
      ctx.fillStyle="#4d6460";ctx.font="500 "+Math.round(10*scale)+"px Cairo,Arial,sans-serif";ctx.textAlign="right";ctx.fillText((window.SONA3_CONFIG&&window.SONA3_CONFIG.appName)||"منظومة صناع الحياة",W-margin,H-footer+Math.round(17*scale));ctx.textAlign="left";ctx.fillText("صفحة "+(p+1)+" من "+pages,margin,H-footer+Math.round(17*scale));
      images.push(toBytes(canvas.toDataURL("image/jpeg",0.9)));
      await new Promise(function(resolve){setTimeout(resolve,0);});
    }
    return {images:images,orientation:landscape};
  }
  function download(blob,name){
    return window.SONA3_EXPORT_MANAGER.downloadBlob(blob,name);
  }
  async function create(options){var rendered=await renderPages(options);return pdfFromJpegs(rendered.images,rendered.orientation);}
  function openPreviewShell(title){
    var opened=null;
    try{opened=window.open("","_blank");}catch(_){opened=null;}
    if(!opened)return null;
    opened.document.open();
    opened.document.write('<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+safeText(title||"معاينة PDF")+'</title><style>html,body{margin:0;background:#e5e7eb;font-family:Arial,Tahoma,sans-serif}.pdf-preview-toolbar{position:sticky;top:0;z-index:10;display:flex;gap:8px;justify-content:center;align-items:center;padding:10px;background:#fff;border-bottom:1px solid #cbd5e1}.pdf-preview-toolbar button,.pdf-preview-toolbar a{border:0;border-radius:8px;padding:9px 15px;background:#0b5d52;color:#fff;text-decoration:none;font-weight:800;cursor:pointer}.pdf-preview-toolbar .secondary{background:#334155}.pdf-preview-status{text-align:center;padding:36px;font-weight:800;color:#334155}.pdf-preview-pages{padding:16px}.pdf-preview-page{display:block;max-width:100%;height:auto;margin:0 auto 16px;background:#fff;box-shadow:0 3px 16px rgba(15,23,42,.18)}@media print{.pdf-preview-toolbar{display:none!important}.pdf-preview-pages{padding:0}.pdf-preview-page{width:100%;max-width:none;margin:0;box-shadow:none;break-after:page;page-break-after:always}.pdf-preview-page:last-child{break-after:auto;page-break-after:auto}html,body{background:#fff}}</style></head><body><div class="pdf-preview-toolbar"><button type="button" onclick="window.print()">طباعة / حفظ PDF</button><span id="pdfPreviewDownload"></span><button type="button" class="secondary" onclick="window.close()">إغلاق</button></div><div id="pdfPreviewStatus" class="pdf-preview-status">جاري تجهيز المعاينة...</div><div id="pdfPreviewPages" class="pdf-preview-pages"></div></body></html>');
    opened.document.close();
    return opened;
  }
  function bytesBlobUrl(bytes,type){return URL.createObjectURL(new Blob([bytes],{type:type||"image/jpeg"}));}
  async function createAndDeliver(options){
    options=options||{}; if(!options.rows||!options.rows.length)throw new Error("لا توجد بيانات لإصدار التقرير");
    var name=fileName(options);
    var previewWindow=options.preview&&!window.Sona3Platform?.viewPdf?openPreviewShell(withoutPdfExtension(name)):null;
    if(options.preview&&!previewWindow&&!window.Sona3Platform?.viewPdf)throw new Error("المتصفح منع فتح نافذة المعاينة. اسمح بالنوافذ المنبثقة ثم أعد المحاولة.");
    try{
      var rendered=await renderPages(options);
      var blob=pdfFromJpegs(rendered.images,rendered.orientation);
      if(options.preview && window.Sona3Platform?.viewPdf) {
        await window.Sona3Platform.viewPdf(blob,name);
        return;
      }
      if(options.preview){
        var doc=previewWindow.document,status=doc.getElementById("pdfPreviewStatus"),pages=doc.getElementById("pdfPreviewPages"),downloadHost=doc.getElementById("pdfPreviewDownload");
        var pdfUrl=URL.createObjectURL(blob),imageUrls=[];
        if(status)status.remove();
        rendered.images.forEach(function(bytes,index){
          var imageUrl=bytesBlobUrl(bytes,"image/jpeg"); imageUrls.push(imageUrl);
          var img=doc.createElement("img"); img.className="pdf-preview-page"; img.alt="صفحة "+(index+1); img.src=imageUrl; pages.appendChild(img);
        });
        if(downloadHost){var a=doc.createElement("a");a.href=pdfUrl;a.download=name;a.textContent="تنزيل PDF";downloadHost.appendChild(a);}
        previewWindow.addEventListener("beforeunload",function(){imageUrls.forEach(function(url){URL.revokeObjectURL(url);});URL.revokeObjectURL(pdfUrl);},{once:true});
      }else download(blob,name);
      return {blob:blob,fileName:name};
    }catch(error){
      if(previewWindow&&!previewWindow.closed){var statusEl=previewWindow.document.getElementById("pdfPreviewStatus");if(statusEl)statusEl.textContent=error&&error.message||"تعذر تجهيز المعاينة";}
      throw error;
    }
  }
  async function withUi(task,label){
    try{if(typeof window.showLoader==="function")window.showLoader(label||"جاري تجهيز ملف PDF الاحترافي...");await task();if(typeof window.hideLoader==="function")window.hideLoader();if(typeof window.showToast==="function")window.showToast("تم تجهيز ملف PDF بنجاح","success",4200);}
    catch(error){if(typeof window.hideLoader==="function")window.hideLoader();var msg=window.SONA3_ERROR_MANAGER?window.SONA3_ERROR_MANAGER.report(error,"pdf"):(error&&error.message||"تعذر تجهيز PDF");if(!window.SONA3_ERROR_MANAGER&&typeof window.showToast==="function")window.showToast(msg,"error",5500);}
  }
  function permission(){return typeof window.userHasPermission!=="function"||window.userHasPermission("canExportPDF");}

  function manageRows(){
    try{ if(typeof lastManageResults !== "undefined" && Array.isArray(lastManageResults)) return lastManageResults; }catch(_){}
    return Array.isArray(window.lastManageResults) ? window.lastManageResults : [];
  }
  function selectedDataRows(){
    try{ if(typeof getRowsBySelectedIds === "function" && typeof dataExportSelectedIds !== "undefined") return getRowsBySelectedIds(dataExportSelectedIds); }catch(_){}
    try{ if(typeof window.getRowsBySelectedIds === "function") return window.getRowsBySelectedIds(window.dataExportSelectedIds); }catch(_){}
    return [];
  }
  function currentExportTable(){
    try{ if(typeof buildExportTable === "function") return buildExportTable(); }catch(_){}
    try{ if(typeof window.buildExportTable === "function") return window.buildExportTable(); }catch(_){}
    return null;
  }
  function installOverrides(){
    window.previewManagePDF=function(){return withUi(async function(){
      if(!permission()){if(typeof window.showPermissionDenied==="function")window.showPermissionDenied();return;}
      var rows=manageRows();if(!rows.length)throw new Error("لا توجد نتائج معروضة للطباعة");
      if(typeof window.warnPartialCaseDataset==="function"&&!window.warnPartialCaseDataset(rows,"manageResults"))return;
      var headers=(typeof window.getExportHeaders==="function"?window.getExportHeaders():[]),body=rows.map(function(r,i){return [i+1].concat(r.slice(1,headers.length));});
      await createAndDeliver({title:"كشف إدارة الحالات",fileNameParts:["إدارة الحالات","كشف إدارة الحالات"],headers:["م"].concat(headers.slice(1)),rows:body,fontSize:14,preview:true});
    });};
    window.exportSelectedCasesPDF=function(){return withUi(async function(){
      if(!permission()){if(typeof window.showPermissionDenied==="function")window.showPermissionDenied();return;}
      var selected=selectedDataRows();
      if(typeof window.confirmLegacyLocalExport==="function"&&!window.confirmLegacyLocalExport("PDF للحالات المختارة من النتائج المحملة حاليًا",selected,null))return;
      var table=currentExportTable();if(!table)return;
      var fs=parseInt(document.getElementById("exportPdfFontSize")&&document.getElementById("exportPdfFontSize").value||"14",10)||14;
      var exportBase=typeof window.getExportFileBaseName==="function"?window.getExportFileBaseName():"تقرير_الحالات";
      var exportLabel=stripDateSuffix(exportBase).replace(/_/g," ")||"تقرير الحالات";
      var singleSubject=selected.length===1?(selected[0][1]||selected[0][10]||""):"";
      await createAndDeliver({title:exportLabel,fileNameParts:["استخراج البيانات",exportLabel,singleSubject],headers:["م"].concat(table.headers||[]),rows:(table.body||[]).map(function(r,i){return [i+1].concat(r);}),fontSize:fs});
    });};
    try{previewManagePDF=window.previewManagePDF;}catch(_){} try{exportSelectedCasesPDF=window.exportSelectedCasesPDF;}catch(_){}
  }
  window.SONA3_PROFESSIONAL_PDF=Object.freeze({create:create,createAndDeliver:createAndDeliver,installOverrides:installOverrides});
  installOverrides();
})();
