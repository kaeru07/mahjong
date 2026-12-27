#!/usr/bin/env node
// ルールを作り、Web 版をビルドして Firebase に反映する。
//   node scripts/web-private/deploy.mjs            … ルールとサイトの両方
//   node scripts/web-private/deploy.mjs --rules    … ルールだけ
import { execSync } from "node:child_process";
import { loadEnv, requireEnv } from "./env.mjs";

const env = loadEnv();
requireEnv(env, ["FIREBASE_PROJECT_ID"]);
const rulesOnly = process.argv.includes("--rules");
execSync("node scripts/web-private/render-rules.mjs", { stdio: "inherit" });
if (!rulesOnly) execSync("node scripts/web-private/build.mjs", { stdio: "inherit" });
const only = rulesOnly ? "firestore:rules" : "firestore:rules,hosting";
execSync(`firebase deploy --only ${only} --project ${env.FIREBASE_PROJECT_ID} --non-interactive`, { stdio: "inherit" });
