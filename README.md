# NEON FIST：紅蓮街 HD

横画面で遊ぶベルトスクロールアクション。ビルドすると、オフラインで動く単一の `dist/index.html` ができます。

```sh
npm install
npm run dev          # 開発サーバー
npm run build        # 型検査 → ビルド → 容量・外部参照の検査
npm run test:parity  # 現行版（reference/）と挙動・画面が一致するかの検証（要 Playwright）
```

| 場所 | 内容 |
| --- | --- |
| `src/engine/` | 描画、入力、音声、画面サイズ、端末設定 |
| `src/game/` | ルール、敵、ステージ、セーブ、場面、メニュー |
| `src/assets/` | 埋め込む素材。`bgm/`・`se/`・`voice/` に `bgm_stage.mp3` のような名前で置くと合成音の代わりに使われる |
| `reference/` | 移植元の現行版 |
| `docs/` | 企画書、設計書、実装指示書 |

開発ルールは `CLAUDE.md` を参照してください。
