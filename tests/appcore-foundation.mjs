import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const platform = {id:'android'};
const cache = new Map();
const storage = {getItem:key=>cache.get(key)??null,setItem:(key,value)=>cache.set(key,value)};
const window = {Sona3Platform:platform,localStorage:storage,fetch:async()=>{throw Error('offline')}};
vm.runInNewContext(readFileSync(new URL('../shared/appcore.js',import.meta.url),'utf8'),{window,AbortController,setTimeout,clearTimeout});
const client = window.Sona3AppCore;
const now = 1795910000000;
const valid = {schemaVersion:1,projectId:'sona3',platform:'android',revision:2,expiresAt:now+60000,maintenance:false,flags:{optional:true}};
assert.equal((await client.readConfig({fetchImpl:async()=>{throw Error('offline')},storage,now})).source,'local');
assert.equal((await client.readConfig({fetchImpl:async()=>({ok:true,json:async()=>valid}),storage,now})).source,'network');
assert.equal((await client.readConfig({fetchImpl:async()=>{throw Error('offline')},storage,now})).source,'cache');
assert.equal((await client.readConfig({fetchImpl:async()=>({ok:true,json:async()=>({...valid,projectId:'exmore'})}),storage,now})).source,'cache');
assert.equal((await client.readConfig({fetchImpl:async()=>({ok:true,json:async()=>({...valid,revision:1})}),storage,now})).revision,2);
console.log('PASS AppCore target validation, cache, offline and rollback');
const probe=(value)=>async url=>({ok:true,json:async()=>value});
const revised={...valid,revision:4,expiresAt:now+15000};
await client.readConfig({fetchImpl:probe(revised),storage,now});
const rollback=await client.readConfig({
 fetchImpl:probe({...valid,expiresAt:now+300000}),storage,now:now+20000
});
assert.equal(rollback.source,'local');
const pilot=await client.readConfig({pilot:true,storage,now,fetchImpl:async url=>{
 assert.match(url,/\/api\/v1\/pilot\/apps\/sona3\/android\/config$/);
 return {ok:true,json:async()=>({...valid,revision:9,maintenance:true})};
}});
assert.equal(pilot.maintenance,true);
const publicCached=await client.readConfig({storage,now,fetchImpl:async()=>{throw Error('offline');}});
assert.equal(publicCached.revision,4);
assert.equal(publicCached.maintenance,false);
console.log('PASS AppCore pilot and public caches stay isolated, including expired rollback');
