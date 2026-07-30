import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const htmlPath = path.join(root, "index.html");
const eventsPath = path.join(root, "js", "extracted", "core", "declarative-events-v620.js");

const fieldLabels = {
  loginUsername: "اسم المستخدم",
  loginPassword: "كلمة المرور",
  passwordInput: "كلمة مرور الإجراء",
  editName: "اسم الحالة",
  editNationalId: "الرقم القومي",
  editPhone: "رقم الموبايل",
  editJob: "مصدر الدخل أو العمل",
  editStatus: "الحالة الاجتماعية",
  editFamily: "عدد أفراد الأسرة",
  editRegion: "المنطقة",
  editVolunteer: "المتطوع المسؤول",
  editNotes: "ملاحظات الحالة",
  editImage1: "صورة وجه البطاقة من المعرض",
  editImage1Camera: "صورة وجه البطاقة من الكاميرا",
  editImage2: "صورة ظهر البطاقة من المعرض",
  editImage2Camera: "صورة ظهر البطاقة من الكاميرا",
  globalSearch: "البحث في الحالات",
  name: "اسم الحالة",
  nationalId: "الرقم القومي",
  job: "مصدر الدخل أو العمل",
  status: "الحالة الاجتماعية",
  family: "عدد أفراد الأسرة",
  phone: "رقم الموبايل",
  region: "المنطقة",
  volunteer: "المتطوع المسؤول",
  notes: "ملاحظات الحالة",
  image1: "صورة وجه البطاقة من المعرض",
  image1Camera: "صورة وجه البطاقة من الكاميرا",
  image2: "صورة ظهر البطاقة من المعرض",
  image2Camera: "صورة ظهر البطاقة من الكاميرا",
  manageRegion: "فلتر المنطقة",
  manageStatusFilter: "فلتر الحالة الاجتماعية",
  manageVolunteerFilter: "فلتر المتطوع",
  manageDataStatusFilter: "فلتر اكتمال البيانات",
  incompleteTypeFilter: "نوع البيانات الناقصة",
  incompleteRegionFilter: "منطقة الحالات غير المكتملة",
  incompleteSearch: "البحث في الحالات غير المكتملة",
  dataExportSearch: "البحث في حالات التصدير",
  dataExportRegion: "منطقة حالات التصدير",
  exportTemplateSelect: "قالب التصدير",
  exportTemplateName: "اسم قالب التصدير",
  imageExportSearch: "البحث في صور الحالات",
  imageExportRegion: "منطقة صور الحالات",
  dtSavedSelect: "التوزيع المحفوظ",
  dtName: "اسم التوزيع",
  dtType: "نوع التوزيع",
  dtDate: "تاريخ التوزيع",
  dtNotes: "ملاحظات التوزيع",
  dtCandidateSearch: "البحث في مرشحي التوزيع",
  dtCandidateRegion: "منطقة مرشحي التوزيع",
  dtCandidateStatus: "حالة مرشحي التوزيع",
  dtReviewCampaign: "توزيع مراجعة التسليم",
  dtReviewSearch: "البحث في مراجعة التسليم",
  dtReviewRegion: "منطقة مراجعة التسليم",
  dtBulkStatus: "حالة التسليم الجماعية",
  dtExceptionSearch: "البحث في استثناءات التسليم",
  dtPrintCampaign: "توزيع كشف التسليم",
  dtPrintRegion: "منطقة كشف التسليم",
  dtPrintReportType: "نوع تقرير التسليم",
  dtDirectCampaign: "توزيع التسليم المباشر",
  dtDirectRegion: "منطقة التسليم المباشر",
  dtDirectSearch: "البحث في التسليم المباشر",
  userFormUsername: "اسم المستخدم",
  userFormPassword: "كلمة مرور المستخدم",
  userFormRole: "دور المستخدم",
  userFormActive: "حالة المستخدم",
  userAllowedRegionsSearch: "البحث في مناطق المستخدم",
  notificationTitle: "عنوان الإشعار",
  notificationType: "نوع الإشعار",
  notificationRepeatMode: "تكرار الإشعار",
  notificationPlacement: "موضع الإشعار",
  notificationLevel: "أولوية الإشعار",
  notificationEnabled: "حالة الإشعار",
  notificationBody: "نص الإشعار",
  setAddPassword: "كلمة مرور الإضافة",
  setEditPassword: "كلمة مرور التعديل",
  setDeletePassword: "كلمة مرور الحذف",
  logSearchInput: "البحث في سجل النشاط",
  logActionFilter: "فلتر نوع العملية",
  regionFormName: "اسم المنطقة",
  designAppName: "اسم المنظومة",
  designAppSubtitle: "وصف المنظومة",
  designPrimaryColor: "اللون الأساسي",
  designSecondaryColor: "اللون الثانوي",
  designAppVersion: "رقم النسخة التنفيذي",
  designCaseCardView: "طريقة عرض كروت الحالات",
  designCompactHeaderTitle: "عنوان الهيدر المصغر"
};

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

let html = fs.readFileSync(htmlPath, "utf8");

html = html.replace(/<button\b(?![^>]*\btype\s*=)([^>]*)>/gi, "<button type=\"button\"$1>");

for (const [id, label] of Object.entries(fieldLabels)) {
  const pattern = new RegExp(
    `<(input|select|textarea)\\b([^>]*\\bid="${escapeRegex(id)}"[^>]*)>`,
    "i"
  );
  html = html.replace(pattern, (whole, tag, attrs) => {
    if (/\baria-label(?:ledby)?\s*=|\btitle\s*=/i.test(attrs)) return whole;
    return `<${tag}${attrs} aria-label="${label}">`;
  });
}

const handlerIds = new Map();
const handlers = [];
html = html.replace(/\s(on[a-z]+)="([^"]*)"/gi, (_whole, attribute, code) => {
  const eventName = attribute.slice(2).toLowerCase();
  const key = `${eventName}\u0000${code}`;
  let id = handlerIds.get(key);
  if (!id) {
    id = `h${String(handlers.length + 1).padStart(3, "0")}`;
    handlerIds.set(key, id);
    handlers.push({ id, eventName, code });
  }
  return ` data-sona3-on${eventName}="${id}"`;
});

const eventNames = [...new Set(handlers.map((item) => item.eventName))].sort();
const handlerSource = handlers.map((item) =>
  `    ${item.id}: function(event){\n      ${item.code}\n    }`
).join(",\n");

const moduleText = `/* Sona3 v6.2.0 — declarative owner for former inline HTML events. */
(function sona3DeclarativeEvents(){
  "use strict";
  if(window.__SONA3_DECLARATIVE_EVENTS_V620__) return;
  window.__SONA3_DECLARATIVE_EVENTS_V620__ = true;

  var handlers = Object.freeze({
${handlerSource}
  });

  function dispatch(event){
    var attribute = "data-sona3-on" + event.type;
    var target = event.target && event.target.closest ? event.target.closest("[" + attribute + "]") : null;
    if(!target) return;
    var handler = handlers[target.getAttribute(attribute)];
    if(typeof handler !== "function") return;
    var result = handler.call(target, event);
    if(result === false){
      event.preventDefault();
      event.stopPropagation();
    }
  }

  ${JSON.stringify(eventNames)}.forEach(function(eventName){
    document.addEventListener(eventName, dispatch, true);
  });
})();
`;

if (!html.includes("declarative-events-v620.js")) {
  html = html.replace(
    /\s*<\/body>/i,
    "\n<script src=\"js/extracted/core/declarative-events-v620.js?build=v620rem2\"></script>\n</body>"
  );
}

fs.writeFileSync(htmlPath, html);
if (handlers.length) {
  fs.writeFileSync(eventsPath, moduleText);
  console.log(`Updated index.html and generated ${handlers.length} declarative handlers.`);
} else {
  console.log("Static HTML already has declarative events; no event module rewrite was needed.");
}
