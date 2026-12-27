// 自分専用 Web 版：Firebase の初期化と、サインイン後の問題データ読み込み。
// このファイルは PrivateGate から動的 import されるので、iOS 版や通常ビルドの
// 最初の読み込みには含まれない。
import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  onAuthStateChanged,
  browserLocalPersistence,
  setPersistence,
  type User,
} from "firebase/auth";
import { getFirestore, doc, getDoc } from "firebase/firestore";
import { initializeAppCheck, ReCaptchaV3Provider } from "firebase/app-check";
import type { Question } from "@/types/question";
import type { YomiQuestion } from "@/types/yomi";

const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

let app: FirebaseApp | null = null;

function firebaseApp(): FirebaseApp {
  if (app) return app;
  if (!config.apiKey || !config.projectId || !config.appId || !config.authDomain) {
    throw new Error("Firebase の設定値がビルドに入っていません");
  }
  app = getApps()[0] ?? initializeApp(config);
  // App Check（任意）：サイトキーが入っているときだけ有効にする。
  const siteKey = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY;
  if (siteKey) {
    initializeAppCheck(app, {
      provider: new ReCaptchaV3Provider(siteKey),
      isTokenAutoRefreshEnabled: true,
    });
  }
  return app;
}

export function watchUser(cb: (user: User | null) => void): () => void {
  const auth = getAuth(firebaseApp());
  return onAuthStateChanged(auth, cb);
}

export async function signInWithGoogle(): Promise<void> {
  const auth = getAuth(firebaseApp());
  await setPersistence(auth, browserLocalPersistence);
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  try {
    await signInWithPopup(auth, provider);
  } catch (e) {
    const code = (e as { code?: string }).code;
    // ポップアップが開けない環境ではページ遷移方式に切り替える
    if (code === "auth/popup-blocked" || code === "auth/operation-not-supported-in-this-environment") {
      await signInWithRedirect(auth, provider);
      return;
    }
    throw e;
  }
}

export async function signOutUser(): Promise<void> {
  await signOut(getAuth(firebaseApp()));
}

export type PrivateData = { questions: Question[]; yomi: YomiQuestion[] };

// Firestore の private/questions と private/yomi（どちらも json 文字列フィールド）を読む。
// セキュリティルールで、許可した1つのアカウント以外は読めない。
export async function loadPrivateData(): Promise<PrivateData> {
  const db = getFirestore(firebaseApp());
  const [qSnap, ySnap] = await Promise.all([
    getDoc(doc(db, "private", "questions")),
    getDoc(doc(db, "private", "yomi")),
  ]);
  const parse = <T,>(raw: unknown): T[] => {
    if (typeof raw !== "string") return [];
    const v = JSON.parse(raw) as unknown;
    return Array.isArray(v) ? (v as T[]) : [];
  };
  return {
    questions: parse<Question>(qSnap.get("json")),
    yomi: parse<YomiQuestion>(ySnap.get("json")),
  };
}
