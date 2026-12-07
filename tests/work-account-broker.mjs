import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { createSona3WorkAccountBroker } from "../supabase/functions/sona3-work-account/broker.mjs";

const now = 2_000_000_000;
const project = "https://staged-sona3.supabase.co";
const web = "https://staged-sona3.example.org";
const android = "https://appassets.androidplatform.net";
const appcore = "https://staged-appcore.example.org/api/v1/apps/sona3/work-account";
const sessionId = "00000000-0000-0000-0000-000000000001";
const uid = "00000000-0000-0000-0000-000000000002";
const signingKeyHex = "13".repeat(32);
const config = {enabled:true,supabaseUrl:project,publishableKey:"public-stage-key",
  receiverUrl:appcore,signingKeyHex,idKeyHex:"37".repeat(32),webOrigins:[web],androidOrigins:[android]};
const claims = {iss:project+"/auth/v1",sub:uid,session_id:sessionId,role:"authenticated",iat:now-10,exp:now+500,
  amr:[{method:"password",timestamp:now-10}]};
const b64 = x => Buffer.from(JSON.stringify(x)).toString("base64url");
const jwt = (overrides = {}) => b64({alg:"HS256",typ:"JWT"})+"."+b64({...claims,...overrides})+".signed-by-supabase";
const post = ({token=jwt(),payload={versionCode:62019},origin=web}={}) => new Request(project + "/functions/v1/sona3-work-account",{
  method:"POST",headers:{Origin:origin,Authorization:"Bearer "+token,"Content-Type":"application/json"},
  body:JSON.stringify(payload),
});
function fixture({active=true,deleted=null,supabaseStatus=200,receiverStatus=204,verifyUserId=uid}={}){
  const calls = [];
  const assertions = [];
  const broker = createSona3WorkAccountBroker(config, async (raw,options) => {
    const url = new URL(raw);
    calls.push({url,options});
    if (url.origin === project && url.pathname === "/auth/v1/user") {
      return Response.json({id:verifyUserId,email:"synthetic-protected@example.org"}, {status:supabaseStatus});
    }
    if (url.origin === project && url.pathname === "/rest/v1/profiles") {
      return Response.json([{id:uid,display_name:"موظف تجريبي",username:"test-staff",is_active:active,deleted_at:deleted,
        role_code:"admin",private_case:"private fixture"}]);
    }
    assert.equal(url.href,appcore);
    assert.deepEqual(Object.keys(options.headers),["Authorization"]);
    const signed = options.headers.Authorization.slice(7).split(".");
    assert.equal(signed[2], createHmac("sha256",Buffer.from(signingKeyHex,"hex")).update(signed.slice(0,2).join(".")).digest("base64url"));
    assertions.push(JSON.parse(Buffer.from(signed[1],"base64url")));
    return new Response(null,{status:receiverStatus});
  }, () => now);
  return {broker,calls,assertions};
}

test("only a signed minimal assertion leaves Supabase, stable replay id per password session", async()=>{
  const {broker,calls,assertions}=fixture();
  assert.equal((await broker(post())).status,204);
  assert.equal((await broker(post({origin:android}))).status,204);
  assert.equal(calls.length,6);
  assert.deepEqual(calls.slice(0,2).map(x=>x.options.headers.Authorization),["Bearer "+jwt(),"Bearer "+jwt()]);
  assert.equal(calls[2].options.redirect,"error");
  assert.deepEqual(Object.keys(assertions[0]),["iss","aud","sub","iat","exp","jti","displayName","platform","versionCode"]);
  const [{sub,jti,displayName,iat,exp,iss,aud,platform,versionCode}]=assertions;
  assert.match(sub,/^[A-Za-z0-9_-]{43}$/);
  assert.match(jti,/^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(sub,uid);
  assert.equal(displayName,"موظف تجريبي");
  assert.equal(iat,now);
  assert.equal(exp,now+60);
  assert.equal(platform,"web");
  assert.equal(versionCode,62019);
  assert.equal(iss,"sona3-supabase-broker");
  assert.equal(aud,"appcore:sona3:work-account");
  assert.equal(assertions[1].platform,"android");
  assert.equal(assertions[1].jti,jti);
});

test("rejects old password authentication even with fresh refreshed JWT, fake identity, deactivated or deleted accounts", async()=>{
  for (const [fixtureOpts,token,expected] of [
    [{},jwt({amr:[{method:"password",timestamp:now-301}]}),409],
    [{verifyUserId:sessionId},jwt(),409],
    [{active:false},jwt(),403],
    [{deleted:"2030-01-01T00:00:00Z"},jwt(),403],
    [{supabaseStatus:401},jwt(),401],
    [{},jwt({iss:"https://other.example.org/auth/v1"}),409],
    [{},jwt({amr:[{method:"oauth",timestamp:now-20}]}),409],
  ]) {
    const {broker,assertions}=fixture(fixtureOpts);
    assert.equal((await broker(post({token}))).status,expected);
    assert.equal(assertions.length,0);
  }
});

test("disabled and unauthorized origin, bad payload, and receiver failure are safe", async()=>{
  const disabled = createSona3WorkAccountBroker({...config,enabled:false}, () => assert.fail("disabled contacted services"),() => now);
  assert.equal((await disabled(post())).status,404);
  const {broker,calls}=fixture();
  assert.equal((await broker(post({origin:"https://staged-sona3.example.org.attacker.example"}))).status,403);
  assert.equal((await broker(post({payload:{versionCode:62019,displayName:"fabricated"}}))).status,400);
  assert.equal((await broker(post({payload:{versionCode:1.2}}))).status,400);
  assert.equal((await broker(post({payload:{versionCode:1,text:"x".repeat(150)}}))).status,400);
  assert.equal(calls.length,0);
  const {broker:failure}=fixture({receiverStatus:503});
  assert.equal((await failure(post())).status,502);
});
