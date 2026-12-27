import type { NextConfig } from "next";

// 自分専用 Web 版（Firebase Hosting）としてビルドするときは NEXT_PUBLIC_WEB_PRIVATE=1。
// このときは問題データ（本の問題を含む）を JS に同梱せず、空の配列に差し替える。
// 問題はサインイン後に Firestore から読み込む（components/PrivateGate.tsx）。
// iOS（Capacitor）版と通常ビルドはこれまでどおり data/*.json を同梱する。
const webPrivate = process.env.NEXT_PUBLIC_WEB_PRIVATE === "1";

const dataAlias: Record<string, string> = webPrivate
  ? {
      "@/data/questions.json": "./data/empty-array.json",
      "@/data/yomi-questions.json": "./data/empty-array.json",
    }
  : {};

const nextConfig: NextConfig = {
  // Capacitor で iOS アプリに包めるよう静的書き出し（out/ を生成）。
  output: "export",
  // 静的書き出しでは next/image の最適化サーバが使えないため無効化。
  images: { unoptimized: true },
  // 静的ホスティング / WebView でのパス解決を安定させる。
  trailingSlash: true,
  // 自分専用 Web 版ではソースマップを出さない（元のコードを配らない）。
  productionBrowserSourceMaps: false,
  turbopack: { resolveAlias: dataAlias },
};

export default nextConfig;
