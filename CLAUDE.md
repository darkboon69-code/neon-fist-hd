# NEON FIST：紅蓮街 HD 開発ルール

## 絶対制約
1. **単一HTML出力の維持**: `vite-plugin-singlefile` により `dist/index.html` 1ファイルで完全オフライン動作させること。外部CDNや外部URL参照を一切追加しない。
2. **容量バジェット管理**: ビルド後の `dist/index.html` は目標 12MB 以下、最大 15MB 未満を維持すること。画像は WebP、音声はモノラル MP3 に圧縮してから埋め込む。
3. **既存仕様・セーブデータ互換**: `reference/neon_fist_brawler.html` に実装済みの全3ステージ、SURVIVAL、HARD、ガレージ強化、図鑑、実績10種、エンディング分岐、手動3スロット＋JSONセーブの仕様をすべて継承すること。
4. **iPhone 16e 横持ち60fps最適化**: `100dvh` 横画面固定、マルチタッチ仮想パッド、iOS Safari での `AudioContext` 起動およびメモリ消費に配慮すること。
5. **アセットフォールバック設計**: Gemini生成のHD画像・MP3ボイスがまだ `src/assets/` に存在しない場合でも、ビルドエラーにせず既存スプライトやプロシージャル演出で正常動作させること。

## 設計リファレンス
- **PS2 画質アップデート（進行中）**：`docs/ps2/README.md`。モーション・素材・描画・追加技は `docs/ps2/02_MOTION_REVIEW.md` と `03_SPEC.md` を最優先する。`05_GEMINI_PROMPTS.md` と `sheets.json` は `scripts/ps2-prompts.py` の生成物なので直接編集しない
- 企画全体：`docs/PROPOSAL_NEON_FIST_HD.md`
- 新しい技・覚醒・ボイス・素材：`docs/SPEC_AWAKENING_UPDATE.md`（下の詳細仕様と食い違うときはこちらを優先する）
- 追加モーション・SE・覚醒の強化：`docs/SPEC_MOTION_SE_UPDATE.md`（上の仕様と食い違うときはこちらを優先する。末尾に実装時の判断を記録）
- 詳細仕様：`docs/SPEC_NEON_FIST_HD.md`
- 現行版リファレンス：`reference/neon_fist_brawler.html`
- 主人公の外見の正本：`reference/char_player_stand.png`（HDスプライト・カットイン生成時は必ず参照画像に指定。詳細は設計書 3.0 と 6）

## 開発・検証コマンド
- 開発サーバー：`npm run dev`
- 素材の加工：`npm run build:assets`（`assets/` のシートと WAV → `src/assets/hd/`・`src/assets/voice/`・`src/assets/se/`。Python 3・Pillow・numpy・ffmpeg が必要。加工結果もコミットする）
- 本番ビルド：`npm run build`（ビルド後に `dist/index.html` のファイルサイズを必ず確認する）
  - 直下の `index.html` は `dist/index.html` の写し（GitHub Pages 公開用の生成物）。直接編集しない。Vite の入口は `src/index.html`
- 新しい技・覚醒・操作・音声の検査：`npm run test:moves`
- 現行版との挙動比較：`npm run test:parity`（ゲームの進行だけを比べる。新版は `classicRules` で現行版の技に戻して動かす。描画・演出のコードでは `Math.random` を使わないこと）

## フォルダ
- `assets/`：生成された元のシートと WAV。透過済みの追加シートは `assets/sprites/`、効果音は `assets/se/`
- `src/assets/hd/`・`src/assets/voice/`・`src/assets/se/`：`npm run build:assets` の出力（`hd/bg/` と `player_portrait.webp` は対象外）
- `src/game/render/looks.ts`：キャラクターの状態と HD コマの対応
- `src/game/render/canal.ts`・`station.ts`・`park.ts`：STAGE 1（夜の小樽運河）・2（雨の小樽駅前）・3（夜明け前の札幌大通公園）の背景。SURVIVAL の屋上は `themes.ts`、共通の道具は `paint.ts`。見た目は `node scripts/preview-stage.mjs <出力先> [ステージ番号]` で撮影して確認する
- `src/game/render/titleArt.ts`：タイトル・拠点・結果画面の絵（奥へ伸びる夜の小樽運河と主人公の立ち絵）
- `src/game/config.ts`：技・闘気ゲージ・覚醒の数値
