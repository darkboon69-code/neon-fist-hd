#!/usr/bin/env python3
"""敵とボスの「2D・コマ増量」素材の指示書を作る（request-awaken.py の敵版。1人につき1組）

  python3 scripts/request-foes.py                 docs/2d/ref/foes/（Gemini に添付する見本）と
                                                  docs/2d/04_GEMINI_FOE_<順番>_<名前>.txt を書き出す
  python3 scripts/request-foes.py --zip <出力先>  指示書と見本を、1人ずつの zip にもまとめる

番号は docs/ps2/sheets.json と同じ（E01 → assets/ps2/E01_grunt_walk.png）。動きの文は 05_GEMINI_PROMPTS.md から取る。
ポーズの見本は、覚醒した主人公の絵から顔を消した人形と、今のゲームにある敵の絵から作る。
"""
import json
import re
import runpy
import sys
import zipfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from build_single_html import components
from ps2_assets import HEIGHT

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / "docs/2d"
REF = DOCS / "ref/foes"
R2D = runpy.run_path(str(ROOT / "scripts/request-2d.py"))
HERO = json.loads((ROOT / "src/assets/ps2/cells.json").read_text())
FOE = json.loads((ROOT / "src/assets/hd/cells.json").read_text())
# 見本の 1 コマは 480×540。論理座標 72 の人を、この倍率で描く
PX = 4.9

WALK = [f"walk{i}" for i in range(1, 9)]
KICK = ["kickC1", "kickC2", "kickA3", "getup4"]
IDLE = ["@idle"] * 4
DAMAGE = ["@hurt", "hurtLow1", "hurtHigh2", "air1", "air2", "@down", "@getup", "rise4"]
KICK_LOOK = "6コマ目で、足の裏を腹の高さへ突き出している"
SPIN_LOOK = "5〜8コマ目で、体が 右 → 正面 → 左 → 後ろ と回っている"
# 名前: (添付の呼び名, 人物の決まり, 絵柄の見本に並べる絵, {番号: (ポーズの見本のコマ, 確かめる点)})
# コマの頭の @ は今のゲームの敵の絵、< は左右反転、^ は逆さ。何もなければ覚醒した主人公の絵を人形にする
CAST = {
    "grunt": ("チンピラ", "ナイフや武器は持たない。", ["idle", "attack", "walk2"], {
        "E01": (WALK, None),
        "E02": (IDLE + ["straight1", "@attack", "straight3", "getup4"], ["5コマ目で拳を耳の後ろまで引き、6コマ目で伸ばしきっている"]),
        "E03": (["omniRush4", "omniRush2", "straight3", "getup4", "dash1", "kickB2", "dashAtk3", "getup4"], ["2コマ目は横から振る拳、6コマ目はすねの高さの低い蹴り"]),
        "E04": (DAMAGE, None)}),
    "knife": ("ナイフ使い", "ナイフは右手に1本だけ。長さと形は8人とも同じ。6コマ目で倒れても手から離さない。", ["idle", "walk1", "walk2"], {
        "E05": (WALK, None),
        "E06": (IDLE + ["omniCharge2", "omniRush1", "omniRush2", "omniCharge1"], ["6コマ目で、ナイフを胸の高さへまっすぐ突き出している", "ナイフの軌跡の線が描かれていない"]),
        "E07": (["omniFinish1", "omniRush2", "omniFinish2", "@idle", "jump1", "jump3", "land1", "@idle"], ["1コマ目で、ナイフを反対側の肩へ振りかぶっている", "6コマ目で、両足が地面から離れている"]),
        "E08": (DAMAGE, None)}),
    "heavy": ("巨漢", "ポーズの見本の人より、肩・胸・腕・足をずっと太く描く。体の太さは8人とも絵柄の見本に合わせる。", ["idle", "attack", "walk2"], {
        "E09": (WALK, None),
        "E10": (IDLE + ["@attack", "omniRush2", "backKick2", "omniCharge1"], ["5コマ目で、右腕を大きく振りかぶっている", "7コマ目で、背中が少し見えている"]),
        "E11": (["kickC1", "dashAtk3", "omniCharge2", "omniCharge1", "hurtLow1", "omniFinish2", "omniFinish2", "omniFinish1"], ["1コマ目で、膝を腰より高く上げている", "7コマ目で、口を開けて叫んでいる"]),
        "E12": (DAMAGE, None)}),
    "speed": ("俊敏型", "鉢巻きの長い端は、頭の後ろへなびく。", ["idle", "walk1", "attack"], {
        "E13": ([f"dash{i}" for i in range(1, 9)], None),
        "E14": (IDLE + ["land1", "dashAtk2", "omniRush1", "omniCharge2"], ["6コマ目で、拳を前へ伸ばして飛び出している"]),
        "E15": (["jump1", "@attack", "jump4", "getup3", "hurtHigh1", "^rise1", "jump3", "land1"], ["2コマ目は、空中で片足を前へ伸ばした飛び蹴り", "6コマ目で、頭が下・足が上の逆さになっている"]),
        "E16": (DAMAGE, None)}),
    "bancho": ("番長", "学ランの長い裾は、動きに合わせて揺れる。学ランはどのコマでも着たまま。", ["idle", "attack", "walk2"], {
        "B01": (WALK, None),
        "B02": (IDLE + KICK, [KICK_LOOK]),
        "B03": (["omniRush4", "@attack", "straight3", "getup4", "throw2", "pickup1", "pickup1", "omniCharge2"], ["5コマ目で、組んだ両手を頭の上へ振り上げている", "6コマ目で、組んだ両手が地面についている"]),
        "B04": (["jump1", "dash4", "dash8", "dash1", "omniFinish1", "grab1", "throw4", "@idle"], ["2〜4コマ目で、肩を前に出して走っている", "2コマ目と4コマ目で、前に出ている足が入れ替わっている"]),
        "B05": (["omniFinish1", "omniFinish1", "jump3", "land1", "hurtLow1", "omniFinish1", "omniFinish2", "omniCharge2"], ["1・2コマ目で、両腕で顔を守っている", "7コマ目で、口を開けて叫んでいる"]),
        "B06": (DAMAGE, None)}),
    "yojimbo": ("用心棒", "日本刀は1本だけ。長さと反りは8人とも同じ。鞘はいつも腰にある。ポーズの見本にある棒は刀として描く。", ["idle", "walk2", "hurt"], {
        "B07": (WALK, ["刀の持ち方と角度が、8人とも同じ"]),
        "B08": (IDLE + KICK, [KICK_LOOK, "5〜8コマ目でも、刀を片手に持ったまま"]),
        "B09": (["pipeSwing1", "pipeSwing2", "pipeSwing3", "bokkenIdle1", "bokkenSwing1", "bokkenSwing2", "bokkenSwing2", "bokkenIdle1"], ["2コマ目は横一文字、6コマ目は上からの振り下ろし", "刀の長さが8人とも同じ"]),
        "B10": (["omniCharge2", "dash4", "dash8", "dash1", "pipeSwing2", "omniFinish2", "<pipeSwing2", "backKick2"], [SPIN_LOOK, "1〜4コマ目は、刀が鞘に入っている"]),
        "B11": (["bokkenIdle1", "hurtHigh2", "jump3", "getup3", "throw4", "@idle", "bokkenIdle1", "bokkenIdle1"], ["1・2コマ目で、刀を横にして顔の前で受けている", "3コマ目で、両足が地面から離れている"]),
        "B12": (DAMAGE, None)}),
    "sosui": ("総帥", "長衣の裾と金の帯は、動きに合わせて揺れる。長衣のまわりに赤い炎や光は1つも描かない。", ["walk2", "down", "getup"], {
        "B13": (WALK, None),
        "B14": (["@walk2"] * 4 + KICK, [KICK_LOOK]),
        "B15": (["straight1", "omniRush2", "omniRush2", "getup4", "omniRush3", "pickup1", "pickup1", "omniCharge2"], ["2コマ目は、拳ではなく開いた掌を突き出している", "6コマ目で、掌が地面についている"]),
        "B16": (["jump1", "dashAtk2", "dashAtk2", "dashAtk2", "omniFinish2", "omniFinish2", "<omniFinish2", "backKick2"], [SPIN_LOOK, "2〜4コマ目は右向きの低い姿勢"]),
        "B17": (["grab1", "grab1", "jump3", "getup4", "@walk2", "grab1", "kickC1", "omniCharge2"], ["1・2コマ目で、開いた掌を前に出して受けている", "7コマ目で、片足を高く上げている"]),
        "B18": (["@getup", "@getup", "pickup1", "@walk2", "omniFinish2", "omniFinish2", "omniCharge1", "grab1"], ["1コマ目から4コマ目へ、少しずつ立ち上がっている", "6コマ目で、天を仰いで叫んでいる", "8人とも、長衣が破れていない"]),
        "B19": (DAMAGE, None)}),
}
WALK_MOVE = """1〜8. ポーズの見本の同じ番号のコマと、同じ足の位置
1コマ目と5コマ目では、前に出ている足が左右で入れ替わっている。同じ足にしない。
8コマ目の次に1コマ目へ戻ってもつながる動きにする。頭の高さの上下はわずかにする。
"""
# 歩きのうち、腕を人形と変えるもの
ARMS = {
    "E05": "腕は人形に合わせない。右手のナイフを胸の前に構えたまま、少しかがんで歩く。\n",
    "B07": "上半身は人形に合わせない。8人とも、絵柄の見本と同じく両手で刀を前に構えたまま、足だけを動かす。\n",
    "B13": "腕は人形に合わせない。8人とも、両手を腰の後ろで組む。\n",
}
WALK_LOOK = ["1コマ目と5コマ目で、前に出ている足が入れ替わっている", "8人とも、足の形が全部違う"]
DAMAGE_LOOK = ["6コマ目は、頭が左・足が右の仰向け", "3コマ目に、つかんでいる相手の手が描かれていない"]
IDLE_LOOK = "上段の4人の足の形と幅が、同じに見える（ほとんど同じ絵で正解）"
FACE = "敵らしい険しい顔で、前を鋭くにらむ。攻撃するコマは歯を食いしばるか、口を開けて叫ぶ。"
HURT_FACE = "1〜6コマ目は痛みに顔をゆがめる。7・8コマ目は前をにらむ。"


def prompts():
    """05_GEMINI_PROMPTS.md から、番号ごとの題名・人物・動き"""
    text, found = (ROOT / "docs/ps2/05_GEMINI_PROMPTS.md").read_text(encoding="utf-8"), {}
    for m in re.finditer(r"^### ([EB]\d\d)　(.*?)\n.*?```text\n(.*?)```", text, re.S | re.M):
        person = re.search(r"【人物】(.*)", m[3])[1]
        found[m[1]] = (m[2], person, m[3][m[3].index("【動き】"):].split("\n", 1)[1].strip())
    return found


# ---- ポーズの見本
# 頭の中心（絵の左上からのピクセル）。ここにない絵は、いちばん上にあるものを頭とみなす
HEAD = {
    "air1": (18, 55), "air2": (24, 55), "bokkenSwing1": (82, 53), "hurtHigh1": (32, 25), "throw2": (94, 34),
    "omniRush3": (81, 28), "pipeSwing1": (92, 52), "rise1": (24, 53),
}


def draft(image, dark=105):
    """色のついた明るい所を平らにし、全体を淡くした下書き"""
    page = Image.new("RGBA", image.size, "white")
    page.alpha_composite(image)
    gray = np.asarray(page.convert("L")).astype(float)
    rgb = np.asarray(page.convert("RGB")).astype(int)
    gray[(rgb.max(2) - rgb.min(2) > rgb.max(2) * 0.22) & (rgb.max(2) > dark)] = 214
    gray = np.clip(gray * 0.8 + 50, 0, 255).astype("uint8")
    out = Image.fromarray(gray).convert("RGBA")
    out.putalpha(image.getchannel("A"))
    return out


def hero(name):
    """覚醒した主人公の絵から作る、顔のない人形"""
    set_ = "awaken" if f"awaken/{name}" in HERO else "player"
    image = Image.open(ROOT / f"src/assets/ps2/{set_}/{name}.webp").convert("RGBA")
    info = HERO[f"{set_}/{name}"]
    if name in HEAD:
        x, y = HEAD[name]
    else:
        solid = np.asarray(image)[..., 3] > 128
        top = int(np.argmax(solid.any(1)))
        x, y = np.nonzero(solid[top + 4:top + 24])[1].mean(), top + 29
    # 端にある頭が切れないよう、まわりに余白を足す
    page = Image.new("RGBA", (image.width + 60, image.height + 60))
    page.alpha_composite(draft(image), (30, 30))
    info = info | {"ay": info["ay"] + 30}
    size = (20, 29) if name not in HEAD or name in ("bokkenSwing1", "throw2", "pipeSwing1") else (26, 23)
    x, y = x + 30, y + 30
    d = ImageDraw.Draw(page)
    d.ellipse((x - size[0] - 4, y - size[1], x + size[0] + 4, y + size[1]), fill=(225, 225, 225, 255), outline=(60, 60, 60, 255), width=3)
    return page, info


def figure(set_, name):
    mark, name = (name[0], name[1:]) if name[0] in "@<^" else ("", name)
    if mark == "@":
        info = FOE[f"{set_}/{name}"]
        image, tall = draft(art(set_, name), 60), HEIGHT[set_]
    else:
        (image, info), tall = hero(name), 72
    k = PX * 72 / tall / info["density"]
    image = image.resize((round(image.width * k), round(image.height * k)), Image.LANCZOS)
    if mark == "<":
        image = image.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    if mark == "^":
        image = image.rotate(75, expand=True, resample=Image.Resampling.BICUBIC)
    lift = 90 if mark == "^" or name in ("jump3", "air1") else 45 if name == "air2" else 0
    return image, round(info["ay"] * k) if mark != "^" else image.height, lift


def pose(set_, number, frames):
    page = Image.new("RGBA", (1920, 1080), "white")
    for i, name in enumerate(frames):
        image, foot, lift = figure(set_, name)
        left, top, right, _ = image.getbbox()
        page.alpha_composite(image, (round(i % 4 * 480 + 240 - (left + right) / 2), i // 4 * 540 + 500 - foot - lift))
    ImageDraw.Draw(page).text((14, 8), number, fill=(90, 90, 90), font=ImageFont.load_default(size=40))
    return page.convert("L")


def art(set_, name):
    """今のゲームの敵の絵。総帥は、体のまわりの炎を外側から消す"""
    image = Image.open(ROOT / f"src/assets/hd/{set_}/{name}.webp").convert("RGBA")
    if set_ != "sosui":
        return image
    if name == "walk2":
        d = ImageDraw.Draw(image)
        d.polygon([(0, 95), (52, 95), (57, 126), (43, 153), (20, 174), (5, 192), (0, 192)], fill=(0, 0, 0, 0))
        d.polygon([(144, 172), (157, 172), (157, 215), (153, 205)], fill=(0, 0, 0, 0))
    a = np.asarray(image).copy()
    rgb = a[..., :3].astype(int)
    fire = (a[..., 3] < 250) | ((rgb[..., 0] > 165) & (rgb[..., 0] - rgb[..., 1] > 45) & (rgb[..., 2] > rgb[..., 1] - 12))
    clear = np.pad(a[..., 3] < 20, 1, constant_values=True)
    fire = np.pad(fire, 1, constant_values=True)
    for _ in range(200):
        wide = clear.copy()
        wide[1:] |= clear[:-1]
        wide[:-1] |= clear[1:]
        wide[:, 1:] |= clear[:, :-1]
        wide[:, :-1] |= clear[:, 1:]
        wide &= fire | clear
        if (wide == clear).all():
            break
        clear = wide
    a[clear[1:-1, 1:-1]] = 0
    # 体から離れた火の粉を消す
    labels = components(a[..., 3] > 60)
    ids, counts = np.unique(labels[labels > 0], return_counts=True)
    a[labels != ids[counts.argmax()]] = 0
    return Image.fromarray(a)


def style(set_, frames):
    """今のゲームの絵だけで、全身3人の見本を作る"""
    page = Image.new("RGBA", (1920, 1080), "white")
    images = [art(set_, name) for name in frames]
    dense = [FOE[f"{set_}/{name}"]["density"] for name in frames]
    widths = [image.width / d for d, image in zip(dense, images)]
    zoom = min(1800 / sum(widths), 1000 / max(image.height / d for d, image in zip(dense, images)))
    x = 30
    for image, density, width in zip(images, dense, widths):
        image = image.resize((round(width * zoom), round(image.height * zoom / density)), Image.LANCZOS)
        page.alpha_composite(image, (round(x), 1050 - image.height))
        x += width * zoom + 30
    return page.convert("RGB")


# ---- 指示書
def rules(person, note):
    prompt = R2D["PROMPT"]
    text = prompt[prompt.index("【やること】"):prompt.index("【人物】")]
    text = text.replace("眉の濃さは1枚目に合わせる", "顔つきは1枚目に合わせる")
    text += f"""【人物】{person}。
・{note}
・ポーズの見本は、顔のない人形や、淡い下書き。人形の丸い頭・裸の上半身・筋肉の線・ズボンはまねず、姿勢だけを使う
・顔・髪・服・色・頭の大きさ・体の太さは、8人とも絵柄の見本に合わせる
・ポーズの見本は大まかな目安。見本と【動き】の文が違うときは、文に合わせる
・体は右向き。向きの指定があるコマだけ、文のとおりにする
"""
    text += prompt[prompt.index("【構成】"):]
    return text.replace("2枚目に並んだ", "ポーズの見本に並んだ").replace("2枚目", "ポーズの見本").replace("1枚目", "絵柄の見本")


def job(number, title, move, frames, look):
    if number_kind(title) == "walk":
        return FACE, WALK_MOVE + ARMS.get(number, "") + move.split("\n")[-1], WALK_LOOK + (look or [])
    if number_kind(title) == "damage":
        return HURT_FACE, move, DAMAGE_LOOK
    starts = [i for i, ok in ((1, "1〜4は足の位置" not in move), (5, (title.count("・") > 1 or "二連" in title) and "飛び退き" not in title and "怒り" not in title and "回避" not in title)) if ok]
    move = move.replace("攻撃の1コマ目は", "・".join(str(i) for i in starts) + "コマ目は、攻撃のため。")
    if "1〜4は足の位置" in move:
        look = [IDLE_LOOK] + look
    return FACE, move, look


def number_kind(title):
    return "walk" if title.endswith("歩き") else "damage" if "被弾" in title else ""


def main():
    REF.mkdir(parents=True, exist_ok=True)
    source = prompts()
    for part, (set_, (label, note, samples, sheets)) in enumerate(CAST.items(), 1):
        style_name = f"style_{set_}.jpg"
        style(set_, samples).save(REF / style_name, quality=93)
        numbers, body = list(sheets), []
        for i, (number, (frames, look)) in enumerate(sheets.items(), 1):
            title, person, move = source[number]
            pose(set_, number, frames).save(REF / f"pose_{number}.jpg", quality=88)
            face, move, look = job(number, title, move, frames, look)
            body.append(f"■ {i}枚目　{number}　{title}\n【使うポーズの見本】pose_{number}.jpg（左上に {number} と書いてある画像）\n"
                        f"【表情】{face}\n【動き】\n{move}\n【確かめる点】\n" + "\n".join("・" + x for x in look))
        text = (R2D["AUTO"].replace("style_player.jpg", style_name).replace("pose_D00_〇〇.jpg", f"pose_{numbers[0][0]}00.jpg").replace("D00", f"{numbers[0][0]}00")
                .replace("主人公の画像を", f"敵キャラクター「{label}」の画像を")
                .replace("色と質感はまねない", "色・質感・服・顔はまねない"))
        text = text.replace("@PART@", f"敵・{label}").replace("@COUNT@", str(len(numbers))).replace("@ORDER@", " → ".join(numbers))
        text = text.replace("@FIRST@", numbers[0]).replace("@LAST@", numbers[-1]).replace("@RULES@", rules(source[numbers[0]][1], note))
        text = text.replace("@JOBS@", "\n\n".join(body))
        out = DOCS / f"04_GEMINI_FOE_{part}_{set_}.txt"
        out.write_text(text, encoding="utf-8")
        files = [out, REF / style_name, *(REF / f"pose_{n}.jpg" for n in numbers)]
        print(f"{out.relative_to(ROOT)}: {len(numbers)} 枚分、{len(text)} 字、添付 {len(files)} 個")
        if "--zip" in sys.argv:
            with zipfile.ZipFile(Path(sys.argv[sys.argv.index("--zip") + 1]) / f"gemini_foe_{part}_{set_}.zip", "w") as z:
                for f in files:
                    z.write(f, f.name)


if __name__ == "__main__":
    main()
