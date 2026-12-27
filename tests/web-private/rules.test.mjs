// 自分専用 Web 版のデータベースルールのテスト（Firestore エミュレータで実行）。
//   npm run test:web-rules
import { test, before, after } from "node:test";
import { readFileSync } from "node:fs";
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from "@firebase/rules-unit-testing";
import { doc, getDoc, getDocs, setDoc, collection, deleteDoc } from "firebase/firestore";

const OWNER = "ownerUid1234567890abcdefXYZ";
const rules = readFileSync("firestore.rules.template", "utf8").replaceAll("__OWNER_UID__", OWNER);
let env;

const googleToken = (extra = {}) => ({
  email_verified: true,
  firebase: { sign_in_provider: "google.com" },
  ...extra,
});

before(async () => {
  env = await initializeTestEnvironment({ projectId: "demo-nanikiru", firestore: { rules } });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "private/questions"), { json: "[]" });
    await setDoc(doc(db, "private/yomi"), { json: "[]" });
    await setDoc(doc(db, "private/other"), { json: "[]" });
    await setDoc(doc(db, "secret/x"), { a: 1 });
  });
});
after(async () => env?.cleanup());

test("持ち主（Google・確認済み）は問題データを読める", async () => {
  const db = env.authenticatedContext(OWNER, googleToken()).firestore();
  await assertSucceeds(getDoc(doc(db, "private/questions")));
  await assertSucceeds(getDoc(doc(db, "private/yomi")));
});

test("持ち主でも許可していない文書・一覧・書き込みはできない", async () => {
  const db = env.authenticatedContext(OWNER, googleToken()).firestore();
  await assertFails(getDoc(doc(db, "private/other")));
  await assertFails(getDocs(collection(db, "private")));
  await assertFails(setDoc(doc(db, "private/questions"), { json: "[1]" }));
  await assertFails(deleteDoc(doc(db, "private/questions")));
  await assertFails(getDoc(doc(db, "secret/x")));
});

test("サインインしていない人は読めない", async () => {
  const db = env.unauthenticatedContext().firestore();
  await assertFails(getDoc(doc(db, "private/questions")));
  await assertFails(getDocs(collection(db, "private")));
});

test("別の Google アカウントは読めない", async () => {
  const db = env.authenticatedContext("someoneElseUid0000000000", googleToken()).firestore();
  await assertFails(getDoc(doc(db, "private/questions")));
  await assertFails(getDoc(doc(db, "private/yomi")));
});

test("同じ UID でも Google 以外（匿名など）やメール未確認では読めない", async () => {
  const anon = env.authenticatedContext(OWNER, { firebase: { sign_in_provider: "anonymous" } }).firestore();
  await assertFails(getDoc(doc(anon, "private/questions")));
  const unverified = env.authenticatedContext(OWNER, googleToken({ email_verified: false })).firestore();
  await assertFails(getDoc(doc(unverified, "private/questions")));
});

test("UID 未設定時のすべて拒否ルールでは持ち主も読めない", async () => {
  const denyEnv = await initializeTestEnvironment({
    projectId: "demo-nanikiru-deny",
    firestore: { rules: readFileSync("firestore.rules.deny-all", "utf8") },
  });
  const db = denyEnv.authenticatedContext(OWNER, googleToken()).firestore();
  await assertFails(getDoc(doc(db, "private/questions")));
  await denyEnv.cleanup();
});
