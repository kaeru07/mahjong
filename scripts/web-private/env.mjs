// 自分専用 Web 版のローカル設定（.env.web-private.local）を読む。
// このファイルは .gitignore 済み（.env*）。リポジトリには入れない。
// 例：
//   FIREBASE_PROJECT_ID=...
//   NEXT_PUBLIC_FIREBASE_API_KEY=...
//   NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=...
//   NEXT_PUBLIC_FIREBASE_PROJECT_ID=...
//   NEXT_PUBLIC_FIREBASE_APP_ID=...
//   OWNER_EMAIL=...            （持ち主の Google アカウント。UID を探すときだけ使う）
//   OWNER_UID=...              （find-owner-uid.mjs が書き込む）
//   NEXT_PUBLIC_RECAPTCHA_SITE_KEY=...（任意。App Check を使うときだけ）
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

export const ENV_FILE = resolve(process.cwd(), ".env.web-private.local");

export function loadEnv() {
  const env = {};
  if (!existsSync(ENV_FILE)) return env;
  for (const line of readFileSync(ENV_FILE, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return env;
}

export function setEnvValue(key, value) {
  const lines = existsSync(ENV_FILE) ? readFileSync(ENV_FILE, "utf8").split(/\r?\n/) : [];
  let found = false;
  const out = lines.map((l) => {
    if (l.startsWith(`${key}=`)) {
      found = true;
      return `${key}=${value}`;
    }
    return l;
  });
  if (!found) out.push(`${key}=${value}`);
  writeFileSync(ENV_FILE, out.filter((l, i) => l !== "" || i < out.length - 1).join("\n") + "\n");
}

export function requireEnv(env, keys) {
  const missing = keys.filter((k) => !env[k]);
  if (missing.length) {
    console.error(`.env.web-private.local に次の値がありません：${missing.join(", ")}`);
    process.exit(1);
  }
}
