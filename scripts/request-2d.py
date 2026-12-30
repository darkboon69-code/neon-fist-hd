#!/usr/bin/env python3
"""主人公の「2D・コマ増量」素材の依頼書を作る

  python3 scripts/request-2d.py   docs/2d/ref/（Gemini に添付する見本）と
                                  docs/2d/01_REQUEST_PLAYER.html（送る文と見本を1つにまとめた依頼書）と
                                  docs/2d/02_GEMINI_AUTO_1.txt・_2.txt（「次」と送るだけで進める指示書）を書き出す
  python3 scripts/request-2d.py --zip <出力先>   指示書と見本を、組ごとの zip にもまとめる

ポーズは assets/ps2/3d/ の 3DCG 風の絵をそのまま使い、絵柄だけを今の2Dに描き直してもらう。
色や質感が移らないよう、ポーズの見本は白黒にする。動きの説明は docs/ps2/05_GEMINI_PROMPTS.md から取る。
"""
import base64
import html
import re
import runpy
import sys
import zipfile
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / "docs/2d"
OLD = runpy.run_path(str(ROOT / "scripts/ps2-remaining.py"))
ANGRY = OLD["ANGRY"]
ONLY = OLD["ONLY"]
LEGS = ("前に出る足が違う", "8コマとも、足の形と前後の位置を2枚目（白黒の見本）の同じ番号のコマに合わせてください。上半身は変えないでください。")
WALK = """1〜8. 2枚目の同じ番号のコマと、同じ足と腕の位置
1コマ目と5コマ目では、前に出ている足が左右で入れ替わっている。同じ足にしない。
8コマ目の次に1コマ目へ戻ってもつながる動きにする。"""

# 新しい番号: (元の番号, 英語名, 動きの差し替え, 足す文, 見るところ, 直し方)。None は前回の依頼の内容を使う
ITEMS = {
    "D01": ("P02", "walk", WALK, "", ["1コマ目と5コマ目で、前に出ている足が入れ替わっている", "8人とも、足の形が全部違う"], [LEGS]),
    "D02": ("P01", "idle_victory", None, "", None, None),
    "D03": ("P03", "dash", WALK, "", ["8人とも、上体を前へ倒して走っている", "1コマ目と5コマ目で、前に出ている足が入れ替わっている"], [LEGS]),
    "D04": ("P04", "jab_straight", None, "", ["2コマ目と6コマ目で、腕が前へまっすぐ伸びている", "2コマ目と6コマ目で、伸ばす腕が違う"],
            [("腕が伸びきっていない", "2コマ目と6コマ目だけを直してください。腕を顔の高さで前へまっすぐ伸ばしきってください。ほかの6コマは変えないでください。")]),
    "D05": ("P05", "highkick_upper", None, "", ["2コマ目で、足が頭の高さまで上がっている", "7コマ目で、両足が浮いている"],
            [("蹴りが低い", "2コマ目だけを直してください。蹴り足を頭の高さまで伸ばしきってください。" + ONLY)]),
    "D06": ("P06", "dashatk_jump", None, "", ["2コマ目で、肘を前へ突き出している（拳ではない）", "6コマ目で、両膝を胸へ引きつけている"],
            [("肘打ちになっていない", "2コマ目だけを直してください。右腕を曲げ、肘の先を前へ突き出してください。" + ONLY)]),
    "D07": ("P07", "tatsumaki", None, "風の線や円の線は描かない。", ["1コマ目から8コマ目へ、体が少しずつ回っている", "7コマ目で、背中が見えている", "体のまわりに風の線が描かれていない"],
            [("体の向きが違う", "8コマとも、体と蹴り足の向きを2枚目（白黒の見本）の同じ番号のコマに合わせてください。"),
             ("風の線が残った", "体のまわりの風の線と円の線をすべて消してください。人物は変えないでください。")]),
    "D08": ("P08", "grab_throw", None, "", None, None),
    "D09": ("P09", "damage", None, "血やあざは描かない。", None, None),
    "D10": ("P10", "getup_rise", None, "", None, None),
    "D11": ("P11", "special", None, "", None, None),
    "D12": ("P12", "pipe", None, "鉄パイプは銀色でまっすぐ。長さと太さは8コマとも同じ。", None, None),
    "D13": ("P13", "bokken", None, "木刀は茶色い木の色。長さ・太さ・反りの向きは8コマとも同じ。", None, None),
    "D14": ("P14", "heal", None, "肉まんは白、丼は赤、麺は黄色。湯気は描かない。", None, None),
    "D15": ("P15", "dodge_counter", None, "", None, None),
}
PROMPT = """添付した2枚の画像を使って、2Dアクションゲームの素材を1枚作ってください。
・1枚目＝絵柄と人物の見本。顔・髪・服・色・線・塗り方は、すべてこの絵に合わせる
・2枚目＝ポーズの見本（白黒の下書き）。姿勢と並べ方だけを使う

【やること】
2枚目に並んだ8人を、1枚目と同じ人が描いたように、1枚目の絵柄で描き直す。
姿勢・手足の位置・体の向き・並ぶ位置は、2枚目の同じ番号のコマと同じにする。

【絵柄】日本の2D格闘ゲームのような、手描きのアニメ調イラスト。
・体の外側は濃いこげ茶のはっきりした輪郭線、服のしわや顔は細い線
・影は2〜3段に分けた、くっきりした塗り
・頭の大きさ、肩幅、体の太さ、眉の濃さは1枚目に合わせる
・3DCG風、写真風、白黒、ぼかし、ドット絵にはしない

【人物】60代の日本人の老拳士。後退した額、側頭部から後頭部に短い白髪、太く濃いグレーの眉、しわのある精悍な顔。赤×ベージュのチェック柄ジップアップジャケット（襟・袖口・裾はベージュ）、グレーのスウェットパンツ、白い靴底の黒スニーカー。
【表情】@FACE@

【動き】@MOVE@

【構成】16:9 の1枚に、横4人×縦2人＝8人。左上から右へ1〜4、下段が5〜8。
・8人とも同じ縮尺。しゃがむコマや倒れるコマを拡大しない
・手足や持ち物を、隣の人・上下の人・画像の端に触れさせない
【背景】透明。できない場合は真っ白の1色。枠線・番号・文字・床・影は描かない。
【禁止】炎・光・残像・風・火花・汗などの効果は描かない（ゲーム側で重ねるため）。
顔・髪型・服・体格を8人で変えない。腕と足は必ず2本ずつ。
画像はいちばん大きいサイズで出力する。"""
COMMON = [
    ("3DCG風や写真風になった", "ポーズは変えずに、1枚目の見本と同じ絵柄に直してください。こげ茶のはっきりした輪郭線と、2〜3段のくっきりした影にし、なめらかなぼかしや写真のような質感をなくしてください。"),
    ("色がない・色が違う", "ポーズは変えずに、1枚目の見本と同じ色を塗ってください。ジャケットは赤とベージュのチェック、ズボンはグレー、靴は黒です。"),
    ("顔や体つきが違う", "ポーズは変えずに、8人とも1枚目の見本と同じ顔・同じ頭の大きさ・同じ体の太さにしてください。"),
    ("ポーズが見本と違う", "絵柄は変えずに、8人の姿勢を2枚目（白黒の見本）の同じ番号のコマに合わせてください。"),
    ("人の大きさがそろわない", "8人とも、頭と体の大きさを同じ縮尺にしてください。しゃがむコマや倒れるコマを拡大しないでください。"),
    ("背景に絵や影がある", "人物だけを残し、背景を透明にしてください。できない場合は真っ白の1色にしてください。"),
    ("画像が小さい", "今の画像を、絵柄・ポーズ・並びを1つも変えずに、いちばん大きいサイズ（横2700ピクセル前後）で出力してください。"),
]


def style():
    """今のゲームの絵だけで、全身3人と顔3つの見本を作る"""
    sheet = Image.open(ROOT / "assets/player_normal_sheet.jpg").convert("RGB")
    walk = Image.open(ROOT / "assets/sprites/07_player_jump_tatsumaki_4f.png").convert("RGBA")
    white = Image.new("RGBA", walk.size, "white")
    white.alpha_composite(walk)
    heads = white.convert("RGB")
    page = Image.new("RGB", (1920, 1080), "white")
    for box, x in (((45, 0, 240, 285), 30), ((305, 305, 570, 575), 430), ((635, 0, 810, 285), 1010)):
        part = sheet.crop(box)
        part = part.resize((part.width * 2, part.height * 2), Image.LANCZOS)
        page.paste(part, (x, 250 + 570 - part.height))
    for box, y in zip(HEADS, (20, 375, 730)):
        part = heads.crop(box)
        page.paste(part.resize((round(part.width * 330 / part.height), 330), Image.LANCZOS), (1500, y))
    return page


HEADS = ((95, 112, 225, 228), (460, 112, 590, 228), (1112, 112, 1242, 228))


def pose(old, number):
    path = next((ROOT / "assets/ps2/3d").glob(f"{old}_*"))
    im = Image.open(path).convert("RGBA")
    page = Image.new("RGBA", im.size, "white")
    page.alpha_composite(im)
    page = page.convert("L").resize((1920, 1080), Image.LANCZOS)
    # Gemini がファイル名を読めなくても見分けられるよう、左上のすみに番号を入れる
    ImageDraw.Draw(page).text((14, 8), number, fill=90, font=ImageFont.load_default(size=40))
    return page


def picture(name, alt):
    data = base64.b64encode((DOCS / "ref" / name).read_bytes()).decode()
    src = f"data:image/jpeg;base64,{data}"
    return f'<figure><img src="{src}" alt="{html.escape(alt)}"><a class="save" download="{name}">この画像を保存</a></figure>'


def main():
    (DOCS / "ref").mkdir(parents=True, exist_ok=True)
    style().save(DOCS / "ref/style_player.jpg", quality=93)
    source, cards, nav, jobs = OLD["load"](), [], [], {}
    for number, (old, name, move, extra, look, rows) in ITEMS.items():
        title, _, text = source[old]
        before = OLD["ITEMS"].get(old)
        move = move or text[text.index("【動き】") + 4:].split("\n", 1)[1].replace("湯気の立つ肉まん", "肉まん")
        face = before[0] if before else ANGRY
        move = move.strip() + (f"\n{extra}" if extra else "")
        prompt = PROMPT.replace("@FACE@", face).replace("@MOVE@", f"{title}\n{move}")
        ref = f"pose_{number}_{name}.jpg"
        pose(old, number).save(DOCS / "ref" / ref, quality=88)
        jobs[number] = (title, ref, f"【表情】{face}\n【動き】\n{move}\n【確かめる点】\n" + "\n".join("・" + x for x in look or before[2]))
        note = {"D01": "<b>まずこの1枚だけ作ってください。</b>絵柄がそろうと確かめてから、残りへ進みます。",
                "D15": "これから作る新しい技の絵です。いちばん最後で構いません。"}.get(number)
        cards.append(f'''<section id="{number}"><h2><span>{number}</span>{html.escape(title)}</h2>{f'<p class="note">{note}</p>' if note else ""}
<label class="done"><input type="checkbox" data-id="{number}"> できた</label>
<h3>2枚目に添付するポーズの見本</h3>{picture(ref, title + "のポーズの見本")}
<h3>送る文</h3><div class="copy"><pre class="long">{html.escape(prompt)}</pre><button type="button">送る文をコピー</button></div>
<h3>できた絵で見るところ</h3><ul class="look">{"".join(f"<li>{html.escape(x)}</li>" for x in look or before[2])}</ul>
<h3>外れていたときに送る文</h3><ul class="fix">{OLD["fixes"](rows or before[3])}</ul></section>''')
        nav.append(f'<a href="#{number}" data-nav="{number}"><b>{number}</b>{html.escape(title)}</a>')
    css = re.search(r"<style>(.*?)</style>", OLD["TEMPLATE"], re.S)[1]
    js = re.search(r"<script>(.*?)</script>", OLD["TEMPLATE"], re.S)[1].replace("'ps2-'", "'2d-'")
    out = DOCS / "01_REQUEST_PLAYER.html"
    out.write_text(PAGE.replace("@CSS@", css).replace("@JS@", js).replace("@COUNT@", str(len(ITEMS))).replace("@STYLE@", picture("style_player.jpg", "主人公の絵柄の見本"))
                   .replace("@NAV@", "".join(nav)).replace("@CARDS@", "\n".join(cards)).replace("@COMMON@", OLD["fixes"](COMMON)), encoding="utf-8")
    print(f"{out.relative_to(ROOT)}: {len(ITEMS)} 枚、{out.stat().st_size // 1024} KB")
    write_auto(jobs)


def write_auto(jobs):
    """Gemini に見本ごと添付し、「次」と送るだけで進めてもらう指示書。1回に添付できる10個に収まるよう2組に分ける"""
    rules = PROMPT[PROMPT.index("【やること】"):].split("【表情】")[0].rstrip() + "\n" + PROMPT[PROMPT.index("【構成】"):]
    rules = rules.replace("2枚目に並んだ", "ポーズの見本に並んだ").replace("2枚目", "ポーズの見本").replace("1枚目", "絵柄の見本")
    numbers = list(jobs)
    for part, group in enumerate((numbers[:8], numbers[8:]), 1):
        body = "\n\n".join(f"■ {i}枚目　{n}　{jobs[n][0]}\n【使うポーズの見本】{jobs[n][1]}（左上に {n} と書いてある画像）\n"
                           + jobs[n][2].replace("2枚目の", "ポーズの見本の") for i, n in enumerate(group, 1))
        text = AUTO.replace("@PART@", "前半" if part == 1 else "後半").replace("@COUNT@", str(len(group))).replace("@ORDER@", " → ".join(group))
        text = text.replace("@FIRST@", group[0]).replace("@LAST@", group[-1]).replace("@RULES@", rules).replace("@JOBS@", body)
        out = DOCS / f"02_GEMINI_AUTO_{part}.txt"
        out.write_text(text, encoding="utf-8")
        files = [out, DOCS / "ref/style_player.jpg", *(DOCS / "ref" / jobs[n][1] for n in group)]
        print(f"{out.relative_to(ROOT)}: {len(group)} 枚分、{len(text)} 字、添付 {len(files)} 個")
        if "--zip" in sys.argv:
            with zipfile.ZipFile(Path(sys.argv[sys.argv.index("--zip") + 1]) / f"gemini_2d_set{part}.zip", "w") as z:
                for f in files:
                    z.write(f, f.name)


AUTO = '''ゲーム素材の連続制作　指示書（@PART@）

あなたは、2Dアクションゲームの素材を作る担当です。この指示書に従い、主人公の画像を@COUNT@枚、1枚ずつ順番に作ってください。
順番：@ORDER@

========================================
1. 添付した画像の役割
========================================
・style_player.jpg ＝ 絵柄と人物の見本（色つき）。顔・髪・服・色・線・塗り方は、いつもこの絵に合わせる
・pose_D00_〇〇.jpg ＝ ポーズの見本（白黒の下書き）。左上に番号が書いてある。姿勢と並べ方だけを使い、色と質感はまねない
・左上の番号は見分けるための印。完成画像には描かない

========================================
2. 進め方
========================================
・1回の返事で、画像を1枚だけ作る。文章で説明するだけで終わらせず、必ず画像を生成する
・作る前に、その番号のポーズの見本と style_player.jpg を必ず見直し、この2枚を元に描く。前に作った画像は元にしない
・1枚の画像の中に8人を並べる。8枚に分けない
・毎回、「4. 毎回かならず守ること」の全文と、その番号の【表情】【動き】を、省略も言い換えもせずに使う
・作ったら、【確かめる点】と「5. 共通の確認」で自分の画像を見直す。外れた点があれば、合っているふりをせず、何コマ目がどう違うかを正直に書く
・画像のあとに、次の形で短く報告する
　　D00 できました（0/@COUNT@枚）
　　確認：問題なし　または　直したほうがよい点：0コマ目の〇〇
　　次は D00（題名）です。「次」と送ってください
・@LAST@ まで終わったら、「全部できました」と書く
・質問や確認は返さず、そのまま作業を進める。迷ったら、この指示書の書き方に従う
・画像の作成回数の上限に達したら、次に作る番号を書いて止まる

========================================
3. 合図の言葉
========================================
・「開始」　　　　　　@FIRST@ を作る
・「次」　　　　　　　順番で次の番号を作る
・「やり直し」　　　　今の番号を、見本から最初から作り直す
・「直す：〇〇」　　　今の画像の、言われた所だけを直す。ほかのコマは変えない
・「@LAST@」など番号だけ　その番号を作る。そのあとの「次」は、その番号の次へ進む
・「一覧」　　　　　　できた番号と、残りの番号を書く（このときだけ画像は作らない）

========================================
4. 毎回かならず守ること
========================================
@RULES@

========================================
5. 共通の確認
========================================
・8人いて、上に4人、下に4人で並んでいる
・こげ茶のはっきりした輪郭線と、くっきりした影の、手描きの絵になっている。3DCG風や白黒になっていない
・8人とも、絵柄の見本と同じ顔・同じ服・同じ頭の大きさ・同じ体の太さ
・8人の姿勢が、ポーズの見本の同じ番号のコマと同じ
・腕は2本、足は2本
・手足や持ち物が、隣の人・上下の人・画像の端に触れていない
・背景が透明か真っ白。灰色と白の市松模様を絵として描いていない
・番号・文字・枠線・影・炎・光が残っていない

========================================
6. 作る画像（@COUNT@枚）
========================================
@JOBS@

========================================
指示書はここまでです。「開始」と送られたら、@FIRST@ から始めてください。
'''


PAGE = '''<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>素材生成依頼書 主人公（2D）</title><style>@CSS@
.save{display:flex;align-items:center;justify-content:center;min-height:46px;margin-top:8px;border:1px solid var(--red);border-radius:8px;color:var(--red);font-weight:600;font-size:15px;text-decoration:none}
ol{margin:0;padding-left:1.4em}figure img{background:#fff}
</style></head><body><main>
<h1>素材生成依頼書<br>主人公（2D・なめらかな動き）</h1>
<p>今の2Dの絵柄のまま、コマを増やすための素材です。全部で@COUNT@枚。まず <b>D01</b> だけを作り、絵柄を確かめます。</p>
<section><h2>作り方（どの絵も同じ）</h2><ol>
<li>Gemini で<b>新しいチャット</b>を開く。前の3DCG風の絵を作ったチャットは使わない</li>
<li>1枚目に下の「絵柄の見本」、2枚目に各番号の「ポーズの見本」を、<b>この順番で</b>添付する</li>
<li>「送る文」をコピーして送る</li>
<li>できた画像を画面いっぱいに開き、<b>ダウンロードボタン</b>で保存する</li>
<li>Claude Code に貼る。番号を書き添える</li></ol>
<p class="note">次の絵を同じチャットで続けて作るときも、毎回2枚とも添付してください。絵柄がずれにくくなります。</p>
<h3>1枚目に添付する絵柄の見本（すべて共通）</h3>@STYLE@
<p class="note">「この画像を保存」が動かないときは、画像を長押し（パソコンは右クリック）して保存してください。</p></section>
<nav aria-label="素材の一覧">@NAV@</nav>
@CARDS@
<section class="common"><h2>どの絵でも使える直し方</h2><p>同じチャットで続けて送ります。3回直してもだめなら、新しいチャットで最初から作り直すほうが早いです。</p><ul class="fix">@COMMON@</ul></section>
</main><script>@JS@
document.querySelectorAll('.save').forEach(function(a){a.href=a.previousElementSibling.src});
</script></body></html>
'''

if __name__ == "__main__":
    main()
