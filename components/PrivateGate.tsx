"use client";

// 自分専用 Web 版の入口。サインインして、許可されたアカウントで問題データが読めたときだけ
// 中身（各ページ）を表示する。iOS 版・通常ビルド（WEB_PRIVATE でない）では何もせず中身を出す。
import { useEffect, useState, type ReactNode } from "react";
import { WEB_PRIVATE } from "@/lib/webPrivate";
import { setQuestions } from "@/lib/quiz";
import { setYomiQuestions } from "@/lib/yomi";

type State =
  | { kind: "checking" }
  | { kind: "signedOut"; error?: string }
  | { kind: "loading" }
  | { kind: "denied" }
  | { kind: "error"; message: string }
  | { kind: "ready" };

export default function PrivateGate({ children }: { children: ReactNode }) {
  if (!WEB_PRIVATE) return <>{children}</>;
  return <Gate>{children}</Gate>;
}

function Gate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ kind: "checking" });

  useEffect(() => {
    let unsub: (() => void) | undefined;
    let cancelled = false;
    import("@/lib/privateData")
      .then((m) => {
        if (cancelled) return;
        unsub = m.watchUser(async (user) => {
          if (!user) {
            setQuestions([]);
            setYomiQuestions([]);
            setState({ kind: "signedOut" });
            return;
          }
          setState({ kind: "loading" });
          try {
            const data = await m.loadPrivateData();
            setQuestions(data.questions);
            setYomiQuestions(data.yomi);
            setState({ kind: "ready" });
          } catch (e) {
            const code = (e as { code?: string }).code;
            if (code === "permission-denied") setState({ kind: "denied" });
            else setState({ kind: "error", message: "問題を読み込めませんでした。通信状態を確かめて、もう一度開いてください。" });
          }
        });
      })
      .catch(() => setState({ kind: "error", message: "読み込みに失敗しました。" }));
    return () => {
      cancelled = true;
      unsub?.();
    };
  }, []);

  async function signIn() {
    const m = await import("@/lib/privateData");
    try {
      await m.signInWithGoogle();
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") return;
      setState({ kind: "signedOut", error: "サインインできませんでした。もう一度お試しください。" });
    }
  }

  async function signOut() {
    const m = await import("@/lib/privateData");
    await m.signOutUser();
    try {
      sessionStorage.clear();
    } catch {}
  }

  if (state.kind === "ready") {
    return (
      <>
        {children}
        <button
          onClick={signOut}
          className="fixed bottom-3 right-3 z-50 rounded-full bg-white/90 border border-gray-300 px-3 py-1 text-xs text-gray-600 shadow"
        >
          サインアウト
        </button>
      </>
    );
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-gradient-to-b from-indigo-50 to-white px-6">
      <div className="max-w-sm w-full text-center">
        <h1 className="text-xl font-bold text-indigo-800 mb-2">🀄 何切るクイズ</h1>
        <p className="text-sm text-gray-500 mb-8">自分専用のページです。</p>
        {(state.kind === "checking" || state.kind === "loading") && (
          <p className="text-gray-400">読み込み中...</p>
        )}
        {state.kind === "signedOut" && (
          <>
            <button
              onClick={signIn}
              className="w-full rounded-xl bg-indigo-600 py-3 text-white font-bold shadow"
            >
              Google でサインイン
            </button>
            {state.error && <p className="mt-4 text-sm text-red-600">{state.error}</p>}
          </>
        )}
        {state.kind === "denied" && (
          <>
            <p className="text-sm text-red-600 mb-6">このアカウントでは開けません。</p>
            <button onClick={signOut} className="w-full rounded-xl border border-gray-300 py-3 text-gray-700">
              別のアカウントでサインインし直す
            </button>
          </>
        )}
        {state.kind === "error" && (
          <>
            <p className="text-sm text-red-600 mb-6">{state.message}</p>
            <button onClick={() => location.reload()} className="w-full rounded-xl border border-gray-300 py-3 text-gray-700">
              もう一度読み込む
            </button>
          </>
        )}
      </div>
    </main>
  );
}
