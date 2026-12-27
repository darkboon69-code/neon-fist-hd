# Claude Code 向け実装指示書（『NEON FIST：紅蓮街 HD』新規リポジトリ版）

新しいリポジトリ（推奨名：`neon-fist-hd`）でゼロからViteプロジェクトを立ち上げ、添付の `neon_fist_brawler.html` を土台にHD化を進めるための実装指示書です。

---

## Part 1: リポジトリ直下 `CLAUDE.md` 記載ルール

以下の内容を新規リポジトリ直下の `CLAUDE.md` として作成してください（Phase 0 でClaude Codeに作成させてOKです）。

```markdown
# NEON FIST：紅蓮街 HD 開発ルール

## 絶対制約
1. **単一HTML出力の維持**: `vite-plugin-singlefile` により `dist/index.html` 1ファイルで完全オフライン動作させること。外部CDNや外部URL参照を一切追加しない。
2. **容量バジェット管理**: ビルド後の `dist/index.html` は目標 10MB 以下、最大 15MB 未満を維持すること。画像は WebP、音声はモノラル MP3 に圧縮してから埋め込む。
3. **既存仕様・セーブデータ互換**: `reference/neon_fist_brawler.html` に実装済みの全3ステージ、SURVIVAL、HARD、ガレージ強化、図鑑、実績10種、エンディング分岐、手動3スロット＋JSONセーブの仕様をすべて継承すること。
4. **iPhone 16e 横持ち60fps最適化**: `100dvh` 横画面固定、マルチタッチ仮想パッド、iOS Safari での `AudioContext` 起動およびメモリ消費に配慮すること。
5. **アセットフォールバック設計**: Gemini生成のHD画像・MP3ボイスがまだ `src/assets/` に存在しない場合でも、ビルドエラーにせず既存スプライトやプロシージャル演出で正常動作させること。

## 設計リファレンス
- 企画全体：`docs/PROPOSAL_NEON_FIST_HD.md`
- 詳細仕様：`docs/SPEC_NEON_FIST_HD.md`
- 現行版リファレンス：`reference/neon_fist_brawler.html`

## 開発・検証コマンド
- 開発サーバー：`npm run dev`
- アセット最適化：`npm run optimize-assets`（Phase 4で整備）
- 本番ビルド：`npm run build`（ビルド後に `dist/index.html` のファイルサイズを必ず確認する）
```

---

## Part 2: フェーズ別実装ロードマップ（新規リポジトリ立ち上げ対応）

### Phase 0: 新規リポジトリ初期構築＆既存ベース移植
- `docs/` に企画書・設計書、`reference/` に元の `neon_fist_brawler.html`、ルートに `CLAUDE.md` を配置。
- `Vite + TypeScript + vite-plugin-singlefile` のプロジェクトを初期構築（`package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`）。
- `reference/neon_fist_brawler.html` を解析し、既存のゲームロジック・全3ステージ・敵・ボス・ガレージ・図鑑・実績・セーブ/ロード・BGM/SE・仮想パッドを `src/` 以下へクリーンにモジュール分割して移植。
- `npm run build` で現行版と同等に動作する単一 `dist/index.html` が生成できることを確認してコミット。

### Phase 1: HD描画基盤＆PS3級ポストエフェクト刷新
- 論理座標 `320×180` を維持したまま、Canvas描画解像度を `960×540`（設定で `1280×720` 切替可）へ引き上げ、`imageSmoothingEnabled = true` に変更。
- 多層パララックス背景レンダラー（遠景・中景・濡れ路面反射・雨/蒸気パーティクル）を実装。
- 残像（アフターイメージ）、衝撃波リング、スラッシュ軌跡、ヒットストップ、カメラズーム＆シェイク、リムライト表現を追加。
- `src/assets/manifest.ts` とフォールバック付きHDスプライトローダーを実装。

### Phase 2: 主人公アクション拡張＆コンボシステム刷新
- 地上コンボを4段（ジャブ → ストレート → **ハイキック** → アッパー／前入力フィニッシュ）へ拡張。
- 空中アクションに**竜巻旋風脚**（空中前進・多段ヒット・回転演出）を実装し、既存ガレージ技「空中旋風」と統合。
- **壁バウンド＆追撃システム**（画面端跳ね返り・1コンボ1回制限）を実装。
- **見切り（ジャスト回避）＆カウンター**（敵攻撃直前のDASHでスロー演出＋背後回り込み＋次撃クリティカル）を実装。

### Phase 3: ド派手必殺技・覚醒モード（服破れ）・ボス演出
- 必殺技発動時の **暗転カットイン＋筆文字技名オーバーレイ＋紅蓮百裂乱舞** を実装。
- **闘気ゲージ（AURA）** と、MAX時に出現する **`AWAKE` ボタン**（PC：`E`/`Shift`）をHUD・仮想パッドへ追加。
- 覚醒発動時の **服破れパーティクル（布切れ物理落下）＋上半身裸スプライト切替＋紅蓮オーラ＋15秒間スーパーアーマー＆高速多段化＋覚醒奥義** を実装（ステージクリアまで上半身裸維持）。
- ボス・巨漢のHP50%以下での**衣装/アーマー破壊演出**および、ボス撃破・奥義トドメ時の**ドラマチックフィニッシュ（モノクロ＋紅蓮シルエット）** を実装。

### Phase 4: 北斗の拳風ボイスシステム＆アセット最適化パイプライン
- `VoiceManager`（優先度制御・連打クールダウン・iOS Safari事前デコード）を実装し、既存の「ボイス音量」スライダーと完全連動させる。
- 全11カテゴリのボイストリガー（通常攻撃ランダム、ハイキック、竜巻旋風脚、必殺技、覚醒咆哮、覚醒奥義、見切り、被弾、KO）＋布破れ合成SEを接続。
- `scripts/optimize-assets.mjs` を作成し、`assets_raw/` のPNG/WAVをWebP/MP3へ自動圧縮して `src/assets/` へ出力できるパイプラインを整備。

### Phase 5: Gemini生成アセット差し替え＆最終チューニング
- Geminiで生成した主人公（通常・覚醒）、カットイン、敵・ボス、背景、ボイス素材を `assets_raw/` へ投入し、最適化＆単一HTMLビルドを実行。
- `dist/index.html` のサイズ（15MB未満）、iPhone横持ち操作性、全ステージ通しプレイ、セーブ/ロードを検証して完了。

---

## Part 3: Claude Code への初回キックオフプロンプト（iPhone用コピペ）

新しいリポジトリ（例：`neon-fist-hd · main`）を選び、入力欄左下の `＋` ボタンから **`neon_fist_brawler.html`、`PROPOSAL_NEON_FIST_HD.md`、`SPEC_NEON_FIST_HD.md`、`CLAUDE_CODE_INSTRUCTIONS.md`** の4ファイルを添付した状態で、以下をそのまま送信してください。

```text
添付した4ファイルを読み込み、新しいリポジトリで『NEON FIST：紅蓮街 HD』の開発をスタートします。

まず Phase 0（新規リポジトリ初期構築＆既存ベース移植）を実行してください：
1. 添付ファイルを所定の位置へ配置する
   - `docs/PROPOSAL_NEON_FIST_HD.md`
   - `docs/SPEC_NEON_FIST_HD.md`
   - `docs/CLAUDE_CODE_INSTRUCTIONS.md`
   - `reference/neon_fist_brawler.html`
   - ルートに `CLAUDE.md`（指示書 Part 1 の内容を記載）
2. `Vite + TypeScript + vite-plugin-singlefile` のプロジェクトを初期構築し、`npm run build` で単一ファイル `dist/index.html` が出力される構成を作る。
3. `reference/neon_fist_brawler.html` の全機能（3ステージ、SURVIVAL、HARD、ガレージ、図鑑、実績、セーブ/ロード、BGM/SE、タッチ仮想パッド）を `src/` 以下へモジュール分割して移植し、ビルド通過と `dist/index.html` のファイルサイズを確認する。

Phase 0 が完了してビルド確認が取れたら、続けて Phase 1（HD描画基盤・960x540化・パララックス＆PS3級エフェクト）の実装計画を提示してください。
```

---

## Part 4: 完了時検証チェックリスト

- [ ] `npm run build` がエラーなく完了し、`dist/index.html` が単一ファイルとして **15MB未満** に収まっている
- [ ] `dist/index.html` をオフライン環境（iPhone Safari 横持ち）で開き、60fps前後で動作する
- [ ] 地上4段コンボ（ハイキック含む）・竜巻旋風脚・壁バウンド追撃・見切りカウンターがすべて発動する
- [ ] 闘気ゲージMAXで `AWAKE` ボタンが出現し、発動時にカットイン・服破れパーティクル・上半身裸モデル切替・覚醒奥義が動作する
- [ ] 覚醒終了後もステージクリアまで上半身裸状態が維持される
- [ ] 通常攻撃・ハイキック・竜巻旋風脚・必殺技・覚醒・奥義でボイスが音割れせず再生され、設定画面の「ボイス音量」で調整できる
- [ ] 既存の全3ステージ・SURVIVAL・HARD・ガレージ・図鑑・実績・セーブ/ロードが壊れていない
