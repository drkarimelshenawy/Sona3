import {writeFile} from 'node:fs/promises';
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
console.log('Verified public Firebase pilot configuration; no key values printed.');
