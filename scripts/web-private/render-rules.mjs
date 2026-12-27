#!/usr/bin/env node
// firestore.rules.template に持ち主の UID を埋めて firestore.rules（.gitignore 済み）を作る。
// UID が未設定なら、すべて拒否するルール（firestore.rules.deny-all）をそのまま使う。
import { readFileSync, writeFileSync } from "node:fs";
import { loadEnv } from "./env.mjs";

const env = loadEnv();
const uid = process.env.OWNER_UID ?? env.OWNER_UID ?? "";
if (!uid) {
  writeFileSync("firestore.rules", readFileSync("firestore.rules.deny-all", "utf8"));
  console.log("持ち主の UID が未設定のため、すべて拒否するルールを作りました。");
} else {
  if (!/^[A-Za-z0-9]{20,128}$/.test(uid)) {
    console.error("OWNER_UID の形式が正しくありません。");
    process.exit(1);
  }
  const rules = readFileSync("firestore.rules.template", "utf8").replaceAll("__OWNER_UID__", uid);
  writeFileSync("firestore.rules", rules);
  console.log("持ち主の UID を入れたルールを作りました。");
}
