// Additive bilingual presentation fields. Omitted fields preserve previous v2 clients.
export const presentationLimits=Object.freeze({titleAr:100,titleEn:100,messageAr:500,messageEn:500,notesEn:2000});
export function normalizePresentation(value={}){
 const out={};
 for(const [key,max] of Object.entries(presentationLimits)){
  const text=value?.[key]??'';
  if(typeof text!=='string'||text.length>max)throw Error('Invalid update message');
  out[key]=text.trim();
 }
 return out;
}
export function localizedPresentation(record,language){
 const en=language==='en';
 return {title:(en?record.titleEn:record.titleAr)|| (en?'New app version available':'إصدار جديد متاح'),
  message:(en?record.messageEn:record.messageAr)||'',notes:(en?record.notesEn:record.notes)||record.notes||''};
}
