#!/usr/bin/env python3
"""PS2 画質アップデートの素材一覧から、Gemini 用プロンプト集と取り込み用の表を作る。

  python3 scripts/ps2-prompts.py

出力: docs/ps2/05_GEMINI_PROMPTS.md（1 枚ずつコピーして使う）、docs/ps2/sheets.json（取り込みスクリプト用）
画風を変えるときは STYLE を書き換えて実行し直す。
"""
import json
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "docs/ps2"

STYLE = """【画風】2000年代前半の家庭用ゲーム機（PlayStation 2 世代）の、プリレンダ3DCG風。
・立体のCGモデルを撮影したような、なめらかな陰影と丸み。皮膚・布・革・金属の質感を描き分ける
・主光源は左上から暖色、右後ろから青白い縁取りの光。どのコマも光の向きは同じ
・実写に近い頭身。顔の骨格と服のしわをしっかり作る
・黒い太線の輪郭、ドット絵、アニメ塗り、水彩風にはしない"""

SHEET = """【構成】16:9 の1枚に、横4コマ×縦2コマ＝8コマ。枠の見本の位置に合わせて、左上から右へ1〜4、下段を5〜8の順に並べる。
・立った姿の身長は、コマの高さの55%。8コマとも同じ縮尺（しゃがむ・倒れるコマでも拡大しない）
・足の裏を見本の赤い線にそろえる。体の中心はコマの中央（ジャンプ中など足が浮くコマは、赤い線より上に浮かせてよい）
・真横から見た向き。全コマ右向き（指定のあるコマを除く）
・手足や武器はコマの枠からはみ出さない。隣のコマと重ねない
【背景】透明（透過PNG）。枠線・番号・赤い線・文字・床・影は描かない。
【禁止】炎・光・残像・風切り・火花・汗の飛沫などのエフェクトは一切描かない（ゲーム側で重ねるため）。
顔・髪型・服・体格・持ち物を8コマで変えない。余分な腕や指を増やさない。"""

WHO = {
    "player": "60代の日本人の老拳士。後退した額、側頭部から後頭部に短い白髪、太く濃いグレーの眉、しわのある精悍な顔。赤×ベージュのチェック柄ジップアップジャケット（襟・袖口・裾はベージュのリブ）、グレーのスウェットパンツ、白ソールの黒スニーカー",
    "awaken": "同じ老拳士の覚醒した姿。顔・髪・グレーのスウェットパンツ・黒スニーカーは通常時と同じ。上着はなく上半身裸で、鍛え抜かれた筋肉と古い傷跡がある",
    "grunt": "街のチンピラ。黒髪のリーゼント、黒い革ジャン、白いTシャツ、青いジーンズ、黒いスニーカー",
    "knife": "ナイフ使い。黒いパーカーのフードをかぶり、サングラス、黒い指ぬき手袋、紺のジーンズ、茶色のブーツ。右手に短いナイフ",
    "heavy": "身長2mの巨漢。坊主頭、袖を切った青いデニムベスト、白いタンクトップ、カーキのカーゴパンツ、茶色の編み上げブーツ、前腕に包帯、肩に入れ墨",
    "speed": "俊敏な格闘家。茶色の短髪、長い赤い鉢巻き、赤いトラックジャケット、赤い線の入った黒いパンツ、赤いスニーカー、手に赤いバンデージ",
    "bancho": "番長。大きな黒いリーゼント、裾の長い黒い学ランを前を開けて羽織り、腹に白いさらし、太い黒いズボン、黒いブーツ、拳に包帯",
    "yojimbo": "用心棒。短い黒髪、サングラス、紺のスーツ、白シャツ、黒いネクタイ、黒い革靴。日本刀を持ち、腰に鞘",
    "sosui": "組織の総帥。後ろへなでつけた銀髪、金の刺しゅうが入った深紅の中華風の長衣、金の帯、黒いズボン、黒い布靴",
}
JP = {"player": "主人公（通常）", "awaken": "主人公（覚醒）", "grunt": "チンピラ", "knife": "ナイフ使い", "heavy": "巨漢",
      "speed": "俊敏型", "bancho": "番長", "yojimbo": "用心棒", "sosui": "総帥"}
MODEL = {k: f"M{i:02}" for i, k in enumerate(WHO, 1)}

GRID, WALK, RUN = "guide_grid_4x2.png", "guide_walk_8f.png", "guide_run_8f.png"
WALK_TEXT = ("ポーズ見本の棒人間と同じ順番で、足を1コマずつ動かす。赤＝手前（カメラ側）の足、青＝奥の足。\n"
             "【最重要】1コマ目は手前の足が前、5コマ目は奥の足が前。1〜4と5〜8で前後の足が必ず入れ替わる。\n"
             "8コマ目の次に1コマ目へ戻ってもつながる動きにする。頭の高さの上下はわずかにする。")

sheets = []


def add(id, set_, slug, title, frames, wave, note="", ref=None, guide=GRID, derive=None):
    """frames: "名前=説明" を改行で並べる"""
    rows = [line.strip().split("=", 1) for line in frames.strip().splitlines()]
    assert len(rows) == 8, (id, len(rows))
    sheets.append(dict(id=id, set=set_, file=f"{id}_{set_}_{slug}.png", title=title, wave=wave, note=note, guide=guide,
                       derive=derive, frames=[n for n, _ in rows], desc=[d for _, d in rows], ref=ref or MODEL[set_]))


def loop8(name, text=""):
    return "\n".join(f"{name}{i}={text or 'ポーズ見本の'+str(i)+'コマ目と同じ足と腕'}" for i in range(1, 9))


# ---- 主人公（通常）
add("P01", "player", "idle_victory", "待機・勝利", """
idle1=拳を胸の前に構えた、腰を落とした構え。息を吐いた状態
idle2=1から肩と胸がわずかに上がる
idle3=息を吸いきり、肩がいちばん高い
idle4=2とほぼ同じ高さへ下がり始める。拳がわずかに揺れる
victory1=構えを解き、背筋を伸ばす
victory2=右の拳を腰に引く
victory3=右の拳を顔の高さに突き上げる
victory4=拳を握ったまま前をにらんで静止""", 1, "1〜4は足の位置を固定し、差はごく小さくする。")
add("P02", "player", "walk", "歩き", loop8("walk"), 1, WALK_TEXT + "\n拳は軽く握り、いつでも構えられる歩き方。", guide=WALK)
add("P03", "player", "dash", "ダッシュ", loop8("dash"), 1, WALK_TEXT + "\n上体を前へ倒した全力疾走。3コマ目と7コマ目の前後では両足が地面から離れてよい。", guide=RUN)
add("P04", "player", "jab_straight", "ジャブ・ストレート", """
jab1=左肩を引いてためる
jab2=左の拳を顔の高さで前へ伸ばしきる
jab3=左腕を半分引き戻す
jab4=構えに戻る途中
straight1=右の拳を腰に引き、上体を後ろへひねる
straight2=後ろ足を伸ばして踏み込み、右の拳を顔の高さで前へ伸ばしきる
straight3=伸ばした腕の力が抜け、腰が回りきった姿
straight4=構えに戻る途中""", 1)
add("P05", "player", "highkick_upper", "ハイキック・アッパー", """
highKick1=軸足を踏み込み、蹴り足の膝を胸へ引き上げる
highKick2=蹴り足を頭の高さまで伸ばしきる。上体は後ろへ傾く
highKick3=蹴り足が体の前を横切り、腰が回りきる
highKick4=蹴り足を下ろして着地
upper1=膝を深く曲げ、右の拳を膝の高さまで落とす
upper2=立ち上がりながら拳を真上へ突き上げる。つま先立ち
upper3=両足が浮き、拳がいちばん高い
upper4=着地して腰を落とし、構えに戻る途中""", 1)
add("P06", "player", "dashatk_jump", "ダッシュ攻撃・ジャンプ・着地", """
dashAtk1=走り込みながら右肩を前に出し、肘を引く
dashAtk2=低く飛び込み、右の肘を前へ突き出す
dashAtk3=前足で踏ん張り、滑りながら止まる
jump1=深くしゃがんで踏み切る直前
jump2=両腕を上げ、体を伸ばして上昇
jump3=頂点。両膝を胸へ引きつける
jump4=足を下へ伸ばし、着地に備えて下降
land1=深く膝を曲げて着地。片手を地面に近づける""", 1)
add("P07", "player", "tatsumaki", "竜巻旋風脚", """
tatsumaki1=右向き。軸足は真下、蹴り足を右へ水平に伸ばす
tatsumaki2=右ななめ手前向き。蹴り足は右手前
tatsumaki3=正面向き。蹴り足がカメラへ向かって伸びる
tatsumaki4=左ななめ手前向き。蹴り足は左手前
tatsumaki5=左向き。蹴り足を左へ水平に伸ばす
tatsumaki6=左ななめ後ろ向き。背中が見え始める
tatsumaki7=真後ろ向き。背中が見える
tatsumaki8=右ななめ後ろ向き。1コマ目へつながる""", 1, "体が真上から見て45度ずつ回る、空中の回転蹴り。頭の位置は8コマとも同じ点に固定する。このシートだけは右向きの指定に従わず、コマごとの向きを守る。")
add("P08", "player", "grab_throw", "掴み・膝蹴り・投げ・拾う", """
grab1=両手で相手の襟をつかんでいる姿（相手は描かない）
knee1=両手で相手を引き寄せ、片膝を後ろへ引く
knee2=膝を腹の高さへ突き上げる
throw1=相手をつかんだまま腰を落とし、体をひねる
throw2=相手を肩の上へかつぎ上げる腕の形（相手は描かない）
throw3=両腕を前へ振り抜いて投げ飛ばす
throw4=投げ終えて片足を踏み出し、腕が下がる
pickup1=片膝をつき、片手を地面へ伸ばして物を拾う""", 1, "相手の体は絶対に描かず、主人公だけを描く。")
add("P09", "player", "damage", "被弾・ダウン", """
hurtHigh1=顔を殴られ、頭が後ろへはじける
hurtHigh2=よろめきながら踏みとどまる
hurtLow1=腹を打たれ、体がくの字に折れる
hurtLow2=腹を押さえて顔を上げる
air1=後ろへ吹き飛ばされ、体が水平に浮く。足が前
air2=背中から落ちる直前。腕が上に流れる
down1=仰向けに倒れている。頭が左、足が右
down2=倒れた反動で膝と肩がわずかに浮く""", 1)
add("P10", "player", "getup_rise", "起き上がり・起き上がり蹴り", """
getup1=仰向けから横へ転がり、片肘をつく
getup2=片手と片膝を地面につく
getup3=片膝を立て、顔を上げて前をにらむ
getup4=立ち上がりながら拳を構える途中
rise1=両手を地面につき、腰を浮かせて体を丸める
rise2=両手で支え、両足をそろえて斜め上へ蹴り上げる
rise3=蹴った勢いで体が起き上がり、空中でひねる
rise4=しゃがんで着地し、構える""", 1)
add("P11", "player", "special", "八三次百裂拳", """
omniCharge1=深く腰を落とし、両拳を腰へ引いて力をためる
omniCharge2=1よりさらに沈み、歯を食いしばって叫ぶ直前
omniRush1=右の拳を前へ伸ばしきる。左の拳は腰
omniRush2=左の拳を前へ伸ばしきる。右の拳は腰
omniRush3=上体をひねり、右の拳をななめ上へ打つ
omniRush4=上体をひねり、左の拳を後ろ側（画面左）へ打つ
omniFinish1=両腕を胸の前で交差させ、体を縮める
omniFinish2=両腕を左右へ大きく開き、胸を張って叫ぶ""", 1, "腕は必ず2本だけ。拳の残像はゲーム側で描く。")
for id_, w, jp, stance, wind, swing in [
    ("P12", "pipe", "鉄パイプ", "長さ1mほどの銀色の鉄パイプを右手に下げて持つ", "両手で鉄パイプを右肩の後ろへ振りかぶる", "鉄パイプを水平に前へ振り抜く。腕とパイプが前へ伸びきる"),
    ("P13", "bokken", "木刀", "茶色い木刀を両手で体の前に構える", "木刀を頭の真上へ振りかぶる", "木刀を斜め下へ振り下ろす。剣先が膝の高さ"),
]:
    add(id_, "player", w, f"{jp}（待機・歩き・攻撃）", f"""
{w}Idle1={stance}。待機の構え
{w}Walk1=同じ持ち方で歩く。手前（カメラ側）の足が前、奥の足が後ろ
{w}Walk2=同じ持ち方。奥の足が手前の足の横を通りすぎる
{w}Walk3=同じ持ち方。奥の足が前、手前の足が後ろ
{w}Walk4=同じ持ち方。手前の足が奥の足の横を通りすぎる
{w}Swing1={wind}
{w}Swing2={swing}
{w}Swing3=振り終わり。武器が体の後ろへ流れ、腰が回りきる""", 1, f"【最重要】2コマ目と4コマ目で、前に出る足を必ず入れ替える。{jp}の長さと太さは全コマ同じにする。")
add("P14", "player", "heal", "食事・回復", """
eatNikuman1=湯気の立つ肉まんを両手で顔の前へ持つ
eatNikuman2=大きくかぶりつく
eatNikuman3=目を閉じて頬をふくらませ、かむ
eatRamen1=左手に赤い丼、右手に箸を持つ
eatRamen2=麺をすする
eatRamen3=丼を両手で傾け、スープを飲み干す
healed1=目を開き、背筋を伸ばす
healed2=右腕に力こぶを作り、にやりと笑う""", 1)
add("P15", "player", "dodge_counter", "見切り・カウンター（新技）", """
dodge1=上体を後ろへ引き、顔のすぐ前を攻撃が通りすぎる姿勢
dodge2=体を低くして半身になり、横へすり抜ける
dodge3=低い姿勢のまま、すり足で前へ抜ける
dodge4=右足を軸に鋭く振り返る途中（顔は右向き）
counter1=腰を落とし、右の掌を腰へ引く
counter2=大きく踏み込み、右の掌底を前へ突き出す
counter3=掌を突き出したまま静止し、重心が前足に乗る
counter4=ゆっくり息を吐いて構えに戻る途中""", 1)
add("P16", "player", "back_kick", "後ろ回し蹴り（コンボの締め）", """
backKick1=構え
backKick2=左足を軸に回り、背中をこちらへ向ける
backKick3=背中を向けたまま、蹴り足の膝を高く引き上げる
backKick4=回りきり、蹴り足を頭の高さへまっすぐ伸ばす
backKick5=蹴り足が腰の高さまで下がる
backKick6=膝をたたみ、片足で立つ
backKick7=低い構えで着地する
backKick8=構えに戻る""", 1)

# ---- 主人公（覚醒）。A02〜 は通常のシートを着替えさせて作る
P = {s["id"]: s for s in sheets}
add("A01", "awaken", "transform", "覚醒変身", """
transform1=ジャケット姿で深く腰を落とし、両拳を握って震える（服は通常時のジャケット）
transform2=胸を張り、ジャケットの前が張り裂け始める
transform3=両手でジャケットの襟をつかむ
transform4=ジャケットを左右へ引き裂く。胸の筋肉が見える
transform5=破れたジャケットの残りが肩から落ちる
transform6=上半身裸で天を仰ぎ、叫ぶ
transform7=両腕を開き、全身に力を込める
transform8=上半身裸で構え、前をにらむ""", 3, "飛び散る布切れは描かない（ゲーム側で飛ばす）。")


def derived(id_, src, wave=3):
    s = P[src]
    slug = s["file"].split("_", 2)[2][:-4]
    sheets.append(dict(id=id_, set="awaken", file=f"{id_}_awaken_{slug}.png", title=s["title"] + "（覚醒）", wave=wave, note="",
                       guide=None, derive=src, frames=s["frames"], desc=s["desc"], ref=MODEL["awaken"]))


for id_, src in [("A02", "P01"), ("A03", "P02"), ("A04", "P03")]:
    derived(id_, src)
add("A05", "awaken", "kick_a", "炎の蹴り・1段目と4段目", """
kickA1=蹴り足の膝を腰の高さへ引き上げる
kickA2=前へ中段の横蹴りを伸ばしきる
kickA3=蹴り足を半分たたむ
kickA4=足を下ろして構えに戻る途中
kickD1=背中をこちらへ向けて回りながら、蹴り足の膝を高く引き上げる
kickD2=回りきり、蹴り足を頭の高さへまっすぐ伸ばす（後ろ回し蹴り）
kickD3=蹴り足が腰の高さまで下がる
kickD4=低い構えで着地し、前をにらむ""", 3)
add("A06", "awaken", "kick_b", "炎の蹴り・連続蹴り（2・3段目）", """
kickB1=片足立ちで膝を引き上げる
kickB2=すねの高さへ下段蹴りを伸ばす
kickB3=同じ足を腹の高さへ伸ばす
kickB4=同じ足を顔の高さへ伸ばす
kickC1=軸足のかかとを上げ、膝を胸へ抱え込む
kickC2=まっすぐ前へ、足の裏で突く蹴り
kickC3=上体を倒し、斜め上へ蹴り上げる
kickC4=蹴り足を引き戻し、片足立ちで止まる""", 3, "足は必ず2本だけ。連続蹴りの残像はゲーム側で描く。")
for i, src in enumerate(["P06", "P07", "P08", "P09", "P10", "P11", "P12", "P13", "P14", "P15"], 7):
    derived(f"A{i:02}", src)

# ---- 敵
DAMAGE = """
hurtHigh1=顔を殴られ、頭が後ろへはじける
hurtLow1=腹を打たれ、体がくの字に折れる
grabbed1=襟をつかまれ、つま先立ちでもがく（相手は描かない）
air1=後ろへ吹き飛ばされ、体が水平に浮く。足が前
air2=背中から落ちる直前。腕が上に流れる
down1=仰向けに倒れている。頭が左、足が右
getup1=片手と片膝を地面につき、顔を上げる
getup2=立ち上がりながら構える途中"""
IDLE = """
idle1=構え。息を吐いた状態
idle2=肩がわずかに上がる
idle3=息を吸いきり、肩がいちばん高い
idle4=2とほぼ同じ高さへ下がる"""
IDLE_NOTE = "1〜4は足の位置を固定し、差はごく小さくする。"


def atk(name, a, b, c, d):
    return f"\n{name}1={a}\n{name}2={b}\n{name}3={c}\n{name}4={d}"


WIND = "攻撃の1コマ目は「これから打つ」と一目で分かる、大きく分かりやすいためにする。"
foes = {
    "grunt": (2, "肩をいからせた、がに股の歩き方。", [
        ("idle_jab", "待機・パンチ", IDLE + atk("jab", "右の拳を耳の後ろまで引く", "右の拳を顔の高さで前へ伸ばしきる", "空振りして前のめりになる", "構えに戻る途中"), IDLE_NOTE + WIND),
        ("hook_kick", "フック・下段蹴り", atk("hook", "上体を大きくひねり、右腕を横へ引く", "右の拳を横から振り抜く", "腕が体の前へ巻きつき、よろける", "構えに戻る途中") + atk("kick", "片足を後ろへ引き、膝を曲げる", "すねの高さへ足を前へ蹴り出す", "蹴り足が下がり、上体が後ろへ傾く", "構えに戻る途中"), WIND)]),
    "knife": (2, "腰を低くした、忍び寄る歩き方。", [
        ("idle_stab", "待機・突き", IDLE + atk("stab", "ナイフを腰の横へ引き、低くかがむ", "大きく踏み込み、ナイフを胸の高さで前へ突き出す", "腕が伸びたまま前足に体重が乗る", "ナイフを引き戻す"), IDLE_NOTE + WIND),
        ("slash_retreat", "切り払い・飛び退き", atk("slash", "ナイフを反対側の肩へ振りかぶる", "ナイフを横一文字に振り抜く", "振り終わりで腕が外へ開く", "構えに戻る途中") + atk("retreat", "前をにらんだまま膝を曲げる", "後ろへ跳ぶ。両足が浮く", "後ろ足から着地", "ナイフを体の前に構え直す"), WIND)]),
    "heavy": (4, "体を左右にゆする、重い足取り。", [
        ("idle_hook", "待機・大振りフック", IDLE + atk("hook", "右腕を背中側まで大きく振りかぶる", "右の拳を前へ振り抜く。前足を強く踏む", "勢いで体が回り、背中が少し見える", "重そうに姿勢を戻す"), IDLE_NOTE + WIND),
        ("stomp_rage", "踏みつけ・怒り", atk("kick", "片膝を腰より高く上げる", "前へ足を強く踏み下ろす", "踏んだ姿勢で腰が沈む", "重そうに姿勢を戻す") + atk("rage", "両拳を握り、うつむく", "胸を張って両腕を広げる", "顔を上げて雄たけびを上げる", "両拳を打ち合わせて構える"), WIND)]),
    "speed": (4, "WALK の代わりに、軽く前傾した小走りにする。", [
        ("idle_jab", "待機・踏み込み突き", IDLE + atk("jab", "片手を地面につけ、体を低くたたむ", "地面をけって飛び出し、拳を前へ伸ばす", "伸びきった姿勢ですべる", "低い構えに戻る途中"), IDLE_NOTE + WIND),
        ("leap_evade", "飛び蹴り・宙返り回避", atk("leap", "深くしゃがみ、両腕を後ろへ引く", "空中で片足を前へ伸ばす飛び蹴り", "蹴り足が下がり、落ち始める", "着地で膝と片手をつき、体勢を崩す") + atk("evade", "上体を後ろへ反らす", "後ろ宙返りの途中。体が逆さで丸まる", "宙返りの終わり。足が下を向く", "低い姿勢で着地"), WIND)]),
}
n = 1
for key, (wave, gait, extra) in foes.items():
    guide = RUN if key == "speed" else WALK
    add(f"E{n:02}", key, "walk", f"{JP[key]}・歩き", loop8("walk"), wave, WALK_TEXT + "\n" + (gait if key != "speed" else "軽く前へ倒れた小走り。"), guide=guide)
    for j, (slug, t, fr, note) in enumerate(extra, 1):
        add(f"E{n + j:02}", key, slug, f"{JP[key]}・{t}", fr, wave, note)
    add(f"E{n + 3:02}", key, "damage", f"{JP[key]}・被弾とダウン", DAMAGE, wave)
    n += 4

KICK = atk("kick", "片膝を胸へ引き上げる", "足の裏で前へ突く前蹴り。腹の高さ", "蹴り足が下がる", "構えに戻る途中")
CHARGE = "\nchargeReady1=深くかがみ、肩を前に出して突進の姿勢\ncharge1=肩から突進。手前の足で地面をける\ncharge2=両足が浮いた突進\ncharge3=肩から突進。奥の足で地面をける"
bosses = {
    "bancho": (2, "裾をひるがえす、肩で風を切る歩き方。", [
        ("idle_kick", "待機・前蹴り", IDLE + KICK, IDLE_NOTE + WIND),
        ("swing_slam", "大振り・叩きつけ", atk("swing", "右の拳を背中側まで振りかぶる", "右の拳を横から大きく振り抜く", "拳が体の反対側へ流れる", "構えに戻る途中") + atk("slam", "両手を組んで頭の上へ高く振り上げる", "組んだ両手を地面へ叩きつける", "叩きつけた姿勢で止まる", "ゆっくり体を起こす"), WIND),
        ("charge_taunt", "突進・挑発", CHARGE + atk("taunt", "学ランの襟を両手で正す", "片手の指でこちらを招く", "あごを上げて笑う", "拳を鳴らして構える"), ""),
        ("guard_rage", "防御・怒り", "\nguard1=両腕を顔の前で固める\nguard2=打たれて少し後ろへ押される\nbackstep1=後ろへ跳び退く\nbackstep2=着地して構える" + atk("rage", "うつむいて両拳を握りしめる", "両腕を胸の前で交差させて力をためる", "両腕を開き、胸を張って叫ぶ", "歯を食いしばり、低く構える"), "服は最後まで同じ。破れたり脱げたりしない。")]),
    "yojimbo": (4, "上体を動かさない、すり足の歩き方。", [
        ("idle_kick", "待機・前蹴り", IDLE + KICK, IDLE_NOTE + WIND),
        ("twin", "二連斬り", atk("swing", "刀を右肩の後ろへ引く", "刀を横一文字に振り抜く", "刀が左へ流れ、手首を返す", "刀を頭の上へ運ぶ途中") + atk("slam", "刀を頭の真上へ振りかぶる", "刀をまっすぐ振り下ろす。剣先が膝の高さ", "振り下ろした姿勢で止まる", "刀を起こして構える"), WIND + "刀の長さは全コマ同じ。"),
        ("charge_spin", "突進・回転斬り", "\nchargeReady1=刀を鞘に納め、柄に手をかけて深く沈む居合の構え\ncharge1=低い姿勢で走り込む。手前の足が前\ncharge2=両足が浮いた低い走り\ncharge3=低い姿勢で走り込む。奥の足が前\nspin1=右向き。刀を右へ水平に伸ばす\nspin2=正面向き。刀をカメラ側へ水平に伸ばす\nspin3=左向き。刀を左へ水平に伸ばす\nspin4=真後ろ向き。背中が見え、刀を奥へ伸ばす", "5〜8は体が90度ずつ回る。このコマだけ右向きの指定に従わない。"),
        ("guard_taunt", "防御・飛び退き・挑発", "\nguard1=刀を横にして顔の前で受ける\nguard2=受けた衝撃で刀が押される\nbackstep1=後ろへ跳び退く\nbackstep2=片膝をついて着地\ntaunt1=刀を下げ、ネクタイをゆるめる\ntaunt2=サングラスを指で押し上げる\nrage1=うつむいて刀の柄を強く握る\nrage2=顔を上げ、刀を顔の横に立てて構える", "服は最後まで同じ。")]),
    "sosui": (5, "背筋を伸ばし、手を後ろに組んだ、ゆったりした歩き方。", [
        ("idle_kick", "待機・前蹴り", IDLE + KICK, IDLE_NOTE + WIND),
        ("palm_slam", "掌底・叩きつけ", atk("swing", "右の掌を腰へ引き、半身になる", "右の掌を前へ突き出す", "掌を突き出したまま止まる", "構えに戻る途中") + atk("slam", "右の掌を頭の上へ高く掲げる", "掌を地面へ叩きつける", "叩きつけた姿勢で前をにらむ", "ゆっくり立ち上がる"), WIND),
        ("charge_spin", "滑走・回転掌", "\nchargeReady1=両腕を後ろへ広げ、前へかがむ\ncharge1=地面すれすれを滑るように進む。片手が前\ncharge2=同じ姿勢で長衣の裾が大きくなびく\ncharge3=同じ姿勢で反対の手が前\nspin1=右向き。両腕を左右に水平に広げる\nspin2=正面向き。両腕を広げる\nspin3=左向き。両腕を広げる\nspin4=真後ろ向き。両腕を広げ、背中が見える", "5〜8は体が90度ずつ回る。このコマだけ右向きの指定に従わない。"),
        ("guard_taunt", "防御・飛び退き・挑発", "\nguard1=片手の掌を前に出して受ける\nguard2=受けた衝撃で袖がなびく\nbackstep1=後ろへふわりと跳ぶ\nbackstep2=音もなく着地する\ntaunt1=両手を後ろに組み、見下ろす\ntaunt2=片手でこちらを招く\nquake1=片足を高く上げ、両拳を握る\nquake2=足で地面を強く踏み鳴らす", ""),
        ("second_form", "第2形態への変身", "\nform1=片膝をつき、うつむく\nform2=うつむいたまま低く笑う\nform3=膝に手をついて体を起こす\nform4=背筋を伸ばして立ち上がる\nform5=両腕をゆっくり左右へ開く\nform6=天を仰いで叫ぶ\nform7=両拳を腰に引く\nform8=片手を前に出した構え", "服は最後まで同じ深紅の長衣。破れたり脱げたりしない。")]),
}
n = 1
for key, (wave, gait, extra) in bosses.items():
    add(f"B{n:02}", key, "walk", f"{JP[key]}・歩き", loop8("walk"), wave, WALK_TEXT + "\n" + gait, guide=WALK)
    n += 1
    for slug, t, fr, note in extra:
        add(f"B{n:02}", key, slug, f"{JP[key]}・{t}", fr, wave, note)
        n += 1
    add(f"B{n:02}", key, "damage", f"{JP[key]}・被弾とダウン", DAMAGE, wave)
    n += 1

# ---- エフェクト・小物・背景・一枚絵は、それぞれ専用の文面
FX = [
    ("F01", "hit", "打撃の火花", "1〜4：弱い打撃。白と水色の鋭い星形の光が一瞬で広がって消える\n5〜8：強い打撃。白と橙の大きな光が爆発して火の粉になる", 2),
    ("F02", "ring", "衝撃波", "1〜8：横から見た楕円の衝撃波の輪が、中心から広がりながら薄くなる。白から橙", 2),
    ("F03", "flame", "炎の柱", "1〜8：足元から立ち上る炎の柱。8コマで途切れず繰り返せる揺らめき", 3),
    ("F04", "slash", "拳と蹴りの軌跡", "1〜4：右へ振り抜く三日月形の光の軌跡が、現れて消える。水色\n5〜8：同じ形の炎の軌跡。橙と赤", 2),
    ("F05", "smoke", "土ぼこりと煙", "1〜8：地面から左右へ広がる灰色の土ぼこりが、大きくなりながら消える", 2),
    ("F06", "aura", "闘気", "1〜8：人の背丈ほどの縦長の闘気の炎。中央は暗く空いている。8コマで途切れず繰り返せる", 3),
]
PROPS = [
    ("O01", "break", "壊れる物", "1=赤い錆びたドラム缶\n2=そのドラム缶がへこんでつぶれた姿\n3=鉄の角金具が付いた木箱\n4=その木箱がばらばらに壊れた姿\n5=青いポリバケツのごみ箱\n6=そのごみ箱が割れた姿\n7=積み上げた黄色いビールケース（無地）\n8=そのケースが崩れて割れた姿", 2),
    ("O02", "items", "拾う物", "1=湯気の立つ白い肉まん\n2=赤い丼のラーメン\n3=銀色の鉄パイプ（横向き）\n4=茶色い木刀（横向き）\n5=金貨1枚\n6=重なった金貨3枚\n7=束ねた紙幣（架空の模様）\n8=金色の星形の飾り", 2),
]
SCENE = {
    "canal": ("夜の小樽の運河。石造りの倉庫が並び、ガス灯風の街灯の明かりが水面に映る", 2,
              ["深い紺色の夜空と星、遠くの低い山並みと街明かり"] * 2,
              ["石造りの倉庫2棟と、つたのからまる壁。手前に運河の水面", "三角屋根の赤れんが倉庫と、窓の明かり。手前に運河の水面", "石橋と、その奥の倉庫。手前に運河の水面"],
              "夜露でわずかに濡れた石畳の広い遊歩道"),
    "station": ("雨の夜の小樽の駅前。濡れた路面に店の明かりが映る", 4,
                ["雨雲の垂れこめた夜空と、斜面に広がる住宅の明かり"] * 2,
                ["小さな飲食店が並ぶ商店街。明かりのついた窓", "屋根のあるバス乗り場と、停車中の路線バス（架空のデザイン）", "時計のある古い洋風の駅舎の正面。大きな縦長の窓"],
                "雨で濡れて光を映すアスファルトと、すり減った横断歩道"),
    "park": ("夜明け前の札幌の大通公園。紫から橙に変わる空と紅葉", 5,
             ["紫から橙へ移る夜明け前の空と、ビル街の影", "同じ空の続きと、遠くに立つ赤い鉄骨の展望塔"],
             ["紅葉した木々と街灯、奥にオフィスビル", "明かりのついた噴水と、花壇", "広い芝生と、葉の落ちかけた大木", "石造りの記念碑風の階段と、街灯の列"],
             "落ち葉の散った石畳の広場"),
    "rooftop": ("真夜中の高層ビルの屋上。ネオン街を見下ろす", 5,
                ["ネオンの光で赤紫に染まった夜空と摩天楼"], ["屋上の給水塔、室外機、金網のフェンス"], "ひび割れて水たまりのあるコンクリートの屋上の床"),
}
STILLS = [
    ("T01", "title", "タイトル画面", "player", "夜の石造りの倉庫が並ぶ運河沿いで、主人公が画面の右3分の1に立ち、拳を構えてこちら側をにらむ。左側3分の2は、題字を重ねるため暗く落ち着いた夜景にする", "16:9", 6),
    ("C01", "cutin_rush", "カットイン・八三次百裂拳", "player", "叫びながら右の拳を引く主人公の胸から上。顔と拳を大きく。体は右向き。背景は透明", "21:9", 3),
    ("C02", "cutin_ultimate", "カットイン・超八三次百裂拳", "awaken", "上半身裸の主人公が、両拳を構えて叫ぶ胸から上。目が鋭く光る。背景は透明", "21:9", 3),
    ("C03", "cutin_awaken", "カットイン・覚醒", "awaken", "破れかけたジャケットを両手で引き裂く主人公の胸から上。背景は透明", "21:9", 3),
    ("C04", "cutin_bancho", "ボス登場・番長", "bancho", "腕を組んでにらむ番長の胸から上。体は左向き。背景は透明", "21:9", 6),
    ("C05", "cutin_yojimbo", "ボス登場・用心棒", "yojimbo", "刀を鞘から少し抜く用心棒の胸から上。体は左向き。背景は透明", "21:9", 6),
    ("C06", "cutin_sosui", "ボス登場・総帥", "sosui", "片手を顔の前にかざす総帥の胸から上。体は左向き。背景は透明", "21:9", 6),
    ("C07", "portrait", "拠点画面の立ち絵", "player", "腕を組んで立つ主人公の全身。体は少し右向き。背景は透明", "3:4", 6),
    ("C08", "ending_normal", "エンディング・通常", "player", "朝焼けの公園を、ジャケットを肩にかけて去っていく主人公の後ろ姿", "16:9", 6),
    ("C09", "ending_true", "エンディング・隠し", "player", "朝の運河沿いの屋台で、湯気の立つラーメンを前に笑う主人公", "16:9", 6),
]
FXSTYLE = "2000年代前半の家庭用ゲーム機（PlayStation 2 世代）の、加算合成で重ねる発光エフェクト素材。"
W_TITLE = {0: "第0便：画風の見本（最初に1枚だけ）", 1: "第1便：主人公（通常）", 2: "第2便：STAGE 1 一式", 3: "第3便：覚醒", 4: "第4便：STAGE 2 一式", 5: "第5便：STAGE 3・SURVIVAL 一式", 6: "第6便：仕上げの一枚絵"}
blocks, table = {w: [] for w in W_TITLE}, []


def emit(wave, id_, title, file, attach, text, **meta):
    lines = [f"### {id_}　{title}", "", f"- 保存名：`{file}`"]
    lines += [f"- 添付：{'、'.join(f'{i}枚目 `{a}`' for i, a in enumerate(attach, 1)) or 'なし'}", "", "```text", text.strip(), "```", ""]
    blocks[wave].append("\n".join(lines))
    table.append(dict(id=id_, file=file, wave=wave, title=title, **meta))


REF = {k: f"ref_{k}.jpg" for k in WHO}
REF["player"] = "reference/char_player_stand.png"
model_file = {k: f"{MODEL[k]}_{k}_model.png" for k in WHO}
MODEL_WAVE = {"player": 0, "awaken": 3, "grunt": 2, "knife": 2, "heavy": 4, "speed": 4, "bancho": 2, "yojimbo": 4, "sosui": 5}
for k in WHO:
    extra_ref = [model_file["player"]] if k == "awaken" else []
    emit(MODEL_WAVE[k], MODEL[k], f"{JP[k]}の設計図", model_file[k], [REF[k], *extra_ref], f"""
1枚目の画像の人物を、同じ人物のまま、下の画風で描き直した設計図（モデルシート）を作ってください。{'2枚目と同じ顔・同じ画風にそろえてください。' if extra_ref else ''}
【人物】{WHO[k]}
{STYLE}
【構成】16:9 の1枚に、全身の立ち姿を4つ、左から「右向きの真横」「右ななめ前」「正面」「真後ろ」の順に並べる。4つとも同じ身長・同じ服。足の裏の高さをそろえる。
【背景】透明（透過PNG）。文字・床・影・エフェクト・炎は描かない。""", kind="model", set=k)

for s in sheets:
    order = "\n".join(f"{i}. {d}" for i, d in enumerate(s["desc"], 1))
    if s["derive"]:
        src = P[s["derive"]]
        attach = [src["file"], model_file["awaken"]]
        text = f"""
1枚目の画像の8コマを、着替えだけさせてください。
【変えないもの】8コマそれぞれのポーズ、位置、大きさ、向き、顔、髪、ズボン、靴、持ち物、光の向き。1つも変えない。
【変えるもの】赤いチェックのジャケットとインナーを取り去り、上半身裸にする。体つきは2枚目の設計図に合わせ、鍛え抜かれた筋肉と古い傷跡を付ける。表情は1枚目より険しくする。
{STYLE}
【背景】透明（透過PNG）。枠線・文字・床・影は描かない。
【禁止】炎・光・残像などのエフェクトは描かない。余分な腕や指を増やさない。"""
    else:
        attach = [model_file[s["set"]], s["guide"]] + ([model_file["player"]] if s["id"] == "A01" else [])
        what = "コマの枠と、棒人間のポーズ見本" if s["guide"] != GRID else "コマの枠の見本"
        text = f"""
1枚目の人物で、2Dアクションゲーム用のアニメーション素材を作ってください。2枚目は{what}です。{'3枚目は変身前の姿です。' if s['id'] == 'A01' else ''}
【人物】{WHO[s['set']]}
{STYLE}
{SHEET}
【動き】{s['title']}
{order if not s['frames'][0].startswith(('walk', 'dash1')) else '1〜8. 2枚目の同じ番号のコマと同じ足と腕の位置'}
{s['note']}"""
    emit(s["wave"], s["id"], s["title"], s["file"], attach, text, kind="cells", set=s["set"], cols=4, rows=2, frames=s["frames"], derive=s["derive"])

for id_, slug, title, desc, wave in FX:
    emit(wave, id_, title, f"{id_}_fx_{slug}.png", [GRID], f"""
{FXSTYLE}
【構成】16:9 の1枚に、横4コマ×縦2コマ＝8コマ。左上から右へ1〜4、下段が5〜8。効果の中心は各コマの中央、枠からはみ出さない。
【内容】
{desc}
【背景】完全な黒（#000000）で塗りつぶす。透明にしない。枠線・番号・文字・人物は描かない。""", kind="fx", cols=4, rows=2, name=slug)
for id_, slug, title, desc, wave in PROPS:
    emit(wave, id_, title, f"{id_}_props_{slug}.png", [GRID], f"""
2Dアクションゲーム用の小物素材を作ってください。添付はコマの枠の見本です。
{STYLE}
【構成】16:9 の1枚に、横4コマ×縦2コマ＝8個。左上から右へ1〜4、下段が5〜8。わずかに上から見た正面。底を見本の赤い線にそろえる。
{desc}
【背景】透明（透過PNG）。枠線・番号・文字・ロゴ・床・影は描かない。""", kind="props", cols=4, rows=2, name=slug)

num = 1
BGSTYLE = """【画風】2000年代前半の家庭用ゲーム機（PlayStation 2 世代）のアクションゲームの、3DCG背景。立体の奥行き、石や金属や木の質感、光源ごとの柔らかい明かり。線画・平面的なイラスト・ドット絵にしない。
【共通】16:9。真横からの視点でわずかに見下ろす。人物は描かない。文字・看板の文字・企業名・ロゴは一切描かない（看板は無地にする）。中央に目立つ物を置きすぎず、手前のキャラクターが見やすい、やや暗めの明るさにする。"""
for theme, (place, wave, fars, mids, ground) in SCENE.items():
    for layer, items in (("far", fars), ("mid", mids), ("ground", [ground] * (1 if theme == "rooftop" else 2))):
        prev = None
        for i, d in enumerate(items, 1):
            file = f"G{num:02}_{theme}_{layer}{i}.png"
            rule = {
                "far": "【この絵の役割】いちばん奥の遠景。画面いっぱいに描く。地平線は上から57%の高さ。下の43%は暗く単純にしてよい。",
                "mid": "【この絵の役割】中間の建物や木。地面との境目は上から57%の高さに水平にそろえる。建物より上の空と、57%より下は透明（透過PNG）にする。",
                "ground": "【この絵の役割】キャラクターが歩く床。上から57%の高さより下だけに床を描き、それより上は透明（透過PNG）にする。床の奥行きは手前ほど模様が大きい。段差・柵・置物は描かない。左右の端は、同じ絵を並べてもつながるようにする。",
            }[layer]
            cont = "\n【つながり】添付は、この絵の左隣に置く絵です。左端が添付の右端と自然につながるように、同じ光・色・縮尺で続きを描いてください。" if prev else ""
            jp = {"far": "遠景", "mid": "中景", "ground": "床"}[layer]
            emit(wave, f"G{num:02}", f"背景 {theme}・{jp}{i}", file, [prev] if prev else [], f"""
横スクロールアクションゲームの背景素材を作ってください。
【場所】{place}
【描くもの】{d}
{BGSTYLE}
{rule}{cont}""", kind="bg", theme=theme, layer=layer, index=i)
            prev = file
            num += 1
for id_, slug, title, who, desc, ratio, wave in STILLS:
    emit(wave, id_, title, f"{id_}_{slug}.png", [model_file[who]], f"""
添付の人物で、ゲーム用の一枚絵を作ってください。
【人物】{WHO[who]}
【場面】{desc}
{STYLE}
【構成】縦横比 {ratio}。文字・ロゴ・枠は描かない。{'背景は透明（透過PNG）で、炎や光のエフェクトは描かない。' if '透明' in desc else ''}""", kind="still", set=who, name=slug)

names = [t["file"] for t in table]
assert len(set(names)) == len(names)
for k in {s["set"] for s in sheets}:
    fr = [f for s in sheets if s["set"] == k for f in s["frames"]]
    assert len(fr) == len(set(fr)), k
head = f"""# Gemini 用プロンプト集（全 {len(table)} 枚）

使い方・合格の基準・渡し方は [`04_GEMINI_GUIDE.md`](04_GEMINI_GUIDE.md) を先に読んでください。
このファイルは `scripts/ps2-prompts.py` が作ります。直接編集せず、文面を変えるときはスクリプトを直して実行し直します。

- `ref_` と `guide_` で始まる添付は `docs/ps2/ref/` に、主人公の見本は `reference/char_player_stand.png` にあります。
- `M` で始まる添付は、先に作った設計図です。それ以外の添付も、先に作ったこのリストの画像です。

| 便 | 枚数 | 番号 |
| :--- | ---: | :--- |
"""
for w, t in W_TITLE.items():
    ids = [x["id"] for x in table if x["wave"] == w]
    head += f"| {t} | {len(ids)} | {', '.join(ids)} |\n"
# 覚醒の炎の技。Gemini への指示書は scripts/request-flame.py が作るため、ここでは取り込みの表にだけ載せる
FLAME = [
    ("L01", "fire_punch_high", "覚醒コンボ1・2段目（パンチ・ハイキック）", ("firePunch", 4), ("fireHigh", 4)),
    ("L02", "fire_back", "覚醒コンボ3段目（後ろ回し蹴り）", ("fireBack", 8)),
    ("L03", "shoryuken", "覚醒コンボ4段目（昇竜拳）", ("shoryuken", 8)),
    ("L04", "fire_spin", "覚醒の空中技（竜巻旋風脚・強化）", ("fireSpin", 8)),
    ("L05", "ult_rush", "覚醒スペシャル・前半", ("ultCharge", 2), ("ultRush", 6)),
    ("L06", "ult_finish", "覚醒スペシャル・後半", ("ultFinish", 8)),
]
for id_, slug, title, *groups in FLAME:
    frames = [f"{name}{i + 1}" for name, count in groups for i in range(count)]
    table.append(dict(id=id_, file=f"{id_}_awaken_{slug}.png", wave=3, title=title, kind="cells", set="awaken", cols=4, rows=2, frames=frames, derive=None))
for id_, slug, title in [("L07", "strike", "パンチとハイキックの炎"), ("L08", "ring", "後ろ回し蹴りの炎"), ("L09", "dragon", "昇竜拳の炎"),
                         ("L10", "whirl", "竜巻旋風脚の炎"), ("L11", "barrage", "スペシャルの炎・連打"), ("L12", "blast", "スペシャルの炎・大爆発")]:
    name = "fire" + slug.capitalize()
    table.append(dict(id=id_, file=f"{id_}_fx_fire_{slug}.jpg", wave=3, title=title, kind="fx", cols=4, rows=2, name=name))

body = "".join(f"\n---\n\n## {W_TITLE[w]}\n\n" + "\n".join(blocks[w]) for w in W_TITLE)
(OUT / "05_GEMINI_PROMPTS.md").write_text(head + body)
(OUT / "sheets.json").write_text(json.dumps(table, ensure_ascii=False, indent=1) + "\n")
from collections import Counter
print(len(table), Counter(t["kind"] for t in table), Counter(t["wave"] for t in table))
print("キャラのコマ", Counter(s["set"] for s in sheets for _ in s["frames"]), sum(len(s["frames"]) for s in sheets))
