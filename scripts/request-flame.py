#!/usr/bin/env python3
"""覚醒した主人公の「炎の技」の指示書を作る（前半＝動き、後半＝黒い背景の炎）

  python3 scripts/request-flame.py                 docs/2d/ref/flame/（Gemini に添付する見本）と
                                                   docs/2d/05_GEMINI_FLAME_1.txt（動き）・_2.txt（炎）を書き出す
  python3 scripts/request-flame.py --zip <出力先>  指示書と見本を、組ごとの zip にもまとめる

動きのポーズの見本は、できあがった覚醒の絵（src/assets/ps2/awaken/）から、炎の見本は下の SKETCH の下書きから作る。
"""
import json
import math
import random
import runpy
import sys
import zipfile
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / "docs/2d"
REF = DOCS / "ref/flame"
R2D = runpy.run_path(str(ROOT / "scripts/request-2d.py"))
AWAKEN = runpy.run_path(str(ROOT / "scripts/request-awaken.py"))
W, H = 480, 540  # 見本の 1 コマ
FLOOR = 500

SHOUT = "歯を食いしばり、前を鋭くにらむ。技を当てるコマは口を開けて叫ぶ。眉は太く濃く。"
# 番号: (題名, ポーズの見本のコマ（^数字 は地面から浮かせる高さ、r数字 は右へ傾ける角度）, 動き, 確かめる点)
MOVES = {
    "L01": ("覚醒コンボ1・2段目（パンチ・ハイキック）",
            ["omniCharge1", "omniRush1", "omniRush2", "getup4", "kickC1", "kickB4", "kickC3", "kickA4"],
            """1. 深く腰を落とし、右の拳を背中の後ろまで大きく引く。上体を強くひねる
2. 床をけって大きく踏み込み、右の拳を顔の高さへまっすぐ打ち抜く。腕は伸びきり、後ろ足も伸びる
3. 拳を伸ばしたまま、さらに前足へ体重を乗せる。上体が前へ倒れる
4. 拳を引き、次の蹴りへ向けて腰をひねる
5. 片足で立ち、蹴り足の膝を胸まで引き上げる
6. 蹴り足を、自分の頭より高くまっすぐ蹴り上げる。上体は後ろへ反る
7. 高く上げた足を前へ振り下ろし始める
8. 足を前へ着いて低く構える
1〜4がパンチ、5〜8がハイキック。どちらも、普通の打撃より体を大きく使う。""",
            ["2コマ目で、腕と後ろ足が一直線に伸びている", "6コマ目で、足が自分の頭より高く上がっている"]),
    "L02": ("覚醒コンボ3段目（後ろ回し蹴り）",
            ["omniCharge2", "backKick2", "kickD1", "kickD2", "kickC3", "kickC2", "kickA3", "kickD4"],
            """1. 低く沈み、腰と肩を大きくひねって力をためる
2. 背中を完全にこちらへ向けて回る。顔は肩ごしに前をにらむ
3. 背中を見せたまま、蹴り足の膝を高く引き上げる
4. 回りきる勢いで、かかとを顔の高さへまっすぐ打ち込む。足は水平より高く伸びきる
5. 足を伸ばしたまま、横へ大きく振り抜く。両腕は反対側へ開く
6. 蹴り足が腰の高さまで下がる
7. 膝をたたみ、体の正面が前へ戻る
8. 足を大きく開いて低く着地し、前をにらむ""",
            ["2・3コマ目で、裸の背中が見えている", "4コマ目で、足が水平より高く伸びきっている"]),
    "L03": ("覚醒コンボ4段目（昇竜拳）",
            ["jump1", "upper2", "upper3^20", "upper3^45", "backKick2^60", "jump4^45", "land1", "omniCharge2"],
            """1. 床すれすれまで深くしゃがみ、右の拳を腰の下に構える
2. 立ち上がりながら、右の拳を下からあごの高さへ突き上げる。左の拳は腰に引く
3. 右の拳を真上へ伸ばしきり、床から両足が離れる。左膝を高く上げる
4. 拳を真上へ突き上げたまま、体をひねって上昇する。体は拳から足先まで一直線
5. いちばん高い所。拳を真上に上げたまま体が回り、背中が見える
6. 拳を下ろし、両腕を広げて落ち始める
7. 深く膝を曲げて着地。片手を床につく
8. 立ち上がりながら、低く構える
3〜6は両足が床から離れている。右の拳を真上へ突き上げるアッパー。両手を上げない。
飛び上がる高さはゲーム側で足すので、体の大きさは変えず、上の段の人や画像の端に触れさせない。""",
            ["3・4・5コマ目で、右の拳だけが頭の真上へ伸びている", "3〜6コマ目で、両足が床から離れている"]),
    "L04": ("覚醒の空中技（竜巻旋風脚・強化）",
            [f"tatsumaki{i}" for i in range(1, 9)],
            """1. 右向き。蹴り足を右へ、水平より少し高く伸ばしきる
2. 右ななめ手前向き。蹴り足は右手前
3. 正面向き。蹴り足がカメラへ向かって伸びる
4. 左ななめ手前向き。蹴り足は左手前
5. 左向き。蹴り足を左へ、水平より少し高く伸ばしきる
6. 左ななめ後ろ向き。背中が見え始める
7. 真後ろ向き。背中が見える
8. 右ななめ後ろ向き。1コマ目へつながる
体が真上から見て45度ずつ回る、空中の回転蹴り。頭の位置は8コマとも同じ点に固定する。このシートだけは右向きの指定に従わず、コマごとの向きを守る。
足の向きは見本に合わせる。次の3つは見本より大きくする。
・両腕は胸の前で組まず、左右へ大きく広げ、回転の勢いで後ろへ流す
・上体を、蹴り足と反対側へ大きく倒す
・軸足は膝を曲げ、足先を高く引き上げる""",
            ["1コマ目から8コマ目へ、体が少しずつ回っている", "7コマ目で、背中が見えている", "両腕を大きく広げている（胸の前で組んでいない）"]),
    "L05": ("覚醒スペシャル・前半（溜めと全方位の連打）",
            ["omniCharge2", "omniFinish2", "omniRush1", "omniRush2", "omniRush3", "omniRush4", "kickB4", "kickD2"],
            """1. 足を大きく開いて深く腰を落とし、両拳を腰に引いて力をためる。うつむく
2. 胸を張り、両拳を左右へ開いて、天へ向かって叫ぶ
3. 大きく踏み込み、右の拳を前へ打ち抜く
4. 体を反対へひねり、左の拳を前へ打ち抜く
5. 右の拳を、斜め上へ突き上げる
6. 振り返り、右の拳を後ろ（左）へ打つ
7. 前へ、頭より高いハイキック
8. 体をひねり、足を横へ伸ばしきる回し蹴り
3〜8は速く繰り返す連打。1コマごとに体の向きと高さを大きく変え、全身で打つ。腕の残像は描かない。""",
            ["3〜8コマ目の姿勢が、6つとも全部違う", "腕が2本だけで、残像の腕が描かれていない"]),
    "L06": ("覚醒スペシャル・後半（とどめ）",
            ["jump1", "throw2^40", "jump3^60", "dashAtk2^30r40", "pickup1", "pickup1", "omniFinish2", "idle1"],
            """1. 床すれすれまで沈み、跳び上がる直前
2. 高く跳び上がり、右の拳を頭の後ろまで振りかぶる。体を弓なりに反らす
3. いちばん高い所。両膝を引きつけ、拳を振りかぶったまま下をにらむ
4. 頭から急降下しながら、右の拳を真下へ突き出す
5. 片膝をつき、右の拳を床へ打ち込む
6. 打ち込んだ姿勢のまま、顔だけを上げて前をにらむ
7. 立ち上がり、両腕を左右へ大きく開いて叫ぶ
8. 拳を胸の前に構え、静かに前をにらむ
2〜4は両足が床から離れている。""",
            ["2・3コマ目で、拳を頭の後ろへ振りかぶっている", "5・6コマ目で、右の拳が床についている"]),
}
# 番号: (題名, 内容, 確かめる点)
FIRES = {
    "L07": ("パンチとハイキックの炎",
            """1. 拳ほどの炎の玉が燃え上がる
2. 炎が右へ、槍のように一気に伸びる。先端は丸くふくらみ、後ろに長い尾を引く
3. 先端で大きく爆ぜ、星形に炎が飛び散る。いちばん大きく明るい
4. 炎がちぎれ、火の粉になって右へ流れる
5. 下から上へ振り上げる蹴りの、三日月形の炎の出始め。左下にある
6. 三日月の炎が、左下から右上へ大きく伸びる。外側のふちから炎が何本も立つ
7. 右上の先端で大きく燃え上がる。いちばん大きく明るい
8. 三日月がちぎれ、火の粉になって消える""", ["1〜4と5〜8が、それぞれ 出始め → 最大 → 消える 順になっている", "2コマ目の炎が右へ伸びている"]),
    "L08": ("後ろ回し蹴りの炎",
            """1. 左奥で、横に寝た輪の炎が燃え始める
2. 炎が輪の奥側を通り、右へ回り込む
3. 右端まで伸び、手前へ回り始める
4. 右側の先端が大きく燃え上がり、輪の3分の2がつながる
5. 炎の輪が一周つながる。いちばん大きく明るい。外側へ炎の舌が何本も吹き出す
6. 輪が外へ広がり、太い炎がちぎれ始める
7. 切れ切れの炎と火の粉になる
8. わずかな火の粉だけが残る
上から少し見下ろした、横長のつぶれた輪。輪の真ん中は人が立つので、黒く空けておく。""", ["輪の真ん中が黒く空いている", "5コマ目がいちばん大きい"]),
    "L09": ("昇竜拳の炎（範囲攻撃）",
            """1. 足元で炎が円く燃え広がる
2. 足元の輪から、炎が渦を巻いて立ち上がる。高さは画面のコマの半分
3. 炎の柱がらせんに巻き上がり、先端が龍の頭の形になる
4. 炎の龍が口を開け、体をくねらせて真上へ昇る。足元の輪が左右へ大きく広がる
5. いちばん大きい。炎の柱がコマの上から下まで届き、足元の輪から左右へ炎の壁が吹き出す
6. 龍の形が崩れ、柱が太い炎の渦になる
7. 柱が切れ切れになり、足元の輪が薄くなる
8. 火の粉が上へ舞う
龍は炎だけでできていて、実物の鱗や手足は描かない。柱の中心は人が重なるので、少し暗くしてよい。""", ["3・4・5コマ目で、炎の龍だと分かる", "5コマ目で、炎が左右にも大きく広がっている（範囲攻撃）"]),
    "L10": ("竜巻旋風脚の炎",
            """1〜8. 人を包んで回る、炎の竜巻。上が広く下が細い、つぶれた渦を4段重ねた形
・1コマごとに、渦の炎の筋を少しずつ同じ向きへ回す
・腰の高さの段がいちばん太く、左右へ大きく広がる。先端から長い炎の尾を引く
・8コマ目の次に1コマ目へ戻ってもつながる、途切れない繰り返しにする
・大きさと明るさは8コマとも同じ
・中心は人が重なるので、暗めに空けておく""", ["8コマとも、同じ大きさの竜巻になっている", "炎の筋の位置が、1コマごとに変わっている"]),
    "L11": ("スペシャルの炎・連打",
            """1〜8. 中心から全方位へ打ち出される、炎の拳圧の嵐
・1コマに6〜8本。先が丸く、後ろが細い、彗星のような炎のかたまり
・1コマごとに、飛ぶ向きと長さを変える。前後左右と上へ、まんべんなく飛ばす
・炎のかたまりの間を、細い炎と火の粉が埋める。丸い輪や花のような、整った形にしない
・8コマ目の次に1コマ目へ戻ってもつながる繰り返しにする
・中心は人が重なるので、暗めに空けておく
手や拳の形は描かず、炎のかたまりだけにする。""", ["8コマで、炎の飛ぶ向きが全部違う", "手や拳が描かれていない"]),
    "L12": ("スペシャルの炎・大爆発",
            """1. 床の1点が白く光り、細い炎が左右へ走る
2. 白く輝く玉がふくらみ、足元に炎の輪が広がる
3. 太い炎の柱が噴き上がり、左右へ炎の波が走る
4. きのこのようにふくらむ大爆発。白い中心のまわりを、黄・オレンジ・赤の炎が包む
5. いちばん大きい。コマいっぱいに広がり、何本もの炎の龍がうねって外へ飛び出す
6. 中心が暗くなり、炎の輪となって外へ広がる
7. 炎がちぎれ、煙と火の粉が混じる
8. 火の粉が静かに落ちる
どのコマも、爆発の根元はコマの下から10分の1の高さ、左右の中央にそろえる。""", ["1コマ目から5コマ目へ、だんだん大きくなっている", "5コマ目が、6枚のどの炎よりも派手に見える"]),
}


# ---- 動きのポーズの見本
def poses(number, frames):
    meta = json.loads((ROOT / "src/assets/ps2/cells.json").read_text())
    page = Image.new("RGBA", (W * 4, H * 2))
    for i, name in enumerate(frames):
        name, _, lift = name.partition("^")
        lift, _, turn = lift.partition("r")
        key = f"awaken/{name}" if f"awaken/{name}" in meta else f"player/{name}"
        cell = Image.open(ROOT / f"src/assets/ps2/{key}.webp").convert("RGBA")
        k = 4.9 / meta[key]["density"]
        cell = cell.resize((round(cell.width * k), round(cell.height * k)), Image.LANCZOS)
        if turn:
            cell = cell.rotate(-int(turn), expand=True, resample=Image.Resampling.BICUBIC)
            cell = cell.crop(cell.getbbox())
        foot = round(meta[key]["ay"] * k) if not lift else cell.height
        page.alpha_composite(cell, (round(i % 4 * W + (W - cell.width) / 2), i // 4 * H + FLOOR - foot - int(lift or 0)))
    page = AWAKEN["flat"](page, 105)
    label(page, number, 90)
    return page


def label(page, number, fill):
    ImageDraw.Draw(page).text((14, 8), number, fill=fill, font=ImageFont.load_default(size=40))


# ---- 炎の下書き
class Fire:
    """1 コマ分の炎。根元から先へ細くなる炎の舌を、赤 → オレンジ → 黄 → 白の順に重ねる"""

    def __init__(self, seed):
        self.rnd, self.tongues = random.Random(seed), []

    def tongue(self, x, y, angle, length, width):
        self.tongues.append((x, y, angle, length, width, self.rnd.uniform(-0.5, 0.5)))

    def along(self, points, width, length, lean):
        """点の並びに沿って炎を立てる。lean(i 0〜1, 進む向き) が炎のなびく向き"""
        n = len(points)
        for i, (x, y) in enumerate(points):
            u = i / max(1, n - 1)
            a, b = points[max(0, i - 1)], points[min(n - 1, i + 1)]
            way = math.atan2(b[1] - a[1], b[0] - a[0])
            size = width(u)
            self.tongue(x, y, lean(u, way) + self.rnd.uniform(-0.3, 0.3), length(u) * self.rnd.uniform(0.6, 1.2), size)

    def embers(self, cx, cy, rx, ry, count):
        for _ in range(count):
            a, r = self.rnd.uniform(0, math.tau), math.sqrt(self.rnd.random())
            self.tongue(cx + math.cos(a) * rx * r, cy + math.sin(a) * ry * r, -math.pi / 2, self.rnd.uniform(8, 26), self.rnd.uniform(3, 7))

    def draw(self):
        page = Image.new("RGB", (W, H))
        d = ImageDraw.Draw(page)
        for k, color in ((1, (150, 22, 4)), (0.76, (240, 92, 10)), (0.5, (255, 190, 50)), (0.26, (255, 246, 205))):
            for x, y, angle, length, width, bend in self.tongues:
                left, right = [], []
                for s in range(9):
                    u = s / 8
                    a = angle + bend * u
                    px, py = x + math.cos(a) * length * k * u, y + math.sin(a) * length * k * u
                    half = width * k * (1 - u) ** 0.8 * (1 + 0.5 * math.sin(u * math.pi))
                    left.append((px - math.sin(a) * half, py + math.cos(a) * half))
                    right.append((px + math.sin(a) * half, py - math.cos(a) * half))
                d.ellipse((x - width * k, y - width * k, x + width * k, y + width * k), fill=color)
                d.polygon(left + right[::-1], fill=color)
        return page.filter(ImageFilter.GaussianBlur(1.6))


def ring(cx, cy, rx, ry, start, end, n):
    return [(cx + math.cos(a) * rx, cy + math.sin(a) * ry) for a in (start + (end - start) * i / (n - 1) for i in range(n))]


UP = -math.pi / 2


def dragon(f, top, sway=70, width=30, base=490):
    """らせんに昇る炎。いちばん上を龍の頭の形にする"""
    n = 46
    body = [(240 + math.sin(i / n * 11) * sway * (1 - 0.45 * i / n), base - (base - top) * i / n) for i in range(n)]
    f.along(body, lambda u: width * (1.1 - 0.5 * u), lambda u: 60, lambda u, way: way + math.pi + 0.7 * (-1) ** int(u * 40))
    x, y = body[-1]
    f.tongue(x, y, UP + 0.75, 74, 27)  # 上あご
    f.tongue(x + 6, y + 14, UP + 1.5, 54, 17)  # 下あご
    f.tongue(x - 12, y - 6, UP - 0.6, 70, 11)  # 角
    f.tongue(x - 20, y + 8, UP - 1.0, 62, 10)


def sketch(number, i):
    f, r = Fire(f"{number}{i}"), random.Random(f"{number}-{i}")
    out = lambda u, way: way - math.pi / 2  # noqa: E731
    if number == "L07" and i < 4:
        if i == 0:
            f.along(ring(150, 270, 20, 20, 0, math.tau, 12), lambda u: 24, lambda u: 60, lambda u, way: math.pi + (u - 0.5))
        elif i < 3:
            tip = (360, 340)[i - 1]
            f.along([(90 + (tip - 90) * s / 13, 270) for s in range(14)], lambda u: 8 + 34 * u, lambda u: 100, lambda u, way: math.pi + 0.3 * (-1) ** int(u * 13))
            for a in range(0, 14 if i == 2 else 0):
                f.tongue(tip, 270, a / 14 * math.tau, r.uniform(90, 150), 24)
        else:
            f.embers(320, 270, 130, 110, 40)
    elif number == "L07":
        s, e = ((2.3, 1.5), (2.4, 0.1), (2.0, -0.6), (1.2, -0.8))[i - 4]
        n = (8, 22, 24, 9)[i - 4]
        f.along(ring(190, 230, 190, 200, s, e, n), lambda u: (18, 34, 38, 12)[i - 4] * math.sin(math.pi * (0.12 + 0.8 * u)), lambda u: 40 + 70 * u, lambda u, way: way + math.pi - 0.6)
        if i == 6:
            for a in range(10):
                f.tongue(345, 120, a / 10 * math.tau, r.uniform(50, 90), 20)
        if i == 7:
            f.embers(300, 200, 130, 160, 34)
    elif number == "L08":
        s, e = ((3.4, 4.4), (3.5, 5.6), (3.8, 6.6), (3.9, 8.0), (3.4, 9.7), (3.4, 9.7), (3.4, 9.7), (3.4, 9.7))[i]
        k = (1, 1, 1, 1, 1.06, 1.14, 1.18, 1.2)[i]
        n = (10, 18, 24, 32, 46, 30, 16, 0)[i]
        if n:
            f.along(ring(240, 290, 175 * k, 62 * k, s, e, n), lambda u: (16, 20, 24, 28, 32, 24, 12)[i] * (0.4 + 0.7 * u if i < 4 else 1), lambda u: 70 if i < 5 else 50, lambda u, way: way - math.pi * 0.72 if i > 3 else way + math.pi - 0.5)
        if i > 4:
            f.embers(240, 270, 215, 110, 26)
    elif number == "L09":
        spread = (90, 110, 130, 175, 205, 200, 190, 0)[i]
        if spread:
            f.along(ring(240, 485, spread, 24, 0, math.tau, (26, 26, 28, 34, 40, 30, 12, 0)[i]), lambda u: (13, 14, 15, 17, 20, 14, 8)[i], lambda u: (50, 60, 60, 80, 130, 70, 40)[i], lambda u, way: UP + (0.5 if way < 0 else -0.5) * (0.3 if i < 4 else 0.7))
        if 1 <= i <= 4:
            dragon(f, (270, 170, 100, 85)[i - 1], (40, 55, 70, 85)[i - 1], (22, 26, 30, 40)[i - 1])
        if i in (5, 6):
            f.along([(240 + math.sin(s * 0.9) * 60, 470 - s * 15) for s in range(26 if i == 5 else 12)], lambda u: 36 if i == 5 else 16, lambda u: 90, lambda u, way: UP)
        if i > 4:
            f.embers(240, 270, 150, 220, 24 + 8 * (i - 5))
    elif number == "L10":
        for y, rx, ry, w in ((110, 190, 34, 17), (220, 215, 46, 30), (330, 160, 34, 19), (430, 95, 22, 14)):
            for arm in range(2):
                s = -i * math.pi / 8 + arm * math.pi + y * 0.01
                f.along(ring(240, y, rx * 0.94, ry, s, s + 2.5, 18), lambda u: w * (1 - 0.8 * u), lambda u: w * 2.6, lambda u, way: way - 0.3)
    elif number == "L11":
        for a in range(20):
            angle = a / 20 * math.tau + r.uniform(-0.25, 0.25)
            far = r.uniform(80, 170)
            f.tongue(240 + math.cos(angle) * far, 270 + math.sin(angle) * far, angle, r.uniform(20, 60), r.uniform(4, 9))
        for a in range(8):
            angle = a / 8 * math.tau + i * 0.95 + r.uniform(-0.3, 0.3)
            far = r.uniform(120, 215)
            f.tongue(240 + math.cos(angle) * far, 270 + math.sin(angle) * far, angle + math.pi, far * 0.72, r.uniform(20, 34))
    elif number == "L12":
        base = 486
        wide = (90, 130, 200, 205, 215, 215, 200, 0)[i]
        if wide:
            f.along(ring(240, base - 8, wide, 20, 0, math.tau, (16, 24, 36, 36, 36, 34, 16, 0)[i]), lambda u: (6, 12, 18, 18, 18, 18, 9)[i], lambda u: (20, 40, 70, 80, 90, 80, 40)[i], lambda u, way: UP)
        if i in (0, 1):
            for a in range(9):
                f.tongue(240, base - 30 * i, a / 9 * math.tau, (40, 110)[i], (14, 48)[i])
        if i == 2:
            f.along([(240, base - s * 17) for s in range(23)], lambda u: 58 - 22 * u, lambda u: 100, lambda u, way: UP + 0.5 * (-1) ** int(u * 22))
        if i in (3, 4):
            f.along([(240, base - s * 15) for s in range(14)], lambda u: 52, lambda u: 70, lambda u, way: UP + 0.6 * (-1) ** int(u * 13))
            reach = (105, 135)[i - 3]
            for _ in range(70):
                angle, far = r.uniform(0, math.tau), reach * math.sqrt(r.random())
                f.tongue(240 + math.cos(angle) * far, 215 + math.sin(angle) * far * 0.85, angle + r.uniform(-0.4, 0.4), r.uniform(40, 95), r.uniform(20, 46))
        if i == 4:
            for a in (-2.9, -2.2, -0.95, -0.25):
                path = [(240 + math.cos(a) * s * 11 + math.sin(s * 0.8) * 18, 230 + math.sin(a) * s * 11 + math.cos(s * 0.8) * 18) for s in range(9, 20)]
                f.along(path, lambda u: 17 - 4 * u, lambda u: 40, lambda u, way: way + math.pi - 0.6)
                x, y = path[-1]
                f.tongue(x, y, a + 0.4, 40, 14)
                f.tongue(x, y, a - 0.5, 34, 10)
        if i in (5, 6):
            f.along(ring(240, 230, 190, 180, 0, math.tau, (36, 14)[i - 5]), lambda u: (24, 14)[i - 5], lambda u: 60, out)
        if i > 4:
            f.embers(240, 270, 215, 220, 34)
    return f.draw()


def fires(number):
    page = Image.new("RGB", (W * 4, H * 2))
    for i in range(8):
        # となりの炎に触れないよう、少し縮めて置く
        page.paste(sketch(number, i).resize((round(W * 0.86), round(H * 0.86)), Image.LANCZOS), (round((i % 4 + 0.07) * W), round((i // 4 + 0.09) * H)))
    label(page, number, (150, 150, 150))
    return page


# ---- 指示書
FIRE_RULES = """【やること】
炎の下書きに並んだ8つの炎を、日本の2D格闘ゲームの超必殺技のような、派手で美しい炎に描き直す。
炎の大きさ・広がる向き・並ぶ位置は、下書きの同じ番号のコマに合わせる。下書きは雑な形なので、炎の質はまねず、ずっと細かく豪華に描く。

【絵柄】手描きのアニメ調の炎。
・中心から外へ、白 → 明るい黄 → オレンジ → 深い赤 の順に色を変える
・炎の舌は先がとがり、くるりと巻いた形。太い炎と細い炎を混ぜ、勢いのある流れを作る
・色の段をはっきり分けた、くっきりした塗り。まわりに火の粉を散らす
・写真のような炎、ぼやけた煙、3DCG風、ドット絵にはしない
・L07 から L12 まで、同じ人が描いたように、色と描き方をそろえる

【構成】16:9 の1枚に、横4つ×縦2つ＝8つ。左上から右へ1〜4、下段が5〜8。1つの炎が8コマで動く。
・8つとも同じ縮尺。小さい炎のコマを拡大しない
・となりの炎や画像の端に触れさせない
【背景】完全な黒（#000000）の1色で塗りつぶす。透明や白にしない。黒い所がゲームでは透明になる。
【禁止】人物・手・足・武器は描かない（人物の絵は別にあり、ゲーム側で重ねる）。枠線・番号・文字・床も描かない。
画像はいちばん大きいサイズで出力する。"""
FIRE_CHECK = """・炎が8つあり、上に4つ、下に4つで並んでいる
・白い中心、黄、オレンジ、赤の色の段がはっきりした、手描きの炎になっている
・8つの炎の大きさと位置が、下書きの同じ番号のコマと同じ
・人物・手・足が1つも描かれていない
・炎が、となりの炎や画像の端に触れていない
・背景が完全な黒。灰色や、模様や、白い背景になっていない
・番号・文字・枠線・床が残っていない"""


def fire_text(text):
    """人物用の共通の指示書を、炎用に書き換える"""
    for a, b in (
        ("・style_awaken.jpg ＝ 絵柄と人物の見本（色つき）。顔・髪・服・色・線・塗り方は、いつもこの絵に合わせる\n", ""),
        ("pose_L00.jpg ＝ ポーズの見本（白黒の下書き）。左上に番号が書いてある。姿勢と並べ方だけを使い、色・質感・服の形はまねない",
         "fire_L00.jpg ＝ 炎の下書き。左上に番号が書いてある。大きさ・向き・並べ方だけを使う"),
        ("その番号のポーズの見本と style_awaken.jpg を必ず見直し、この2枚を元に描く。前に作った画像は元にしない",
         "その番号の炎の下書きを必ず見直し、それを元に描く。色と描き方だけは、最初に作った L07 の炎にそろえる"),
        ("1枚の画像の中に8人を並べる", "1枚の画像の中に、8つの炎を並べる"),
        ("その番号の【表情】【動き】", "その番号の【動き】"),
        ("見本から最初から作り直す", "下書きから最初から作り直す"),
    ):
        assert text.count(a) == 1, a
        text = text.replace(a, b)
    head, tail = text.split("5. 共通の確認\n", 1)
    line = "=" * 40
    return head + "5. 共通の確認\n" + line + "\n" + FIRE_CHECK + "\n\n" + line + "\n6." + tail.split("6.", 1)[1]


def main():
    REF.mkdir(parents=True, exist_ok=True)
    prompt = R2D["PROMPT"]
    rules = prompt[prompt.index("【やること】"):prompt.index("【人物】")] + AWAKEN["PERSON"].replace("@K08@", "")
    rules += "・ポーズの見本は大まかな目安。見本と【動き】の文が違うときは、文に合わせる\n" + prompt[prompt.index("【構成】"):]
    rules = rules.replace("2枚目に並んだ", "ポーズの見本に並んだ").replace("2枚目", "ポーズの見本").replace("1枚目", "絵柄の見本")
    rules = rules.replace("（ゲーム側で重ねるため）", "（炎は、あとで別の画像として作り、ゲーム側で重ねる）")
    style = DOCS / "ref/awaken/style_awaken.jpg"
    base = (R2D["AUTO"].replace("style_player.jpg", "style_awaken.jpg").replace("pose_D00_〇〇.jpg", "pose_L00.jpg").replace("D00", "L00")
            .replace("姿勢と並べ方だけを使い、色と質感はまねない", "姿勢と並べ方だけを使い、色・質感・服の形はまねない"))
    for part, jobs in enumerate((MOVES, FIRES), 1):
        numbers, body, refs = list(jobs), [], []
        for i, (number, job) in enumerate(jobs.items(), 1):
            ref = REF / f"{'pose' if part == 1 else 'fire'}_{number}.jpg"
            (poses(number, job[1]) if part == 1 else fires(number)).save(ref, quality=88)
            refs.append(ref)
            move, look = job[-2:]
            body.append(f"■ {i}枚目　{number}　{job[0]}\n【使う{'ポーズの見本' if part == 1 else '炎の下書き'}】{ref.name}（左上に {number} と書いてある画像）\n"
                        + (f"【表情】{SHOUT}\n" if part == 1 else "") + f"【動き】\n{move}\n【確かめる点】\n" + "\n".join("・" + x for x in look))
        if part == 1:
            text = base.replace("主人公の画像を", "上半身裸の主人公（覚醒した姿）の、必殺の動きの画像を")
            text = text.replace("・腕は2本、足は2本\n", "・上半身が裸で、襟・袖口・上着の裾が残っていない\n・腕は2本、足は2本\n").replace("@RULES@", rules)
            text = text.replace("ポーズの見本の同じ番号のコマと同じ\n", "ポーズの見本の同じ番号のコマと同じ（【動き】の文に別の指定がある所は、文のとおり）\n")
        else:
            text = fire_text(base.replace("主人公の画像を", "主人公の技に重ねる炎の画像を")).replace("@RULES@", FIRE_RULES)
        text = text.replace("@PART@", "覚醒の炎の技・" + ("前半：動き" if part == 1 else "後半：炎")).replace("@COUNT@", str(len(numbers)))
        text = text.replace("@ORDER@", " → ".join(numbers)).replace("@FIRST@", numbers[0]).replace("@LAST@", numbers[-1]).replace("@JOBS@", "\n\n".join(body))
        out = DOCS / f"05_GEMINI_FLAME_{part}.txt"
        out.write_text(text, encoding="utf-8")
        files = [out, *([style] if part == 1 else []), *refs]
        print(f"{out.relative_to(ROOT)}: {len(numbers)} 枚分、{len(text)} 字、添付 {len(files)} 個")
        if "--zip" in sys.argv:
            with zipfile.ZipFile(Path(sys.argv[sys.argv.index("--zip") + 1]) / f"gemini_flame_{part}_{'motion' if part == 1 else 'fire'}.zip", "w") as z:
                for f in files:
                    z.write(f, f.name)


if __name__ == "__main__":
    main()
