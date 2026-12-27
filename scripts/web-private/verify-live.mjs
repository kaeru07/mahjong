#!/usr/bin/env node
// 公開中の Web 版を外から確かめる（サインインしていない第三者の立場）。
// 1. サイトの HTML と JS に問題データが入っていない
// 2. サインインなしではデータベースの問題データを読めない（403）
// 3. 鍵となるヘッダー（検索よけ・埋め込み禁止など）が付いている
import { readFileSync } from "node:fs";
import { loadEnv, requireEnv } from "./env.mjs";

const env = loadEnv();
requireEnv(env, ["FIREBASE_PROJECT_ID", "NEXT_PUBLIC_FIREBASE_API_KEY"]);
const site = `https://${env.FIREBASE_PROJECT_ID}.web.app`;
let ok = true;
const fail = (m) => {
  ok = false;
  console.error(`NG：${m}`);
};

const needles = new Set();
for (const f of ["data/questions.json", "data/yomi-questions.json"]) {
  for (const q of JSON.parse(readFileSync(f, "utf8"))) {
    for (const k of ["explanation", "question", "title"]) {
      const v = typeof q[k] === "string" ? q[k] : q[k]?.text;
      if (typeof v === "string" && v.length >= 8) needles.add(v.slice(0, 20));
    }
  }
}

const pages = ["/", "/questions/", "/quiz/", "/yomi/", "/yomi/review/", "/import/"];
const assets = new Set();
for (const p of pages) {
  const res = await fetch(site + p);
  const html = await res.text();
  if (p === "/") {
    const h = res.headers;
    if (!/noindex/.test(h.get("x-robots-tag") ?? "")) fail("検索よけのヘッダーがない");
    if (h.get("x-frame-options") !== "DENY") fail("埋め込み禁止のヘッダーがない");
    if (!h.get("content-security-policy")) fail("CSP がない");
  }
  for (const n of needles) if (html.includes(n)) fail(`${p} に問題データが入っている`);
  for (const m of html.matchAll(/\/_next\/static\/[^"'\s)]+\.js/g)) assets.add(m[0]);
}
for (const a of assets) {
  const js = await (await fetch(site + a)).text();
  for (const n of needles) if (js.includes(n)) fail(`${a} に問題データが入っている`);
}
console.log(`ページ ${pages.length} 件・JS ${assets.size} 件を確認しました。`);

for (const id of ["questions", "yomi"]) {
  const url = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/private/${id}?key=${env.NEXT_PUBLIC_FIREBASE_API_KEY}`;
  const res = await fetch(url);
  if (res.status !== 403) fail(`サインインなしで private/${id} を読むと HTTP ${res.status}（403 であるべき）`);
}
const listRes = await fetch(
  `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/private?key=${env.NEXT_PUBLIC_FIREBASE_API_KEY}`,
);
if (listRes.status !== 403) fail(`サインインなしで一覧を読むと HTTP ${listRes.status}（403 であるべき）`);
console.log(ok ? "外からの確認：すべてOK" : "外からの確認：NG あり");
process.exit(ok ? 0 : 1);
