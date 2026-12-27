#!/usr/bin/env node
// 自分専用 Web 版をビルドする（問題データを同梱しない）。最後に out/ に問題の文が混ざっていないか検査する。
import { execSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { loadEnv, requireEnv } from "./env.mjs";

const env = loadEnv();
const keys = [
  "NEXT_PUBLIC_FIREBASE_API_KEY",
  "NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN",
  "NEXT_PUBLIC_FIREBASE_PROJECT_ID",
  "NEXT_PUBLIC_FIREBASE_APP_ID",
];
requireEnv(env, keys);
const buildEnv = { ...process.env, NEXT_PUBLIC_WEB_PRIVATE: "1" };
for (const k of [...keys, "NEXT_PUBLIC_RECAPTCHA_SITE_KEY"]) if (env[k]) buildEnv[k] = env[k];
execSync("npx next build", { stdio: "inherit", env: buildEnv });

// 検査：問題文・解説・タイトルが out/ に入っていないこと
const needles = new Set();
for (const f of ["data/questions.json", "data/yomi-questions.json"]) {
  for (const q of JSON.parse(readFileSync(f, "utf8"))) {
    for (const k of ["explanation", "question", "title"]) {
      const v = typeof q[k] === "string" ? q[k] : q[k]?.text;
      if (typeof v === "string" && v.length >= 8) needles.add(v.slice(0, 20));
    }
  }
}
function walk(d) {
  return readdirSync(d).flatMap((n) => {
    const p = join(d, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}
const files = walk("out");
const leaked = [];
for (const p of files) {
  const body = readFileSync(p, "utf8");
  for (const n of needles) if (body.includes(n)) leaked.push(p);
}
if (files.some((p) => p.endsWith(".map"))) leaked.push("(ソースマップ)");
if (leaked.length) {
  console.error(`問題データが書き出しに混ざっています：${[...new Set(leaked)].join(", ")}`);
  process.exit(1);
}
console.log(`検査OK：out/ の ${files.length} ファイルに問題データは入っていません（照合 ${needles.size} 件）。`);
