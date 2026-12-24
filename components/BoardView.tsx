import { Question, PlayerInfo, Meld, DiscardItem } from "@/types/question";
import TileDisplay, { Rotation } from "./TileDisplay";
import HandDisplay from "./HandDisplay";

interface BoardViewProps {
  q: Question;
}

type Seat = "self" | "toimen" | "kamicha" | "shimocha";

// ─────────────────────────────────────
// 定数
// ─────────────────────────────────────
const MELD_TYPE: Record<string, string> = {
  chi: "チー", pon: "ポン", kan: "カン", ankan: "暗カン", kakan: "加カン",
};
const FROM_LABEL: Record<string, string> = {
  shimocha: "下", toimen: "対", kamicha: "上",
};

// 席ごとの牌回転角度
const SEAT_ROT: Record<Seat, Rotation> = {
  self:     0,
  toimen:   180,
  kamicha:  270,
  shimocha: 90,
};

// 上家・下家は縦レイアウト（手牌を flex-col、捨て牌を列方向に積む）
const SEAT_VERT: Record<Seat, boolean> = {
  self:     false,
  toimen:   false,
  kamicha:  true,
  shimocha: true,
};

// ─────────────────────────────────────
// ヘルパー
// ─────────────────────────────────────
function riichiTileIndex(p: PlayerInfo | undefined): number | undefined {
  if (!p?.riichi || !p.discards) return undefined;
  const declared = p.discards.findIndex((d) => d.riichiDeclaration);
  if (declared >= 0) return declared;
  const rev = [...p.discards].reverse().findIndex((d) => d.type === "tedashi");
  return rev >= 0 ? p.discards.length - 1 - rev : undefined;
}

/**
 * 席の風・役割を表示用に読む。
 * データの seat には「北」「東家」「親(対面に仮配置)」「北家(対面に仮配置)」「相手」などが入る。
 * 問題文の「親」「北家」などと盤面のラベルを一致させるため、席名（対面など）より優先して出す。
 */
export function seatInfo(
  p: PlayerInfo | undefined,
  seatLabel: string,
): { label: string; dealer: boolean } {
  const raw = (p?.seat ?? "").trim();
  if (!raw || raw === seatLabel || raw === "自分" || raw === "対面") {
    return { label: seatLabel, dealer: false };
  }
  const provisional = raw.includes("仮配置");
  const head = raw.replace(/[（(].*$/, "");
  const wind = head.match(/^(東|南|西|北)家?$/)?.[1];
  if (wind) {
    const label = provisional ? `${wind}家` : `${seatLabel}・${wind}家`;
    return { label, dealer: wind === "東" };
  }
  if (head === "親") return { label: provisional ? "親" : `${seatLabel}・親`, dealer: true };
  return { label: head, dealer: false };
}

function backTileCount(p: PlayerInfo | undefined): number {
  const meldTiles = (p?.melds ?? []).reduce((acc, m) => {
    return acc + (m.type === "kan" || m.type === "ankan" ? 4 : 3);
  }, 0);
  return Math.max(0, 13 - meldTiles);
}

// ─────────────────────────────────────
// 捨て牌
// ─────────────────────────────────────
interface DiscardsProps {
  discards: DiscardItem[];
  tileSize: number;
  maxTiles?: number;
  riichi?: boolean;
  riichiIndex?: number;
  rotation?: Rotation;
  /** true のとき縦配置（上家・下家）: chunk を横並び、chunk 内は縦積み */
  vertical?: boolean;
}

function Discards({
  discards, tileSize, maxTiles, riichi, riichiIndex, rotation = 0, vertical = false,
}: DiscardsProps) {
  if (!discards || discards.length === 0) return null;
  const tiles = maxTiles ? discards.slice(0, maxTiles) : discards;
  const CHUNK = 6;
  const chunks: DiscardItem[][] = [];
  for (let i = 0; i < tiles.length; i += CHUNK) chunks.push(tiles.slice(i, i + CHUNK));

  function renderTile(d: DiscardItem, globalIdx: number, key: number) {
    const isRiichi = riichi && riichiIndex !== undefined && globalIdx === riichiIndex;
    const isTsumogiri = d.type === "tsumogiri";
    return (
      <span
        key={key}
        className={`relative inline-block flex-shrink-0${isRiichi ? " ring-1 ring-red-400 rounded" : ""}`}
      >
        <TileDisplay tile={d.tile} tileSize={tileSize} dimmed={isTsumogiri} rotation={rotation} />
        {isTsumogiri && (
          <span
            className="absolute bottom-0.5 right-0.5 rounded-full bg-sky-400 pointer-events-none"
            style={{ width: 4, height: 4 }}
          />
        )}
      </span>
    );
  }

  if (vertical) {
    // 縦配置: chunk を横に並べ、各 chunk の中は縦に積む
    // 下家(rotation=90)は最新チャンクが中央寄りになるよう逆順で表示
    const displayChunks = rotation === 90 ? [...chunks].reverse() : chunks;
    return (
      <div className="flex flex-row gap-0.5">
        {displayChunks.map((chunk, ri) => {
          const origChunkIdx = rotation === 90 ? chunks.length - 1 - ri : ri;
          return (
            <div key={ri} className="flex flex-col gap-px">
              {chunk.map((d, ti) => renderTile(d, origChunkIdx * CHUNK + ti, ti))}
            </div>
          );
        })}
      </div>
    );
  }

  // 横配置: chunk を縦に積み、各 chunk の中は横に並べる
  return (
    <div className="flex flex-col gap-0.5">
      {chunks.map((chunk, ci) => (
        <div key={ci} className="flex flex-nowrap gap-px items-center">
          {chunk.map((d, ti) => renderTile(d, ci * CHUNK + ti, ti))}
        </div>
      ))}
    </div>
  );
}

// ─────────────────────────────────────
// 副露
// ─────────────────────────────────────
interface MeldsProps {
  melds: Meld[];
  tileSize: number;
  rotation?: Rotation;
  /** true のとき副露ブロックを縦積み（上家・下家） */
  vertical?: boolean;
}

function Melds({ melds, tileSize, rotation = 0, vertical = false }: MeldsProps) {
  if (!melds || melds.length === 0) return null;
  return (
    <div className={`flex ${vertical ? "flex-col" : "flex-wrap"} gap-1 mt-0.5`}>
      {melds.map((m, i) => (
        <span
          key={i}
          className="inline-flex flex-wrap items-center gap-px bg-green-900/60 border border-green-700 rounded px-1 py-0.5"
        >
          <span className="text-[9px] text-green-300 flex-shrink-0">
            {MELD_TYPE[m.type] ?? m.type}
            {m.from && (
              <span className="text-green-400 ml-0.5">
                ({FROM_LABEL[m.from] ?? m.from})
              </span>
            )}
          </span>
          {m.tiles.map((t, j) => (
            <TileDisplay
              key={j}
              tile={t}
              tileSize={tileSize}
              highlight={t === m.called}
              rotation={rotation}
            />
          ))}
        </span>
      ))}
    </div>
  );
}

/** 親（東家）の目印 */
function DealerBadge() {
  return (
    <span className="text-[8px] font-bold text-yellow-900 bg-yellow-300 rounded px-0.5" aria-label="親">
      親
    </span>
  );
}

// ─────────────────────────────────────
// 中央情報パネル
// ─────────────────────────────────────
function CenterPanel({ q }: { q: Question }) {
  const sit = q.situation ?? (q as unknown as Record<string, unknown>).board as typeof q.situation;
  const hasDora = (sit?.dora?.length ?? 0) > 0;
  const hasContent =
    !!(sit?.round?.bakaze || sit?.round?.kyoku) ||
    (sit?.round?.honba ?? 0) > 0 ||
    (sit?.round?.kyotaku ?? 0) > 0 ||
    hasDora ||
    !!sit?.turn ||
    !!sit?.scores;

  // 中央情報が無いときは背景付きの箱を出さない（空の緑矩形が卓中央に残るのを防ぐ）。
  // 左右の河が中央に寄れるよう、細い区切りだけを置く。
  if (!sit || !hasContent) return <div className="w-2 flex-shrink-0" />;

  return (
    <div className="w-20 flex-shrink-0 self-center flex flex-col items-center justify-center gap-1.5 bg-green-950/60 rounded-lg px-1 py-2 text-center">
      {(sit.round?.bakaze || sit.round?.kyoku) && (
        <div className="text-xs font-bold text-yellow-300 leading-tight">
          {sit.round.bakaze ?? ""}{sit.round.kyoku ?? ""}局
        </div>
      )}
      {(sit.round?.honba ?? 0) > 0 && (
        <div className="text-[10px] text-green-300">{sit.round!.honba}本場</div>
      )}
      {(sit.round?.kyotaku ?? 0) > 0 && (
        <div className="text-[10px] text-green-300">供託{sit.round!.kyotaku}</div>
      )}
      {!!sit.turn && (
        <div className="text-[10px] text-green-200">{sit.turn}巡目</div>
      )}
      {hasDora && (
        <div className="flex flex-col items-center gap-0.5">
          <div className="text-[9px] text-green-400">ドラ</div>
          <div className="flex flex-wrap justify-center gap-px">
            {sit.dora!.map((d, i) => (
              <TileDisplay key={i} tile={d} tileSize={16} />
            ))}
          </div>
        </div>
      )}
      {sit.scores && (
        <div className="flex flex-col items-start gap-0.5 text-[9px] text-green-300 mt-0.5">
          {(["self", "shimocha", "toimen", "kamicha"] as const).map((k) => {
            const v = sit.scores?.[k];
            if (v === undefined) return null;
            const lbl = { self: "自", shimocha: "下", toimen: "対", kamicha: "上" }[k];
            return (
              <div key={k} className="whitespace-nowrap">
                <span className="text-green-500">{lbl}:</span>
                <span className="text-green-200 font-medium ml-0.5">
                  {(v / 100).toFixed(0)}k
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────
// 他家ゾーン
// ─────────────────────────────────────
interface PlayerZoneProps {
  p: PlayerInfo | undefined;
  seat: Seat;
  label: string;
  tileSize?: number;
  maxTiles?: number;
  maxBackTiles?: number;
}

function PlayerZone({
  p,
  seat,
  label,
  tileSize = 15,
  maxTiles = 18,
  maxBackTiles = 13,
}: PlayerZoneProps) {
  const rotation  = SEAT_ROT[seat];
  const isVertical = SEAT_VERT[seat];

  const hasDis  = (p?.discards?.length ?? 0) > 0;
  const hasMeld = (p?.melds?.length    ?? 0) > 0;
  const hasHand = (p?.hand?.length     ?? 0) > 0;
  const riichi  = p?.riichi;
  const ri      = riichiTileIndex(p);
  const backCount = hasHand ? 0 : Math.min(maxBackTiles, backTileCount(p));
  const info = seatInfo(p, label);

  // 手牌コンテナ:
  //   self / toimen → flex-row（横並び）
  //   kamicha / shimocha → flex-col（縦積み）
  const handClass = isVertical
    ? "flex flex-col gap-px items-center"
    : "flex flex-row flex-wrap gap-px justify-center";

  return (
    <div className="flex flex-col items-center gap-0.5">
      {/* 手牌 or 裏牌 */}
      {(backCount > 0 || hasHand) && (
        <div className={handClass}>
          {hasHand
            ? p!.hand!.map((t, i) => (
                <TileDisplay key={i} tile={t} tileSize={tileSize} rotation={rotation} />
              ))
            : Array.from({ length: backCount }, (_, i) => (
                <TileDisplay key={i} tile="裏" faceDown tileSize={tileSize} rotation={rotation} />
              ))}
        </div>
      )}

      {/* ラベル + リーチ */}
      <div className="flex items-center gap-1">
        <span className="text-[9px] text-green-500">{info.label}</span>
        {info.dealer && <DealerBadge />}
        {riichi && (
          <span className="text-[8px] font-bold text-red-400 bg-red-950/60 border border-red-700 rounded px-0.5">
            R
          </span>
        )}
      </div>

      {/* 捨て牌 */}
      {hasDis && (
        <Discards
          discards={p!.discards!}
          tileSize={tileSize}
          maxTiles={maxTiles}
          riichi={riichi}
          riichiIndex={ri}
          rotation={rotation}
          vertical={isVertical}
        />
      )}

      {/* 副露 */}
      {hasMeld && (
        <Melds
          melds={p!.melds!}
          tileSize={tileSize}
          rotation={rotation}
          vertical={isVertical}
        />
      )}
    </div>
  );
}

// ─────────────────────────────────────
// メインコンポーネント
// ─────────────────────────────────────
export default function BoardView({ q }: BoardViewProps) {
  const sit = q.situation ?? (q as unknown as Record<string, unknown>).board as typeof q.situation;

  const selfPlayer  = sit?.players?.self;
  const toimen      = sit?.players?.toimen;
  const kamicha     = sit?.players?.kamicha;
  const shimocha    = sit?.players?.shimocha;

  const hasHand     = (selfPlayer?.hand?.length ?? 0) > 0;
  const hasSelfDis  = (selfPlayer?.discards?.length ?? 0) > 0;
  const hasSelfMeld = (selfPlayer?.melds?.length ?? 0) > 0;

  const playerHasTiles = (p: PlayerInfo | undefined) =>
    (p?.hand?.length ?? 0) > 0 || (p?.discards?.length ?? 0) > 0 || (p?.melds?.length ?? 0) > 0;

  // 手牌・捨て牌・副露のいずれかが入っているか（= 卓に描画する牌があるか）。
  const hasTiles =
    playerHasTiles(selfPlayer) || playerHasTiles(toimen) ||
    playerHasTiles(kamicha) || playerHasTiles(shimocha);

  // 中央情報（局・ドラ・点数）の有無。
  const hasCenter = !!sit?.round || (sit?.dora?.length ?? 0) > 0 || !!sit?.turn || !!sit?.scores;

  // 牌姿が未登録の問題は、空の卓ではなく「牌姿未登録（要確認）＋原本画像参照」を表示する。
  // （牌姿は推測で捏造しない方針。needsReview 問題の多くがこれに該当する）
  if (!hasTiles) {
    return (
      <div className="bg-green-800 rounded-xl border border-green-900 shadow-lg p-3 mb-4 select-none">
        {hasCenter && (
          <div className="flex justify-center mb-2">
            <CenterPanel q={q} />
          </div>
        )}
        <div className="rounded-lg border border-amber-500/50 bg-amber-950/40 px-3 py-2 text-center">
          <p className="text-[11px] font-bold text-amber-300">⚠ 牌姿データ未登録（要確認）</p>
          <p className="mt-1 text-[10px] leading-relaxed text-amber-200/90">
            この問題は手牌・捨て牌・鳴き牌が未入力です。設問文・選択肢・解説
            {hasCenter ? "と中央情報（局／ドラ／点数）" : ""}のみ表示しています。
          </p>
          {q.sourceImages && q.sourceImages.length > 0 && (
            <p className="mt-1 break-all text-[10px] text-amber-200/80">
              原本画像: {q.sourceImages.join(" / ")}
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-green-800 rounded-xl border border-green-900 shadow-lg p-2 mb-4 select-none">

      {/* ── 対面（上段）── 横並び・180度回転 */}
      <div className="flex justify-center mb-2 pb-1.5 border-b border-green-700/40">
        <PlayerZone
          p={toimen}
          seat="toimen"
          label="対面"
          tileSize={14}
          maxTiles={18}
          maxBackTiles={13}
        />
      </div>

      {/* ── 中段: 上家 ／ 中央情報 ／ 下家 ──
          左右の河を中央へ寄せる。flex-1 で端に押し広げず、内容幅のまま中央寄せ。 */}
      <div className="flex items-start justify-center gap-1 mb-1.5">

        {/* 上家（左）── 縦積み・90度回転 */}
        <PlayerZone
          p={kamicha}
          seat="kamicha"
          label="上家"
          tileSize={13}
          maxTiles={12}
          maxBackTiles={7}
        />

        {/* 中央パネル（情報が無ければ細い区切りのみ） */}
        <CenterPanel q={q} />

        {/* 下家（右）── 縦積み・270度回転 */}
        <PlayerZone
          p={shimocha}
          seat="shimocha"
          label="下家"
          tileSize={13}
          maxTiles={12}
          maxBackTiles={7}
        />
      </div>

      {/* ── 自分の河 ── */}
      {hasSelfDis && (
        <div className="border-t border-green-700/40 pt-1.5 mb-1.5">
          <div className="flex items-center gap-1 mb-0.5">
            <span className="text-[9px] text-green-500">自分の捨て牌</span>
            {selfPlayer?.riichi && (
              <span className="text-[8px] font-bold text-red-400 bg-red-950/60 border border-red-700 rounded px-0.5">
                リーチ
              </span>
            )}
          </div>
          <Discards
            discards={selfPlayer!.discards!}
            tileSize={18}
            riichi={selfPlayer?.riichi}
            riichiIndex={riichiTileIndex(selfPlayer)}
            rotation={0}
          />
        </div>
      )}

      {/* ── 自分の手牌エリア ── */}
      {(hasHand || hasSelfMeld) && (
        <div className="bg-green-900/60 rounded-lg p-2 border-t border-green-700/40">
          {(() => {
            const info = seatInfo(selfPlayer, "自分");
            return info.label !== "自分" || info.dealer ? (
              <div className="flex items-center gap-1 mb-1">
                <span className="text-[9px] text-green-500">{info.label}</span>
                {info.dealer && <DealerBadge />}
              </div>
            ) : null;
          })()}
          {hasHand && (
            <HandDisplay
              hand={selfPlayer!.hand!}
              tsumo={selfPlayer?.tsumo ?? undefined}
              hideLabel
            />
          )}
          {hasSelfMeld && (
            <div className="mt-1 flex items-center flex-wrap gap-1">
              <span className="text-[9px] text-green-500">副露</span>
              <Melds melds={selfPlayer!.melds!} tileSize={20} rotation={0} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
