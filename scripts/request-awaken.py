#!/usr/bin/env python3
"""覚醒した主人公の「2D・コマ増量」素材の指示書を作る（request-2d.py の覚醒版）

  python3 scripts/request-awaken.py                 docs/2d/ref/awaken/（Gemini に添付する見本）と
                                                    docs/2d/03_GEMINI_AWAKEN_1.txt・_2.txt を書き出す
  python3 scripts/request-awaken.py --zip <出力先>  指示書と見本を、組ごとの zip にもまとめる

ポーズは、できあがった通常時の2Dの絵（assets/ps2/P*.png）から取る。上着の柄が移らないよう、色のついた所は平らな灰色にする。
番号と置き場所の対応は ITEMS（K01 → assets/ps2/A02_awaken_idle_victory.png など）。
"""
import json
import runpy
import sys
import zipfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / "docs/2d"
REF = DOCS / "ref/awaken"
R2D = runpy.run_path(str(ROOT / "scripts/request-2d.py"))
OLD = R2D["OLD"]
HERO = "src/assets/ps2/player"

KICK_A = """1. 前足の膝を胸の高さへ引き上げる
2. 前へ、腰の高さの蹴りを伸ばしきる
3. 蹴り足の膝を曲げ、半分たたむ
4. 足を下ろして構えに戻る
5. 背中をこちらへ向けて回りながら、蹴り足の膝を高く引き上げる
6. 回りきり、蹴り足を頭の高さへまっすぐ伸ばす
7. 蹴り足が腰の高さまで下がる
8. 低い構えで着地し、前をにらむ"""
KICK_B = """1. 片足で立ち、膝を引き上げる
2. すねの高さへ、低い蹴りを伸ばす
3. 同じ足を、腹の高さへ伸ばす
4. 同じ足を、顔の高さへ伸ばす
5. 膝を胸へ抱え込む
6. 前へまっすぐ、足の裏で突く蹴り
7. 上体を後ろへ倒し、斜め上へ蹴り上げる
8. 蹴り足を引き戻し、片足で立つ"""
TRANSFORM = """1. 上着を着たまま深く腰を落とし、両拳を握って力をためる
2. 上着を着たまま胸を張る。上着の前が張り裂け始める
3. 両手で上着の襟をつかむ。破れ目から胸の筋肉が見える
4. 上着を左右へ引き裂き、胸と腹が全部見える
5. 破れた上着が肩から落ち、二の腕に少しだけ残る
6. 上半身裸で天を仰ぎ、叫ぶ
7. 上半身裸で両腕を開き、全身に力を込める
8. 上半身裸で拳を構え、前をにらむ
このポーズの見本は大まかな目安。見本と文が違うときは、文に合わせる。"""

# 番号: (置き場所の番号, 英語名, 見本の元になる request-2d.py の番号, 動き, 表情, 見本のコマ, 足す文, 見るところ)。None は通常時の内容を使う
ITEMS = {
    "K01": ("A02", "idle_victory", "D02", None, None, None, "", None),
    "K02": ("A03", "walk", "D01", None, None, None, "", None),
    "K03": ("A04", "dash", "D03", None, None, None, "", None),
    "K04": ("A05", "kick_a", None, KICK_A, None,
            ["highKick1", "backKick5", "backKick6", "backKick8", "backKick3", "backKick4", "backKick5", "backKick7"], "",
            ["2コマ目で、足が前へ伸びきっている", "5コマ目で、裸の背中が見えている", "6コマ目で、足が頭の高さまで上がっている"]),
    "K05": ("A06", "kick_b", None, KICK_B, "歯を食いしばり、前を鋭くにらむ。眉は太く濃く。",
            ["highKick1", "highKick3", "backKick5", "highKick2", "backKick6", "backKick5", "backKick4", "highKick1"], "足は必ず2本だけ。連続蹴りの残像は描かない。",
            ["2・3・4コマ目で、足の高さが すね → 腹 → 顔 と上がっている", "8人とも、足が2本だけ"]),
    "K06": ("A07", "dashatk_jump", "D06", None, None, None, "", None),
    "K07": ("A08", "tatsumaki", "D07", None, None, None, "", None),
    "K08": ("A01", "transform", None, TRANSFORM, "歯を食いしばる。6・7コマ目は大きく口を開けて叫ぶ。眉は太く濃く。",
            ["omniCharge1", "omniCharge2", "omniFinish1", "omniFinish2", "healed1", "omniFinish2", "omniFinish2", "idle1"],
            "この1枚だけは、1〜5コマ目に上着を描く。上着は赤×ベージュのチェック柄のジップアップで、襟・袖口・裾はベージュ。飛び散る布切れは描かない。",
            ["1・2コマ目は上着を着ている", "6〜8コマ目は上半身裸で、上着が残っていない", "飛び散る布切れが描かれていない"]),
    "K09": ("A09", "grab_throw", "D08", None, None, None, "", None),
    "K10": ("A10", "damage", "D09", None, None, None, "", None),
    "K11": ("A11", "getup_rise", "D10", None, None, None, "", None),
    "K12": ("A12", "special", "D11", None, None, None, "", None),
    "K13": ("A13", "pipe", "D12", None, None, None, "", None),
    "K14": ("A14", "bokken", "D13", None, None, None, "", None),
    "K15": ("A15", "heal", "D14", None, None, None, "", None),
}
PERSON = """【人物】60代の日本人の老拳士が、力を解き放った姿。後退した額、側頭部から後頭部に短い白髪、太く濃いグレーの眉、しわのある精悍な顔。上半身は裸で、胸・腹・肩・腕に鍛えられた筋肉。腰ひものついたグレーのスウェットパンツ、白い靴底の黒スニーカー。
・上着もシャツも着ていない@K08@。ポーズの見本に襟・袖口・裾の線が見えても、それは描かず、裸の肌と筋肉にする
・目は普通の黒い目。光らせない
・肌の色、筋肉のつき方、頭の大きさは、8人とも絵柄の見本に合わせる
"""


def style():
    """今の覚醒の絵から、炎の付いていない全身3人と顔2つの見本を作る"""
    sheet = Image.open(ROOT / "assets/player_awaken_sheet.jpg").convert("RGB")
    # 蹴りの下に薄く描かれた炎の筋を消す
    streak = [(262, 362), (241, 366), (229, 384), (216, 412), (190, 440), (160, 470), (160, 500), (268, 500), (268, 366)]
    ImageDraw.Draw(sheet).polygon(streak, fill="white")
    page = Image.new("RGB", (1920, 1080), "white")
    for box, x in (((640, 5, 800, 285), 40), ((40, 305, 265, 575), 460), ((630, 595, 810, 862), 1010)):
        part = sheet.crop(box).resize(((box[2] - box[0]) * 2, (box[3] - box[1]) * 2), Image.LANCZOS)
        page.paste(part, (x, 250 + 570 - part.height))
    for box, y in (((700, 8, 762, 78), 70), ((70, 312, 128, 378), 560)):
        part = sheet.crop(box)
        page.paste(part.resize((round(part.width * 420 / part.height), 420), Image.LANCZOS), (1460, y))
    return page


def flat(image, dark):
    """上着の柄が移らないよう、色のついた明るい所を平らな灰色にした下書き"""
    page = Image.new("RGBA", image.size, "white")
    page.alpha_composite(image)
    a = np.asarray(page.convert("RGB")).astype(int)
    colored = (a.max(2) - a.min(2) > a.max(2) * 0.22) & (a.max(2) > dark)
    gray = np.asarray(page.convert("L")).copy()
    gray[colored] = 214
    return Image.fromarray(gray)


def pose(number, source, frames):
    if frames:
        meta = json.loads((ROOT / "src/assets/ps2/cells.json").read_text())
        page = Image.new("RGBA", (1920, 1080))
        for i, name in enumerate(frames):
            cell = Image.open(ROOT / HERO / f"{name}.webp").convert("RGBA")
            info = meta[f"player/{name}"]
            cell = cell.resize((round(cell.width * 1.5), round(cell.height * 1.5)), Image.LANCZOS)
            page.alpha_composite(cell, (round(i % 4 * 480 + 195 - info["ax"] * 1.5), round(i // 4 * 540 + 500 - info["ay"] * 1.5)))
    else:
        page = Image.open(next((ROOT / "assets/ps2").glob(f"{source}_*.png"))).convert("RGBA").resize((1920, 1080), Image.LANCZOS)
    # 縮小した絵は線が薄くなっているので、線を多めに残す
    page = flat(page, 105 if frames else 78)
    ImageDraw.Draw(page).text((14, 8), number, fill=90, font=ImageFont.load_default(size=40))
    return page


def main():
    REF.mkdir(parents=True, exist_ok=True)
    style().save(REF / "style_awaken.jpg", quality=93)
    titles = {s["id"]: s["title"].replace("（覚醒）", "") for s in json.loads((ROOT / "docs/ps2/sheets.json").read_text())}
    source, jobs = OLD["load"](), {}
    for number, (id_, name, base, move, face, frames, extra, look) in ITEMS.items():
        old = None
        if base:
            old, _, base_move, base_extra, base_look, _ = R2D["ITEMS"][base]
            before = OLD["ITEMS"].get(old)
            text = source[old][2]
            move = base_move or text[text.index("【動き】") + 4:].split("\n", 1)[1].replace("湯気の立つ肉まん", "肉まん")
            face = before[0] if before else None
            extra, look = extra or base_extra, look or base_look or before[2]
        ref = f"pose_{number}_{name}.jpg"
        pose(number, old, frames).save(REF / ref, quality=88)
        body = move.strip() + (f"\n{extra}" if extra else "")
        jobs[number] = (titles[id_], ref, f"【表情】{face or R2D['ANGRY']}\n【動き】\n{body}\n【確かめる点】\n" + "\n".join("・" + x for x in look))
    write_auto(jobs)


def write_auto(jobs):
    prompt = R2D["PROMPT"]
    rules = prompt[prompt.index("【やること】"):prompt.index("【人物】")] + PERSON + prompt[prompt.index("【構成】"):]
    rules = rules.replace("2枚目に並んだ", "ポーズの見本に並んだ").replace("2枚目", "ポーズの見本").replace("1枚目", "絵柄の見本")
    auto = (R2D["AUTO"].replace("style_player.jpg", "style_awaken.jpg").replace("D00", "K00")
            .replace("主人公の画像を", "上半身裸の主人公（覚醒した姿）の画像を")
            .replace("姿勢と並べ方だけを使い、色と質感はまねない", "姿勢と並べ方だけを使い、色・質感・服の形はまねない")
            .replace("・腕は2本、足は2本\n", "・上半身が裸で、襟・袖口・上着の裾が残っていない（K08 の1〜5コマ目だけは上着あり）\n・腕は2本、足は2本\n"))
    numbers = list(jobs)
    for part, group in enumerate((numbers[:8], numbers[8:]), 1):
        body = "\n\n".join(f"■ {i}枚目　{n}　{jobs[n][0]}\n【使うポーズの見本】{jobs[n][1]}（左上に {n} と書いてある画像）\n"
                           + jobs[n][2].replace("2枚目の", "ポーズの見本の") for i, n in enumerate(group, 1))
        text = auto.replace("@PART@", f"覚醒・{'前半' if part == 1 else '後半'}").replace("@COUNT@", str(len(group))).replace("@ORDER@", " → ".join(group))
        text = text.replace("@K08@", "（K08 の1〜5コマ目だけは上着あり）" if part == 1 else "")
        text = text.replace("@FIRST@", group[0]).replace("@LAST@", group[-1]).replace("@RULES@", rules).replace("@JOBS@", body)
        if part == 2:
            text = text.replace("（K08 の1〜5コマ目だけは上着あり）", "")
        out = DOCS / f"03_GEMINI_AWAKEN_{part}.txt"
        out.write_text(text, encoding="utf-8")
        files = [out, REF / "style_awaken.jpg", *(REF / jobs[n][1] for n in group)]
        print(f"{out.relative_to(ROOT)}: {len(group)} 枚分、{len(text)} 字、添付 {len(files)} 個")
        if "--zip" in sys.argv:
            with zipfile.ZipFile(Path(sys.argv[sys.argv.index("--zip") + 1]) / f"gemini_awaken_set{part}.zip", "w") as z:
                for f in files:
                    z.write(f, f.name)


if __name__ == "__main__":
    main()
