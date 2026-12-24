#!/usr/bin/env node
// 問題文と盤面（situation）のずれを洗い出す点検スクリプト。
// 使い方: node scripts/check-board-text.mjs [data/questions.json]
// 文に書いてあるのに盤面データが無いもの、牌の枚数や選択肢の牌が手牌と合わないものを一覧にする。
// 何も直さない（読むだけ）。終了コードは常に 0。
import { readFileSync } from "node:fs";

const file = process.argv[2] ?? "data/questions.json";
const questions = JSON.parse(readFileSync(file, "utf8"));

const OPP = ["toimen", "kamicha", "shimocha"];
const TILE_RE = /([1-9](?:萬|筒|索)|東|南|西|北|白|発|中)/g;
const norm = (t) => t.replace(/^赤/, "").replace("發", "発");

function check(q) {
  const out = [];
  const add = (kind, msg) => out.push({ kind, msg });
  const text = `${q.title} ${q.question}`;
  const sit = q.situation ?? {};
  const pl = sit.players ?? {};
  const self = pl.self ?? {};
  const opp = OPP.map((k) => pl[k] ?? {});
  const anyOpp = (f) => opp.some(f);

  // 相手の副露（自分の「〇〇をポンした」は除く。カンチャンはカンではない）
  const oppText = text.replace(/自分は[^。]*?ポンした/g, "").replace(/カンチャン/g, "");
  if (/(ポン|チー|カン|副露|仕掛|フーロ)/.test(oppText) && !anyOpp((p) => (p.melds ?? []).length > 0)) {
    add("データ", "相手の鳴き（ポン・チー）が文にあるが、盤面に副露が無い");
  }
  if (/(切った|切って|切った場面|打[1-9一二三四五六七八九東南西北白發発中筒萬索]|捨て?牌|の河|手出し|切り出|切られ|切り順|トイツ落とし|連打)/.test(text)
      && !anyOpp((p) => (p.discards ?? []).length > 0)) {
    add("データ", "相手の切った牌・河が文にあるが、盤面に捨て牌が無い");
  }
  if (/リーチ/.test(text) && !/リーチかダマ|リーチと同等/.test(text)
      && !anyOpp((p) => p.riichi) && !self.riichi) {
    add("データ", "リーチが文にあるが、盤面にリーチ者が無い");
  }
  if (/ドラ(は|の)/.test(text) && !(sit.dora ?? []).length) add("データ", "ドラが文にあるが、盤面にドラが無い");
  if (/(オーラス|[東南][1-4]局)/.test(text) && !sit.round?.bakaze) add("データ", "局が文にあるが、盤面に局が無い");
  if (/(\d{4,5}点持ち|点数状況|トップ目|ダントツ|ラス目|[1-4]位)/.test(text) && !sit.scores) {
    add("データ", "点数・順位が文にあるが、盤面に点数が無い");
  }
  if (/([0-9０-９]+巡)/.test(text) && !sit.turn) add("データ", "巡目が文にあるが、盤面に巡目が無い");

  // 自分の手牌の枚数と選択肢の牌
  const hand = (self.hand ?? []).map(norm);
  const full = self.tsumo ? [...hand, norm(self.tsumo)] : hand;
  const meldCount = (self.melds ?? []).length;
  if (hand.length) {
    const total = full.length + meldCount * 3;
    if (total !== 13 && total !== 14) add("データ", `自分の牌が${total}枚（手牌${hand.length}・ツモ${self.tsumo ? 1 : 0}・副露${meldCount}）で13枚／14枚にならない`);
    if (/(何を切|どれを切|どの牌から切|何切)/.test(text) && total === 13 && !self.tsumo) {
      add("データ", "「何を切る」問題だが、ツモ牌が無く手が13枚");
    }
    for (const c of q.choices ?? []) {
      if (/待ち/.test(c.label)) continue;
      const tiles = (c.label.match(TILE_RE) ?? []).map(norm);
      const cut = /切/.test(c.label) || tiles.length === 1;
      const missing = cut ? tiles.filter((t) => !full.includes(t)) : [];
      if (missing.length) add("データ", `選択肢${c.key}「${c.label}」の牌（${missing.join("・")}）が手牌に無い`);
    }
  } else if (/(何を切|どれを切|何切|この手|自分の手)/.test(text)) {
    add("データ", "自分の手牌が盤面に無い");
  }

  // 牌が5枚以上
  const all = [...full, ...(sit.dora ?? []).map(norm)];
  for (const p of [self, ...opp]) {
    for (const d of p.discards ?? []) all.push(norm(d.tile));
    for (const m of p.melds ?? []) for (const t of m.tiles ?? []) all.push(norm(t));
  }
  const cnt = {};
  for (const t of all) cnt[t] = (cnt[t] ?? 0) + 1;
  for (const [t, n] of Object.entries(cnt)) if (n > 4 && t !== "裏") add("データ", `${t}が${n}枚ある（4枚まで）`);
  return out;
}

let withIssue = 0;
const tally = {};
for (const q of questions) {
  const issues = check(q);
  if (!issues.length) continue;
  withIssue++;
  console.log(`${q.id} ${q.title}${q.needsReview ? "（要確認）" : ""}`);
  for (const i of issues) {
    console.log(`  [${i.kind}] ${i.msg}`);
    const key = i.msg.replace(/選択肢.*が手牌に無い/, "選択肢の牌が手牌に無い").replace(/自分の牌が\d+枚.*/, "自分の牌の枚数が合わない").replace(/^\S+が\d+枚ある.*/, "同じ牌が5枚以上");
    tally[key] = (tally[key] ?? 0) + 1;
  }
}
console.log(`\n${questions.length}問中 ${withIssue}問にずれ`);
for (const [k, n] of Object.entries(tally).sort((a, b) => b[1] - a[1])) console.log(`  ${n}問 ${k}`);
