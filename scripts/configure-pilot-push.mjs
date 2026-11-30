import {readFile,writeFile} from 'node:fs/promises';
const env=process.env;
const required=(name,regex)=>{
 const value=env[name]??'';
 if(!regex.test(value))throw Error('Missing or invalid public Firebase setting: '+name);
 return value;
};
const mode=process.argv[2]??'android';
if(!['web','android'].includes(mode))throw Error('Expected web or android target');
if(mode==='android'){
 required('SONA3_FIREBASE_ANDROID_APP_ID',/^1:316863421809:android:[a-f0-9]+$/);
 required('SONA3_FIREBASE_API_KEY',/^AIza[A-Za-z0-9_-]{35}$/);
}
const value={
 projectId:'appcore-2026',
 appId:required('SONA3_FIREBASE_WEB_APP_ID',/^1:316863421809:web:[a-f0-9]+$/),
 messagingSenderId:'316863421809',
 apiKey:required('SONA3_FIREBASE_WEB_API_KEY',/^AIza[A-Za-z0-9_-]{35}$/),
 vapidKey:required('SONA3_FIREBASE_WEB_VAPID_KEY',/^[A-Za-z0-9_-]{87}$/)
};
await writeFile(new URL('../config/appcore-push.mjs',import.meta.url),'// Generated public pilot Firebase configuration.\nexport default Object.freeze('+JSON.stringify(value)+');\n');
const {readPushConfig}=await import('../shared/push/config.mjs');
readPushConfig();
if(mode==='web'){
 const marker=JSON.parse(await readFile(new URL('../version.json',import.meta.url),'utf8'));
 const worker=await readFile(new URL('../shared/push/worker.js',import.meta.url),'utf8');
 if(!worker.includes('const SONA3_WEB_BUILD='+marker.versionCode+';'))throw Error('Push worker version drift');
 const {options}=readPushConfig();
 const sdk='https://www.gstatic.com/firebasejs/11.10.0/';
 for(const name of ['firebase-app-compat.js','firebase-messaging-compat.js']){
  const r=await fetch(sdk+name,{redirect:'error',signal:AbortSignal.timeout(30000)});
  if(!r.ok||!/(?:javascript|ecmascript)/i.test(r.headers.get('content-type')??''))throw Error('Unable to package Firebase SDK: '+name);
  const source=await r.text();
  if(source.length<1000||source.trimStart().startsWith('<'))throw Error('Invalid Firebase SDK: '+name);
  await writeFile(new URL('../shared/push/'+name,import.meta.url),source);
 }
 await writeFile(new URL('../shared/push/worker-config.js',import.meta.url),'self.SONA3_PUSH_OPTIONS=Object.freeze('+JSON.stringify(options)+');\n');
 console.log('Packaged same-origin Firebase Compat worker dependencies (11.10.0).');
}
console.log('Verified public Firebase pilot configuration; no key values printed.');
