# 何切るクイズ 自分専用 Web 版

Firebase（無料の Spark プラン）で動く、持ち主だけが開ける Web 版です。iOS 版（Capacitor）と同じ画面を使います。

## しくみ
- サイト（Firebase Hosting）には画面だけを置き、問題データ（本の問題を含む）は置かない。
  `NEXT_PUBLIC_WEB_PRIVATE=1` でビルドすると `data/*.json` は空の配列に差し替わる（`next.config.ts`）。
  ビルド後に `out/` に問題文・解説・タイトルが混ざっていないかを自動で検査する（`scripts/web-private/build.mjs`）。
- 問題データは Firestore の `private/questions` と `private/yomi` に置く。
- Google でサインインし、持ち主の UID・Google 経由・メール確認済みのときだけ読める（`firestore.rules.template`）。
  アプリからの書き込みは一切できない。データの入れ替えは PC の管理スクリプトから行う。
- 持ち主の UID とメールアドレス、Firebase の設定値は `.env.web-private.local`（コミットしない）に置く。
- 検索よけ（noindex）、埋め込み禁止、CSP などのヘッダーを付ける（`firebase.json`）。
- App Check（任意）：`NEXT_PUBLIC_RECAPTCHA_SITE_KEY` を入れたときだけ有効。

## 作業（PC）
```sh
npm run test:web-rules        # ルールのテスト（エミュレータ）
npm run deploy:web-private    # ルール作成 → ビルド → 検査 → 反映
npm run upload:web-private    # 問題データを Firestore に入れる（問題を直したらもう一度）
node scripts/web-private/find-owner-uid.mjs   # 持ち主が一度サインインしたあと、UID を設定
node scripts/web-private/deploy.mjs --rules   # UID 入りのルールを反映
npm run verify:web-private    # 外から見て問題データが取れないことを確認
```
