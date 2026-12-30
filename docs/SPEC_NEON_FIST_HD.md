# 『NEON FIST：紅蓮街 HD』技術・ゲーム設計書（SPEC.md）

> 新しい技・覚醒・ボイス・スプライトは `docs/SPEC_AWAKENING_UPDATE.md` の仕様で実装済み。3.1〜3.2、4、5 の数値やファイル名が食い違うときは、そちらを優先する。3.3 の壁バウンド、見切りカウンター、4.3 の衣装破壊は未実装。

## 1. アーキテクチャと新規リポジトリ・HTML単体ビルド設計

### 1.1 リポジトリ・ビルド構成
- **新規リポジトリ（推奨名）**: `darkboon69-code/neon-fist-hd`（※別名で作成した場合は適宜読み替え）
- **移植元リファレンス**: `reference/neon_fist_brawler.html`（現行『NEON FIST：紅蓮街』単一HTML版）
- **フレームワーク**: Vite + TypeScript + `vite-plugin-singlefile`
- **出力**: `dist/index.html`（外部通信不要・完全オフライン動作する単一HTMLファイル）
- **推奨ディレクトリ構成**:
  - `CLAUDE.md` — Claude Code 開発ルール
  - `docs/PROPOSAL_NEON_FIST_HD.md` — 企画書
  - `docs/SPEC_NEON_FIST_HD.md` — 本設計書
  - `reference/neon_fist_brawler.html` — 現行版リファレンス（移植元）
  - `reference/char_player_stand.png` — 主人公の外見の正本（Gemini生成時の必須参照画像）
  - `assets/` — Gemini生成の元素材（スプライトシート JPEG / WAV）置き場
  - `scripts/build_single_html.py` — シートの切り分け・透過・WebP 化、音声の MP3 化
  - `src/assets/` — 圧縮済み埋め込み用アセット＋`manifest.ts`
  - `src/engine/` — 描画・カメラ・エフェクト・音声・入力モジュール
  - `src/game/` — プレイヤー・敵・ステージ・覚醒・セーブ・UIモジュール
- **既存機能の完全継承**: 全3ステージ（小樽運河／小樽駅前／札幌 大通公園）、SURVIVALモード、HARDモード、ガレージ強化（HP/ATK/SP Lv1〜5・スキル解放）、図鑑（Codex）、実績10種、ランク評価（S/A/B/C）、通常・隠しエンディング、オートセーブ＋手動3スロット＋JSON入出力。

### 1.2 単一HTML容量バジェット（上限 60MB / 目標 50MB 以下。2026-12-30 に変更）

| アセット種別 | 形式・圧縮設定 | 目安サイズ（Base64化後） | 備考 |
| :--- | :--- | :--- | :--- |
| 主人公スプライト（通常＋覚醒） | WebP q=82（スプライトシート×2） | 約 1.6 MB | 1コマ `256×256`、20フレーム |
| カットイン画像（必殺・覚醒・奥義） | WebP q=85（`640×240` ×3枚） | 約 0.4 MB | 横帯カットイン演出用 |
| 敵キャラ（雑魚4種＋ボス3体） | WebP q=80（スプライトシート×7） | 約 3.5 MB | 未配置時は自動フォールバック |
| ステージ背景（3ステージ×3層） | WebP q=78（`960×540` 基準） | 約 2.2 MB | 遠景・中景・路面のパララックス |
| ボイス音声（約15ファイル） | MP3 Mono 24kHz 48〜64kbps | 約 0.35 MB | 1クリップ 0.5〜2.5秒 |
| コード・UI・SE・既存セーブ互換 | JS/CSS/Web Audio | 約 0.45 MB | チップチューンBGMは継続使用 |
| **合計見込み** | — | **約 8.5 MB** | **iPhone Safari 快適ライン内** |

### 1.3 アセット最適化パイプライン（ビルド前処理）
- `assets/` にスプライトシート（白背景）と WAV を置き、`npm run build:assets`（`scripts/build_single_html.py`）で変換する。
  - 画像：グリッド分割 → 白背景の透過 → 足元の基準点の計算 → WebP 化。結果は `src/assets/hd/<組>/<コマ名>.webp` と `src/assets/hd/cells.json`。
  - 音声：使う区間の切り出し → 音量の統一 → モノラル MP3 化。結果は `src/assets/voice/`。
- `src/assets/manifest.ts` が `cells.json` を読み、全コマを埋め込む。

---

### 1.4 HD画像の配置（`src/assets/manifest.ts`）

| 種類 | 用意のしかた |
| --- | --- |
| キャラクター | `assets/` のシートを差し替えて `npm run build:assets`。シートの並び・コマ名・向き・拡大率は `scripts/build_single_html.py` の `SHEETS` に書く |
| 1 コマだけの追加 | `EXTRAS` に登録した名前で `assets/` に置く（白背景・右向き・正方形）。現在は `player_normal_highkick.(png / jpg)` の 1 件 |
| 背景 | `src/assets/hd/bg/<canal / station / park / rooftop>_<far / mid / ground>.webp` を直接置く。16:9 で、`mid` と `ground` は透過。地面の始まりは高さの57%。左右反転しながら横に並ぶ。未配置・破損の層はコードで描く |
| 拠点の立ち絵 | `src/assets/hd/player_portrait.webp`（`reference/char_player_stand.png` の切り抜き。配置済み） |

`cells.json` の 1 項目は、`"<組>/<コマ名>": { "ax", "ay", "density" }`。`ax`・`ay` は足元の基準点（画像のピクセル）、`density` は論理座標 1 あたりのピクセル数。

コマは組ごとに扱い、1 枚でも欠けるか壊れていれば、その組のキャラクター全体を既存スプライトで描く。

- 主人公 `player`: `idle1 walk1 walk3 dash jab straight upper jumpKick specialRush grab hurt down`（任意で `highKick`）
- 覚醒中 `awaken`: `awakenTransform awakenIdle awakenWalk awakenDash highKick awakenJab awakenStraight awakenUpper awakenTornadoKick awakenSuperFinisher awakenHurt awakenVictory`
- 雑魚 `grunt knife heavy speed`: `idle attack hurt`
- ボス `bancho yojimbo sosui`: `idle attack special hurt`

状態とコマの対応は `src/game/render/looks.ts` にある。足りない動き（歩き・溜め・倒れ）は、傾きと伸び縮みで補う。

---

## 2. 描画エンジン＆PS3級HD 2D演出仕様

### 2.1 解像度と座標系
- **論理ゲーム空間（当たり判定・移動座標）**: 既存の `320×180` 座標系（ステージ長 `1440 / 1560 / 1720`）を**内部ロジック座標として維持**する。
- **描画解像度（Canvas実ピクセル）**: **`960×540`（内部座標の3倍スケール）** を標準採用（設定画面の画質オプション「標準 / 高画質」で `1280×720` の4倍スケールにも切替可能）。
- **Canvas設定**:
  - `image-rendering: auto`（`pixelated` を廃止）
  - `ctx.imageSmoothingEnabled = true`
  - `ctx.imageSmoothingQuality = 'high'`
  - これにより、既存の当たり判定・ステージ長・敵配置・ウェーブ設定を壊さず、描画だけを3倍〜4倍のHD 2Dモデルへ引き上げられる。

### 2.2 レイヤー描画パイプライン（毎フレーム）
1. **Layer 0（遠景）**: パララックス率 `0.2`（夜空・高層ビル群・月/ネオン光）
2. **Layer 1（中景）**: パララックス率 `0.5`（対岸の倉庫・駅舎・公園の木立と噴水）
3. **Layer 2（地面・反射）**: パララックス率 `1.0`（アスファルト＋ネオン色の濡れ反射グラデーション）
4. **Layer 3（影・環境光）**: キャラ足元の柔らかい楕円ドロップシャドウ＋オーラ床反射
5. **Layer 4（Yソート実体）**: ドラム缶・木箱・アイテム・敵・主人公・残像（`y` 座標昇順で描画）
6. **Layer 5（前景パーティクル）**: 雨粒・蒸気・破れた服の布切れ・火花・衝撃波リング・スラッシュ軌跡
7. **Layer 6（ポストエフェクト）**:
   - 必殺技・覚醒時の背景暗転オーバーレイ（`rgba(5, 0, 15, 0.65)`）
   - ドラマチックフィニッシュ時のモノクロ＋紅蓮シルエット（`globalCompositeOperation` 活用）
   - カメラズーム（`1.0`〜`1.18`）＆マイクロシェイク＆ヒットストップ
8. **Layer 7（カットイン＆HUD）**: 劇画調顔カットイン、筆文字技名、体力/闘気ゲージ、コンボ数。

---

## 3. 主人公アクション＆フレーム設計

### 3.0 主人公の外見仕様（正本：`reference/char_player_stand.png`）
主人公は参照画像の人物をそのまま維持します。全フレーム・カットインで、下表から外れる顔・髪型・服装にしないこと。

| 部位 | 通常時 | 覚醒時（上半身裸） |
| :--- | :--- | :--- |
| 顔 | 60代前後の日本人老拳士。皺のある精悍な顔立ち、太く濃いグレーの眉 | **変更なし** |
| 髪型 | 広い額（後退した生え際）、側頭部〜後頭部に短い白髪・グレー髪 | **変更なし** |
| 上半身 | 赤×ベージュのチェック柄ジップアップジャケット（リブ襟・リブ袖）、濃グレーのインナー | ジャケット（とインナー）が弾け飛び、傷跡のある鍛え抜かれた筋肉質の裸身＋紅蓮オーラ |
| 下半身 | グレーのスウェットパンツ（裾リブ） | **変更なし** |
| 靴 | 白ソールの黒スニーカー | **変更なし** |

### 3.1 スプライトフレーム一覧（Gemini生成ターゲット）
現行12フレームから **20フレーム（通常衣装20枚＋覚醒上半身裸20枚）** へ拡張します。1コマ推奨サイズ：`256×256`（透過背景・右向き統一・足元基準線固定）。

| No | フレーム名 | 用途 | 備考 |
| :--- | :--- | :--- | :--- |
| 01–02 | `idle1`, `idle2` | 待機呼吸モーション | 2コマ交互＋微細な上下揺れ |
| 03–06 | `walk1`〜`walk4` | 歩行サイクル | 現行2コマ→4コマで滑らか化 |
| 07 | `dash` | ダッシュ・見切り回避 | 残像エフェクト付与 |
| 08 | `jab` | 地上コンボ1段目 | 左ジャブ |
| 09 | `straight` | 地上コンボ2段目 | 右ストレート |
| 10 | `highKick` | **地上コンボ3段目（新規）** | 高い回し蹴り＋脚軌跡 |
| 11 | `upper` | 地上コンボ4段目（打ち上げ） | アッパーカット |
| 12 | `finisher` | **地上コンボ4段目分岐（新規）** | 前入力時の吹き飛ばし掌底/蹴り |
| 13 | `jumpKick` | 通常ジャンプ攻撃 | 飛び蹴り |
| 14–15 | `tatsumaki1`, `tatsumaki2` | **竜巻旋風脚（新規）** | 空中回転蹴り（左右反転交互で高速回転表現） |
| 16 | `specialRush` | **必殺技・連打（新規）** | 百裂拳/高速乱舞ポーズ（高速振動＋残像） |
| 17 | `specialFinish` | **必殺技・決め（新規）** | 紅蓮衝撃波フィニッシュ |
| 18 | `awakeBurst` | **覚醒発動ポーズ（新規）** | 拳を握り天を仰ぐ咆哮（布切れパーティクル発生） |
| 19 | `grab` | 掴み・膝蹴り・投げ | 既存流用＋HD化 |
| 20 | `hurt`, `down` | 被弾・ダウン（2コマ分割可） | 起き上がり蹴りは `highKick` 流用可 |

### 3.2 新アクション詳細パラメータ（論理座標基準）

| 技名 | 入力条件 | ヒット数 | 威力倍率 | 特徴・演出 |
| :--- | :--- | :--- | :--- | :--- |
| ハイキック | コンボ3段目（`ATK`×3） | 1 | `1.35x` | リーチ+18、ネオン弧軌跡、壁バウンド誘発（強） |
| 竜巻旋風脚 | 空中 `SP`（または空中 `下+ATK`） | 最大4 | `0.55x`×4 | 前進速度 `2.6`、滞空時間延長、風圧リング＋残像 |
| 紅蓮百裂乱舞（通常SP） | 地上 `SP`（HP12%消費・無敵） | 6＋締1 | 合計 `3.2x` | 0.35秒暗転カットイン＋高速連打＋衝撃波吹き飛ばし |
| 紅蓮極星拳（覚醒奥義） | 覚醒中に `SP`（HP消費なし・覚醒時間-5秒） | 10＋締1 | 合計 `5.5x` | 0.5秒超カットイン＋画面横断紅蓮波＋確定ドラマチック演出対象 |
| 見切りカウンター | 敵攻撃直前（0.18秒以内）に `DASH` | — | 次撃 `1.8x` | 0.4秒スロー＋背後瞬間移動＋闘気ゲージ+15% |

### 3.3 壁バウンド＆追撃仕様
- ハイキック、フィニッシュ吹き飛ばし、投げで吹っ飛んだ敵が画面左右端（カメラ境界から `12px` 以内）に到達した場合、**壁バウンド（1コンボにつき敵1体あたり1回まで）** が発生。
- バウンドした敵は内側へ山なりに跳ね返り（浮き状態 `0.65秒`）、空中で竜巻旋風脚やアッパーによる追撃がヒットする。

---

## 4. 覚醒モード設計

### 4.1 闘気ゲージ（`aura`：0〜100）
- 敵撃破：`+12`（ボス形態撃破時は `+35`）
- コンボヒット：`+1.5`／ヒット
- 見切り成功：`+15`
- 被弾：`+6`（ピンチ時の逆転救済）

### 4.2 状態遷移と服破れ演出
- `aura >= 100` で覚醒可能フラグ `canAwaken = true` となり、タッチUIの右上（またはSPボタン横）に発光する **`AWAKE` ボタン** が出現（キーボード：`E` または `Shift`）。
- 発動時シーケンス：
  1. `hitStop = 30f`（0.5秒）、背景暗転、カットイン表示（`cutin_awake.webp`）。
  2. `voice_awake`（咆哮）＋ `se_cloth_rip`（布が裂ける合成SE）を再生。
  3. 胸元〜肩付近から **18〜24個のジャケット布切れパーティクル**（物理回転・重力落下）を生成。色はジャケットに合わせた赤×ベージュ系のチェック柄とする。
  4. `player.shirtless = true`、`player.awakened = true`、`player.awakeTimer = 15.0`（秒）へ移行。
  5. 主人公の描画シートを `player_normal` から `player_awake`（上半身裸。顔・髪型・グレーのスウェットパンツ・黒スニーカーは通常時と同一）へ切替＋背後に揺らめく紅蓮オーラを描画。
- 覚醒終了時（`awakeTimer <= 0`）：
  - オーラと強化ステータス（ATK `1.4x`、SPD `1.2x`、スーパーアーマー）は解除されるが、**`player.shirtless = true` はステージクリアまで維持**される。

### 4.3 ボス＆巨漢の衣装・アーマー破壊
- 対象：`heavy`（巨漢）、`bancho`（番長）、`yojimbo`（用心棒）、`sosui`（組織の総帥）。
- HPが50%未満になった瞬間（初回のみ）、ミニヒットストップ＋防具/コート片パーティクル放出＋怒りオーラ点灯＋攻撃頻度 `1.2x` に変化。

---

## 5. 北斗の拳風ボイス＆サウンド設計

既存のWeb Audio APIボイス系統（`voice` ゲインノード・設定画面スライダー）を拡張し、優先度制御付きボイス再生マネージャ `VoiceManager` を実装します。

### 5.1 ボイスファイル一覧（`src/assets/voice/`）

| キー名 | ファイル名 | 優先度 | 用途 |
| :--- | :--- | :--- | :--- |
| `atk1` | `voice_atk1.mp3` | 1（低） | 通常攻撃1（「あたぁ！」） |
| `atk2` | `voice_atk2.mp3` | 1（低） | 通常攻撃2（「ほわちゃ！」） |
| `atk3` | `voice_atk3.mp3` | 1（低） | 通常攻撃3（「せいやっ！」） |
| `heavy` | `voice_heavy.mp3` | 2（中） | ハイキック・アッパー・フィニッシュ（「ほわたぁっ！」） |
| `tatsumaki` | `voice_tatsumaki.mp3` | 2（中） | 竜巻旋風脚（「どぅりゃあああ！」） |
| `special` | `voice_special.mp3` | 4（高） | 通常必殺技（「あたたたたた…ほわたぁぁぁ！！」 ※既存フック互換） |
| `awake` | `voice_awake.mp3` | 5（最高） | 覚醒発動の咆哮（「うおおおおおお！！」） |
| `ultimate` | `voice_ultimate.mp3` | 5（最高） | 覚醒奥義（「紅蓮極星拳…終わりだぁぁぁ！！」 ） |
| `dodge` | `voice_dodge.mp3` | 2（中） | 見切り成功（「見切った！」「甘いっ！」） |
| `hurt` | `voice_hurt.mp3` | 2（中） | 被弾時（「ぐっ！」） |
| `ko` | `voice_ko.mp3` | 3（中高） | ボス撃破・ステージクリア（既存フック互換） |

### 5.2 再生制御ルール
- **排他・優先度制御**: 現在再生中のボイスより優先度が高いボイスのみ割り込み再生し、同じ優先度以下の連打では最低 `180ms` のクールダウンを設けて音割れ・多重再生を防ぐ。
- **未配置フォールバック**: MP3が未配置のキーはエラーを出さず、既存の合成SEのみで自然動作する。設定画面の「ボイス音量」表示は、1つでもボイス音源がロードされていれば `（音源なし）` 表記を自動解除する。
- **iOS Safari対策**: 最初のユーザー操作（タッチ/クリック）で `AudioContext.resume()` と同時に全MP3の `decodeAudioData` を非同期デコードし、プレイ中の遅延をゼロにする。

---

## 6. Gemini生成アセット制作ガイドライン

今後Geminiでアクション絵・背景・音声を生成する際は、以下の統一仕様で素材を揃えることでClaude Code側の組み込みがスムーズになります。

- **参照画像ルール（必須）**: 主人公のHD 2Dスプライトとカットインを生成するときは、毎回必ず `reference/char_player_stand.png` を参照画像として添付・指定する。外見は 3.0 の表に従う。
  - 参照画像から引き継ぐのは**人物の外見だけ**。ドット絵の質感とグレーの背景は引き継がない（パンツがグレーのため、グレー背景のままでは切り抜けない）。
- **キャラクタースプライト共通プロンプト指針（全キャラ）**:
  - スタイル統一：`PlayStation 3 era high-definition 2D fighting game sprite art, thick painterly anime cel-shading with dramatic Hokuto no Ken style sharp ink lines, vibrant neon rim lighting, clean solid magenta (#FF00FF) or transparent background, side-scrolling beat em up view facing right, full body visible, consistent proportions`
- **主人公・通常時**（共通プロンプトに追加）：
  - `Use the attached reference image (char_player_stand.png) as the exact character design; keep the same face, hairstyle, body proportions and outfit. Japanese martial artist man in his 60s, broad forehead with receding hairline, short white-gray hair on the sides and back of the head, thick dark gray eyebrows, weathered wrinkled stern face, red and beige plaid zip-up jacket with ribbed collar and ribbed cuffs over a dark gray inner shirt, gray sweatpants with ribbed ankle cuffs, black sneakers with white soles. Do not copy the pixel-art style or the gray background of the reference.`
- **主人公・覚醒時**（共通プロンプトに追加）：
  - `Use the attached reference image (char_player_stand.png) as the exact character design; keep the same face, hairstyle, gray sweatpants with ribbed ankle cuffs and black sneakers with white soles completely unchanged. Only the red and beige plaid jacket and inner shirt are gone: bare muscular torso of a well-trained 60s fighter with battle scars, glowing crimson fighting aura. Do not copy the pixel-art style or the gray background of the reference.`
  - 覚醒発動ポーズ（`awakeBurst`）のみ追加：`torn scraps of the red and beige plaid jacket bursting outward`
- **カットイン画像**: 横長（`16:9` または `8:3`）、劇画調の顔アップ、右向き視線、紅蓮の集中線背景。通常必殺技はジャケット着用、覚醒・覚醒奥義は上半身裸で、上記の主人公プロンプトと参照画像を必ず併用する。
- **ステージ背景**: 横長 `16:9`、夜の小樽運河（石畳の散策路・ガス灯・対岸の石造倉庫）／雨の夜の小樽駅前（煉瓦の駅舎・バスのりば・タクシー）／夜明け前の札幌大通公園（テレビ塔・噴水・花壇）／SURVIVAL は赤い月の高層ビル屋上。
