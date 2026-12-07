import { createSona3WorkAccountBroker } from "./broker.mjs";

const get = (key: string) => Deno.env.get(key) ?? "";
const origins = (key: string) => get(key).split(",").map(value => value.trim()).filter(Boolean);
Deno.serve(createSona3WorkAccountBroker({
  enabled: get("SONA3_WORK_ACCOUNT_BROKER_ENABLED") === "true",
  supabaseUrl: get("SUPABASE_URL"),
  // Use anonymous or publishable key, never a service-role credential.
  publishableKey: get("SONA3_SUPABASE_PUBLISHABLE_KEY"),
  receiverUrl: get("SONA3_APPCORE_WORK_ACCOUNT_URL"),
  signingKeyHex: get("SONA3_WORK_ACCOUNT_SIGNING_KEY_HEX"),
  idKeyHex: get("SONA3_WORK_ACCOUNT_ID_KEY_HEX"),
  webOrigins: origins("SONA3_WORK_ACCOUNT_WEB_ORIGINS"),
  androidOrigins: origins("SONA3_WORK_ACCOUNT_ANDROID_ORIGINS"),
}));
