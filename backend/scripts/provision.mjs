#!/usr/bin/env node
// Creates the free-tier D1 database + KV namespace and writes their ids into wrangler.jsonc.
// Requires `npx wrangler login` (free Cloudflare account, no credit card).
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const file = "wrangler.jsonc";
let cfg = readFileSync(file, "utf8");
const run = (cmd) => {
  try {
    return execSync(cmd, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  } catch (e) {
    return `${e.stdout ?? ""}${e.stderr ?? ""}`;
  }
};

if (cfg.includes("REPLACE_WITH_D1_DATABASE_ID")) {
  console.log("Creating D1 database finetax-db ...");
  let out = run("node node_modules/wrangler/wrangler-dist/cli.js d1 create finetax-db");
  let m = out.match(/"?database_id"?\s*[:=]\s*"([0-9a-f-]{36})"/i);
  if (!m) {
    out = run("node node_modules/wrangler/wrangler-dist/cli.js d1 info finetax-db --json");
    m = out.match(/"uuid"\s*:\s*"([0-9a-f-]{36})"/i);
  }
  if (!m) { console.error("Could not read the D1 id. Output:\n" + out); process.exit(1); }
  cfg = cfg.replace("REPLACE_WITH_D1_DATABASE_ID", m[1]);
  console.log("  D1 id:", m[1]);
}
if (cfg.includes("REPLACE_WITH_KV_NAMESPACE_ID")) {
  console.log("Creating KV namespace CACHE ...");
  const out = run("node node_modules/wrangler/wrangler-dist/cli.js kv namespace create CACHE");
  const m = out.match(/"?id"?\s*[:=]\s*"([0-9a-f]{32})"/i);
  if (!m) { console.error("Could not read the KV id. Output:\n" + out); process.exit(1); }
  cfg = cfg.replace("REPLACE_WITH_KV_NAMESPACE_ID", m[1]);
  console.log("  KV id:", m[1]);
}
writeFileSync(file, cfg);
console.log("wrangler.jsonc updated. Next: npm run db:migrate:remote && npm run deploy");
