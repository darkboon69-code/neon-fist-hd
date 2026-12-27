# 引き継ぎメモ（覚醒アップデート・作業途中）

作業ブランチ: `claude/bold-euler-6olgvh`（`main` には未反映。PR は依頼があるまで作らない）
依頼内容: `docs/SPEC_AWAKENING_UPDATE.md` の実装指示書どおりに実装し、最後に Step 3 のチェック結果を報告する。
このメモは作業が終わったら削除する。

## できていること
- Step 1: `scripts/build_single_html.py`（素材 `assets/` → `src/assets/hd/`・`src/assets/voice/`）。48 コマの透過とボイス 6 本の切り分け。透過は目視で確認済み。
- Step 2: ゲーム本体。4 段コンボ、竜巻旋風脚、百裂拳／超必殺技、覚醒、ボイスの優先度、カットイン、HUD、覚醒ボタン。
  - コマの割り当ては `src/game/render/looks.ts`、カットインは `render/cutin.ts`、数値は `config.ts` の `PLAYER_MOVES` / `AURA` / `AWAKEN`。
- `npm run build` は `dist/index.html` を作り、GitHub Pages 用にリポジトリ直下の `index.html` へコピーする（約 1.5MB）。
  - 直下の `index.html` は生成物。Vite の入口は `src/index.html` に移した。

## 検査の状況
- `npm run test:moves`（新しい技・覚醒・キーボード・タッチ・音声）: 26 項目すべて OK。
- `npm run test:parity`（現行版との進行比較。`classicRules` で動かす）: 10 シナリオ中、最初の 4 つ（STAGE 1 ×2、STAGE 2 ×2）が OK。**残り 6 つは途中で中断したため未確認。**
- 主人公・敵・ボスの全状態の絵は一覧で確認済み。ただし、その後に直した「敵・ボス・覚醒中の主人公の倒れ姿」（`looks.ts` の `*LYING`）は**見た目を未確認**。
  - 一覧の作り方: `node scripts/preview-poses.mjs "$(npm root -g)" <出力フォルダ>`

## 残り
1. `npm run test:parity` を最後まで通す。
2. 倒れ姿、カットイン、超必殺技、覚醒の瞬間、燃える画面端、HUD を、実際のゲーム画面で目視確認する（どれもプレイ中の画面では未確認）。
3. 敵・ボスの動作を全ステージで確認する。画像が欠けた・壊れたときに旧スプライトへ戻ることも確認する（読み込み処理を書き換えたため再確認が必要）。
4. 描画負荷の確認（覚醒中と超必殺技中）。
5. 文書の更新: README、CLAUDE.md（コマンド・フォルダ）、`docs/SPEC_NEON_FIST_HD.md`（1.4 の画像の命名規則を cells.json 方式へ、`assets_raw` → `assets`）。
6. Step 3 の結果を報告し、`index.html` を渡す。

## 報告で触れること
- 上着ありのハイキックの絵が素材にないため、飛び蹴りの絵を傾けて代用している。`assets/player_normal_highkick.(png|jpg)`（白背景・右向き・正方形）を足して `npm run build:assets` を実行すれば差し替わる。
- 覚醒が終わると上着ありに戻る（新仕様の「覚醒中」に合わせた。旧仕様の「脱いだまま」とは異なる）。
- `Shift` は移動中ならダッシュ、止まっていれば覚醒。`E` は常に覚醒。
- 超必殺技は HP を使わず、覚醒時間を 5 秒使う。空中の SP は従来の回転技のまま。
- 素材の絵に合わせ、ボスの呼び名を「番長」「用心棒」に変えた。
- 旧仕様の壁バウンド・見切りカウンター・ボスの衣装破壊は新仕様にないため対象外。
- 未確認: iPhone 実機の動作と 60fps、音の聞こえ方（波形だけ確認）。

## 注意
- 描画・演出では `Math.random` を使わない（`render/random.ts` を使う）。
- 整形は prettier（singleQuote、printWidth 120）。
