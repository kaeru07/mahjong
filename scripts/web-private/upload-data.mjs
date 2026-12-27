#!/usr/bin/env node
// data/questions.json と data/yomi-questions.json を Firestore の private/questions・private/yomi に入れる。
// アプリからは書き込めないルールなので、PC の firebase CLI のログイン（持ち主本人の権限）で書き込む。
// トークンは画面にもファイルにも出さない。
import { readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { join } from "node:path";
import { loadEnv, requireEnv } from "./env.mjs";

const env = loadEnv();
requireEnv(env, ["FIREBASE_PROJECT_ID"]);
const projectId = env.FIREBASE_PROJECT_ID;
const dryRun = process.argv.includes("--dry-run");

function readArray(path) {
  const v = JSON.parse(readFileSync(path, "utf8"));
  if (!Array.isArray(v) || v.length === 0) throw new Error(`${path} が空か配列ではありません`);
  const ids = v.map((q) => q.id);
  if (new Set(ids).size !== ids.length) throw new Error(`${path} に重複した id があります`);
  return v;
}

const docs = {
  questions: readArray("data/questions.json"),
  yomi: readArray("data/yomi-questions.json"),
};
for (const [k, v] of Object.entries(docs)) {
  const size = Buffer.byteLength(JSON.stringify(v));
  if (size > 900_000) throw new Error(`${k} が大きすぎます（${size} バイト。上限の手前で止めています）`);
  console.log(`${k}: ${v.length} 件（${Math.round(size / 1024)} KB）`);
}
if (dryRun) {
  console.log("[dry-run] 検査のみ。書き込みはしていません。");
  process.exit(0);
}

// firebase CLI のログイン情報からアクセストークンを得る
function firebaseToolsApi() {
  const root = execFileSync("npm", ["root", "-g"], { encoding: "utf8", shell: process.platform === "win32" }).trim();
  const require = createRequire(join(root, "noop.js"));
  return require("firebase-tools/lib/api.js");
}
const storePath = join(homedir(), ".config", "configstore", "firebase-tools.json");
if (!existsSync(storePath)) throw new Error("firebase CLI にログインしていません（firebase login）");
const refreshToken = JSON.parse(readFileSync(storePath, "utf8"))?.tokens?.refresh_token;
if (!refreshToken) throw new Error("firebase CLI のログイン情報が見つかりません（firebase login）");
const api = firebaseToolsApi();
const clientId = typeof api.clientId === "function" ? api.clientId() : api.clientId;
const clientSecret = typeof api.clientSecret === "function" ? api.clientSecret() : api.clientSecret;
const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
  method: "POST",
  headers: { "content-type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: refreshToken,
    client_id: clientId,
    client_secret: clientSecret,
  }),
});
if (!tokenRes.ok) throw new Error(`アクセストークンを取得できませんでした（HTTP ${tokenRes.status}）`);
const { access_token: accessToken } = await tokenRes.json();

const base = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/private`;
for (const [id, value] of Object.entries(docs)) {
  const res = await fetch(`${base}/${id}`, {
    method: "PATCH",
    headers: { authorization: `Bearer ${accessToken}`, "content-type": "application/json" },
    body: JSON.stringify({
      fields: {
        json: { stringValue: JSON.stringify(value) },
        count: { integerValue: String(value.length) },
        updatedAt: { timestampValue: new Date().toISOString() },
      },
    }),
  });
  if (!res.ok) throw new Error(`private/${id} の書き込みに失敗しました（HTTP ${res.status}）：${(await res.text()).slice(0, 300)}`);
  console.log(`private/${id} に ${value.length} 件を書き込みました。`);
}
