# NEON FIST：紅蓮街 — PS2 画質アップデート 資料一式

| 順 | 文書 | 中身 | 読む人 |
| :--- | :--- | :--- | :--- |
| 1 | [`01_PROPOSAL.md`](01_PROPOSAL.md) | 企画書：何を、なぜ変えるか。「PS2 並み」の定義 | あなた・Claude Code |
| 2 | [`02_MOTION_REVIEW.md`](02_MOTION_REVIEW.md) | モーション見直し：今の問題と、新しいコマ割り | あなた・Claude Code |
| 3 | [`03_SPEC.md`](03_SPEC.md) | 設計書：描画・素材の取り込み・新機能の仕様 | Claude Code |
| 4 | [`04_GEMINI_GUIDE.md`](04_GEMINI_GUIDE.md) | Gemini 指示書：作り方・合格の基準・渡し方 | あなた |
| 5 | [`05_GEMINI_PROMPTS.md`](05_GEMINI_PROMPTS.md) | 全 118 枚のプロンプト（コピー用） | あなた → Gemini |
| 6 | [`06_PLAN.md`](06_PLAN.md) | 計画書：フェーズ、順番、確認する点、リスク | あなた・Claude Code |
| 7 | [`07_CLAUDE_CODE_INSTRUCTIONS.md`](07_CLAUDE_CODE_INSTRUCTIONS.md) | Claude Code に貼り付ける指示文（フェーズ別） | あなた → Claude Code |

- `ref/`：Gemini に添付する見本。キャラの参考画像、コマの枠、歩きと走りの棒人間
- `sheets.json`：素材の一覧（取り込みスクリプト用）。`05` とともに `scripts/ps2-prompts.py` が作る

## 最初にすること

1. Claude Code に `07` の「フェーズ2」を頼む（フェーズ0・1は済み）

今の進み具合と素材の状態は [`08_PROGRESS.md`](08_PROGRESS.md) にあります。
2. Gemini で `M01` を1枚だけ作り、画風がイメージどおりか確かめる
3. 気に入ったら第1便へ。違うと感じたら、量産する前に画風を直す（`04` の「画風を変えるとき」）
