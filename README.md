# NEON FIST：紅蓮街 HD 追加モーション＆SE素材パック

※初版の通常竜巻旋風脚（膝曲げ版）は除外済みです。

## 1. スプライトシート（sprites/ 全12シート）

1. `sprites/01_player_walk_4f.png`（横4コマ：1x4）
   - 左から：walk1（構え歩行） / walk2（中間踏み替え） / walk3（腕振り歩行） / walk4（中間踏み替え）
2. `sprites/02_player_weapon_attack_2x2.png`（2行x2列）
   - 上段（pipe 鉄パイプ）：左＝振りかぶり / 右＝横薙ぎスイング
   - 下段（bokken 木刀）：左＝上段振りかぶり / 右＝斜め袈裟斬り
3. `sprites/03_player_pipe_idle_walk_4f.png`（横4コマ：1x4）
   - 鉄パイプ所持：待機 / 歩行1 / 歩行中間 / 歩行2
4. `sprites/04_player_bokken_idle_walk_4f.png`（横4コマ：1x4）
   - 木刀所持：待機 / 歩行1 / 歩行中間 / 歩行2
5. `sprites/05_player_heal_items_3f.png`（横3コマ：1x3）
   - 左から：肉まん（nikuman） / ラーメン（ramen） / 回復完了（エフェクト付き）
6. `sprites/06_player_special_omni_rush_4f.png`（横4コマ：1x4）
   - 全方位百裂拳：気合溜め / 全方位ラッシュA / 全方位ラッシュB / 衝撃波フィニッシュ
7. `sprites/07_player_jump_tatsumaki_4f.png`（横4コマ：1x4）
   - 通常・竜巻旋風脚（参考画像準拠）：右向き（0°） / 正面（90°） / 左向き（180°） / 背面（270°）
8. `sprites/08_awaken_jump_tatsumaki_4f.png`（横4コマ：1x4）
   - 覚醒・炎の竜巻旋風脚：右向き（0°） / 正面（90°） / 左向き（180°） / 背面（270°）
9. `sprites/09_enemies_regular_walk_4x3.png`（4行x3列）
   - 行順：grunt / heavy / knife / speed（各行：踏み出し1 / 中間 / 踏み出し2）
10. `sprites/10_enemies_boss_walk_3x3.png`（3行x3列）
    - 行順：bancho / yojimbo / sosui（各行：踏み出し1 / 中間 / 踏み出し2）
11. `sprites/11_enemies_regular_down_getup_4x2.png`（4行x2列）
    - 行順：grunt / heavy / knife / speed（左列＝ダウン / 右列＝起き上がり）
12. `sprites/12_enemies_boss_down_getup_3x2.png`（3行x2列）
    - 行順：bancho / yojimbo / sosui（左列＝ダウン / 右列＝起き上がり）

## 2. SE素材（se/ 全3ファイル・44.1kHz 16-bit ステレオ WAV）

- `se/se_jump.wav`（約0.28秒）：ジャンプSE
- `se/se_awaken.wav`（約1.45秒）：覚醒発動SE
- `se/se_special_omni_rush.wav`（約1.55秒）：スペシャル技（全方位百裂拳）SE
