#!/usr/bin/env node
// Firebase Authentication に登録されたユーザーから持ち主の Google アカウントの UID を探し、
// .env.web-private.local の OWNER_UID に書き込む。メールアドレスは画面に出さない。
// OWNER_EMAIL があればそのアカウントを、なければ「登録が1件だけ」のときにそのアカウントを持ち主とする。
// 前提：持ち主が一度 Web 版で「Google でサインイン」していること。PC の firebase CLI にログイン済みであること。
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadEnv, requireEnv, setEnvValue } from "./env.mjs";

const env = loadEnv();
requireEnv(env, ["FIREBASE_PROJECT_ID"]);

const dir = mkdtempSync(join(tmpdir(), "nanikiru-users-"));
const file = join(dir, "users.json");
try {
  execFileSync("firebase", ["auth:export", file, "--format=json", "--project", env.FIREBASE_PROJECT_ID], {
    stdio: ["ignore", "ignore", "inherit"],
    shell: process.platform === "win32",
  });
  const { users = [] } = JSON.parse(readFileSync(file, "utf8"));
  const isGoogle = (u) =>
    u.emailVerified === true && (u.providerUserInfo ?? []).some((p) => p.providerId === "google.com");
  let owner;
  if (env.OWNER_EMAIL) {
    const email = env.OWNER_EMAIL.trim().toLowerCase();
    owner = users.find((u) => (u.email ?? "").toLowerCase() === email && isGoogle(u));
  } else if (users.length === 1 && isGoogle(users[0])) {
    owner = users[0];
  } else if (users.length > 1) {
    console.error("登録が複数あるため持ち主を決められません。OWNER_EMAIL を設定してください。");
    process.exit(3);
  }
  console.log(`登録ユーザー数：${users.length}`);
  if (!owner) {
    console.error("持ち主の Google アカウントがまだ登録されていません。Web 版で一度サインインしてください。");
    process.exit(2);
  }
  setEnvValue("OWNER_UID", owner.localId);
  console.log(`持ち主の UID を設定しました（ほかのユーザー：${users.length - 1} 件。データは読めません）。`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
