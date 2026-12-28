# NEON FIST：紅蓮街 HD

横画面で遊ぶベルトスクロールアクション。ビルドすると、オフラインで動く単一の `dist/index.html` ができ、GitHub Pages 公開用にリポジトリ直下の `index.html` へもコピーされます。

```sh
npm install
npm run dev          # 開発サーバー
npm run build        # 型検査 → ビルド → 容量・外部参照の検査
npm run build:assets # assets/ の画像と音声を加工（要 Python 3・Pillow・numpy・ffmpeg）
npm run test:moves   # 新しい技・覚醒・操作・音声の検査（要 Playwright）
npm run test:parity  # 現行版（reference/）と挙動が一致するかの検証（要 Playwright）
```

| 操作 | キー |
| --- | --- |
| 移動 | 矢印 / `WASD` |
| 攻撃・ジャンプ・必殺技 | `Z` `J`・`X` `K` `Space`・`C` `L` |
| ダッシュ | 移動しながら `Shift`、または方向キー 2 度押し |
| 覚醒（ゲージ 100%） | `E`、または止まって `Shift` |
| ポーズ | `P` |

| 場所 | 内容 |
| --- | --- |
| `assets/` | 生成された元のスプライトシートと WAV（追加分は `sprites/` と `se/`、中身の説明は `README_motion_se_pack.md`） |
| `scripts/` | 素材の加工と検査 |
| `src/engine/` | 描画、入力、音声、画面サイズ、端末設定 |
| `src/game/` | ルール、敵、ステージ、セーブ、場面、メニュー |
| `src/assets/` | 埋め込む素材。`bgm/`・`se/`・`voice/` に `bgm_stage.mp3` のような名前で置くと合成音の代わりに使われる |
| `src/assets/hd/` | HD 画像。スプライトは `npm run build:assets` の出力、背景は手で置く（`docs/SPEC_NEON_FIST_HD.md` 1.4） |
| `reference/` | 移植元の現行版 |
| `docs/` | 企画書、設計書、実装指示書 |

開発ルールは `CLAUDE.md` を参照してください。
