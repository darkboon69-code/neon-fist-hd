#!/usr/bin/env python3
"""残りの主人公素材の依頼を、コピーしやすい1枚の HTML にまとめる

  python3 scripts/ps2-remaining.py   docs/ps2/09_REMAINING_PLAYER.html と、
                                     Gemini に渡す docs/ps2/10_GEMINI_AUTO.txt を書き出す

依頼文は 05_GEMINI_PROMPTS.md から取り、制作中に分かったコツを足す。届いた番号は ITEMS から消して作り直す。
"""
import base64
import html
import io
import re
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / "docs/ps2"
ANGRY = "眉を寄せ、前を鋭くにらむ。眉は太く濃く。"
CLEAR = "8コマのポーズは、ひと目で違いが分かるようにはっきり変える。"
ONLY = "ほかの7コマは変えないでください。"
FEET = ("足が入れ替わらない", "4コマ目だけを直してください。奥の足（カメラから遠い足）を前に、手前の足を後ろにしてください。" + ONLY)

# 番号: (表情, 最後に足す行, 見るところ, [(症状, 送る文)])
ITEMS = {
    "P01": (ANGRY, "5〜8コマ目のポーズは、ひと目で違いが分かるようにはっきり変える。",
            ["上段の4人の足の形と幅が、同じに見える（ほとんど同じ絵で正解）", "7コマ目で、拳を顔の高さまで突き上げている"],
            [("上段の足がずれている", "1〜4コマ目は、腰から下を4コマとも完全に同じ絵にしてください。肩・胸・拳だけをわずかに上下させてください。5〜8コマ目は変えないでください。"),
             ("拳を突き上げていない", "7コマ目だけを直してください。右の拳を顔の高さまで突き上げてください。" + ONLY)]),
    "P08": (ANGRY, CLEAR,
            ["相手の人や、つかんだ服が描かれていない", "3コマ目で、膝が腹の高さまで上がっている"],
            [("相手が描かれた", "相手の人物と、相手の服や手足をすべて消し、主人公1人だけにしてください。主人公のポーズは変えないでください。"),
             ("膝が低い", "3コマ目だけを直してください。膝を腹の高さまで突き上げてください。" + ONLY)]),
    "P09": ("攻撃を受けて歯を食いしばり、痛みに顔をゆがめる。7・8コマ目は目を閉じる。眉は太く濃く。", CLEAR + "血やあざは描かない。",
            ["5コマ目で、体が横向きに浮き、足が右側にある", "7コマ目で、頭が左、足が右のあお向けになっている", "寝ている人が、立っている人より大きく描かれていない"],
            [("頭と足の向きが逆", "5〜8コマ目は、頭を画面の左、足を画面の右にしてください。1〜4コマ目は変えないでください。"),
             ("寝た人が大きい・小さい", "5〜8コマ目の頭と体の大きさを、1コマ目とまったく同じ縮尺にしてください。1〜4コマ目は変えないでください。")]),
    "P10": (ANGRY, CLEAR,
            ["1コマ目で、頭が左、足が右にある", "6コマ目で、両手をついて、両足をそろえて右上へ蹴り上げている"],
            [("蹴る向きが違う", "6コマ目だけを直してください。両手を地面について体を支え、両足をそろえて画面の右上へ蹴り上げてください。" + ONLY),
             ("頭と足の向きが逆", "1コマ目だけを直してください。頭を画面の左、足を画面の右にしてください。" + ONLY)]),
    "P11": ("歯を食いしばり、鬼気迫る顔。8コマ目は口を大きく開けて叫ぶ。眉は太く濃く。", CLEAR,
            ["どのコマも、腕が2本だけ", "3コマ目と4コマ目で、伸ばす腕が入れ替わっている", "6コマ目で、拳が左（後ろ側）へ伸びている"],
            [("腕が多い・残像がある", "腕は必ず2本だけにし、残像や光をすべて消してください。ポーズは変えないでください。"),
             ("後ろへ打っていない", "6コマ目だけを直してください。上体をひねり、左の拳を画面の左へ伸ばしてください。" + ONLY)]),
    "P12": (ANGRY, "鉄パイプはまっすぐで、曲げない。",
            ["パイプの長さが、8コマとも同じ", "2コマ目と4コマ目で、前に出る足が入れ替わっている", "7コマ目のパイプが、隣の人に触れていない"],
            [FEET, ("パイプの長さが違う", "8コマとも、鉄パイプの長さと太さを1コマ目と同じにしてください。人物のポーズは変えないでください。"),
             ("隣の人に触れている", "8人とも少し小さくし、体と鉄パイプが隣のコマに触れないように間を空けてください。8人の大きさはそろえてください。")]),
    "P13": (ANGRY, "木刀の反りの向きと、持ち手の位置を変えない。",
            ["木刀の長さが、8コマとも同じ", "2コマ目と4コマ目で、前に出る足が入れ替わっている", "6コマ目の木刀が、上の段の人に触れていない"],
            [FEET, ("木刀の長さが違う", "8コマとも、木刀の長さと太さを1コマ目と同じにしてください。人物のポーズは変えないでください。"),
             ("上の人に触れている", "8人とも少し小さくし、体と木刀が隣や上下のコマに触れないように間を空けてください。8人の大きさはそろえてください。")]),
    "P14": ("戦いを忘れて、おいしそうに味わう顔。8コマ目はにやりと笑う。眉は太く濃く。", CLEAR + "湯気は描かない（ゲーム側で重ねるため）。",
            ["1〜3コマ目は肉まん、4〜6コマ目は赤い丼を持っている", "8人とも立っていて、机や椅子が描かれていない", "湯気が描かれていない"],
            [("湯気や机がある", "湯気・机・椅子をすべて消し、人物と食べ物だけにしてください。ポーズは変えないでください。"),
             ("丼の見た目が違う", "4〜6コマ目の丼を、同じ大きさの同じ赤い丼にそろえてください。ほかのコマは変えないでください。")]),
    "P15": (ANGRY, CLEAR,
            ["1コマ目で、上体を後ろへ反らしている", "6コマ目で、開いた手のひらを前へ突き出している（拳ではない）"],
            [("拳になっている", "6・7コマ目だけを直してください。右手は拳ではなく、指をそろえて開いた手のひらを前へ突き出してください。ほかの6コマは変えないでください。"),
             ("後ろへ反っていない", "1コマ目だけを直してください。足は動かさず、上体を大きく後ろへ反らしてください。" + ONLY)]),
}
COMMON = [
    ("背景が透明でない", "人物だけを切り抜き、背景を透明にした PNG にしてください。"),
    ("枠線や番号が残った", "枠線・番号・赤い線をすべて消し、人物だけにしてください。ポーズは変えないでください。"),
    ("人の大きさがそろわない", "8コマとも、頭と体の大きさを同じ縮尺にしてください。しゃがむコマを拡大しないでください。"),
    ("顔や服が変わった", "1枚目の設計図と同じ顔・同じ服に戻してください。ポーズは変えないでください。"),
    ("画像が小さい", "今の画像を、ポーズ・顔・服・並びを1つも変えずに、いちばん大きいサイズ（横2700ピクセル前後）で出力してください。"),
]


def picture(path, width):
    im = Image.open(path).convert("RGBA")
    page = Image.new("RGBA", im.size, (232, 229, 222, 255))
    page.alpha_composite(im)
    page = page.convert("RGB").resize((width, round(width * im.height / im.width)), Image.LANCZOS)
    buf = io.BytesIO()
    page.save(buf, "WEBP", quality=80)
    return "data:image/webp;base64," + base64.b64encode(buf.getvalue()).decode()


def load():
    text = (DOCS / "05_GEMINI_PROMPTS.md").read_text(encoding="utf-8")
    found = {}
    for m in re.finditer(r"^### (P\d\d)　(.+?)\n(.*?)```text\n(.*?)```", text, re.M | re.S):
        found[m[1]] = (m[2], re.search(r"保存名：`(.+?)`", m[3])[1], m[4].rstrip())
    return found


def fixes(rows):
    return "".join(f'<li><p>{html.escape(a)}</p><div class="copy"><pre>{html.escape(b)}</pre><button type="button">コピー</button></div></li>' for a, b in rows)


def write_auto(source):
    """Gemini に添付し、「次」と送るだけで1枚ずつ進めてもらう指示書"""
    prompt = source[next(iter(ITEMS))][2]
    who = re.search(r"【人物】.*", prompt)[0]
    rules = prompt[prompt.index("【画風】"):prompt.index("【動き】")].rstrip()
    jobs = []
    for i, (number, (face, extra, look, _)) in enumerate(ITEMS.items(), 1):
        title, _, text = source[number]
        move = text[text.index("【動き】"):].replace("湯気の立つ肉まん", "肉まん")
        jobs.append(f"■ {i}枚目　{number}　{title}\n【表情】{face}\n{move}\n{extra}\n【確かめる点】\n" + "\n".join("・" + x for x in look))
    order = " → ".join(ITEMS)
    out = DOCS / "10_GEMINI_AUTO.txt"
    out.write_text(AUTO.replace("@COUNT@", str(len(ITEMS))).replace("@ORDER@", order).replace("@FIRST@", next(iter(ITEMS)))
                   .replace("@WHO@", who).replace("@RULES@", rules).replace("@JOBS@", "\n\n".join(jobs)), encoding="utf-8")
    print(f"{out.relative_to(ROOT)}: {len(out.read_text(encoding='utf-8'))} 字")


AUTO = '''ゲーム素材の連続制作　指示書

あなたは、2Dアクションゲームの素材を作る担当です。この指示書に従い、主人公の画像を全部で@COUNT@枚、1枚ずつ順番に作ってください。
順番：@ORDER@

========================================
1. 添付した画像の役割
========================================
・M01_player_model.png ＝ 設計図。人物の顔・髪・服・体格は、いつもこの画像に合わせる。前に作った画像ではなく、必ずこの設計図を見本にする
・guide_grid_4x2.png ＝ コマの枠の見本。8人を置く位置と、足をそろえる赤い線を示す。枠線・番号・線は完成画像に描かない

========================================
2. 進め方
========================================
・1回の返事で、画像を1枚だけ作る。文章で説明するだけで終わらせず、必ず画像を生成する
・1枚の画像の中に、横4人×縦2人＝8人を並べる。8枚に分けない
・画像を作るたびに、「4. 毎回かならず守ること」の全文と、その番号の【表情】【動き】を、省略も言い換えもせずに使う
・作ったら、【確かめる点】と「5. 共通の確認」で自分の画像を見直す。外れた点があれば、合っているふりをせず、何コマ目がどう違うかを正直に書く
・画像のあとに、次の形で短く報告する
　　P00 できました（0/@COUNT@枚）
　　確認：問題なし　または　直したほうがよい点：0コマ目の〇〇
　　次は P00（題名）です。「次」と送ってください
・質問や確認は返さず、そのまま作業を進める。迷ったら、この指示書の書き方に従う
・画像の作成回数の上限に達したら、次に作る番号を書いて止まる

========================================
3. 合図の言葉
========================================
・「開始」　　　　　　@FIRST@ を作る
・「次」　　　　　　　順番で次の番号を作る
・「やり直し」　　　　今の番号を、最初から作り直す
・「直す：〇〇」　　　今の画像の、言われた所だけを直す。ほかのコマは変えない
・「P12」など番号だけ　その番号を作る。そのあとの「次」は、その番号の次へ進む
・「一覧」　　　　　　できた番号と、残りの番号を書く（このときだけ画像は作らない）

========================================
4. 毎回かならず守ること
========================================
@WHO@
@RULES@

========================================
5. 共通の確認
========================================
・8人いて、上に4人、下に4人で並んでいる
・8人とも、設計図と同じ顔・同じ服・同じ体の大きさ
・腕は2本、足は2本
・手足や持ち物が、隣の人・上下の人・画像の端に触れていない
・背景が本当に透明。灰色と白の市松模様を絵として描いていない
・枠線・番号・文字・影・炎・光が残っていない

========================================
6. 作る画像（@COUNT@枚）
========================================
@JOBS@

========================================
指示書はここまでです。「開始」と送られたら、@FIRST@ から始めてください。
'''


def main():
    source, cards = load(), []
    write_auto(source)
    for number, (face, extra, look, rows) in ITEMS.items():
        title, file, prompt = source[number]
        head, tail = prompt.split("【画風】", 1)
        text = f"{head}【表情】{face}\n【画風】{tail}\n{extra}".replace("湯気の立つ肉まん", "肉まん")
        note = '<p class="note">新しい技の絵です。ほかの8枚が終わってからで構いません。</p>' if number == "P15" else ""
        cards.append(f'''<section id="{number}"><h2><span>{number}</span>{html.escape(title)}</h2>{note}
<label class="done"><input type="checkbox" data-id="{number}"> できた</label>
<h3>送る文</h3><div class="copy"><pre class="long">{html.escape(text)}</pre><button type="button">送る文をコピー</button></div>
<h3>できた絵で見るところ</h3><ul class="look">{"".join(f"<li>{html.escape(x)}</li>" for x in look)}</ul>
<h3>外れていたときに送る文</h3><ul class="fix">{fixes(rows)}</ul>
<p class="file">保存名：{file}（名前はこちらで付け直せます）</p></section>''')
    nav = "".join(f'<a href="#{n}" data-nav="{n}"><b>{n}</b>{html.escape(source[n][0])}</a>' for n in ITEMS)
    page = (TEMPLATE.replace("@COUNT@", str(len(ITEMS))).replace("@NAV@", nav).replace("@CARDS@", "\n".join(cards)).replace("@COMMON@", fixes(COMMON))
            .replace("@MODEL@", picture(ROOT / "assets/ps2/M01_player_model.png", 640)).replace("@GRID@", picture(DOCS / "ref/guide_grid_4x2.png", 640)))
    out = DOCS / "09_REMAINING_PLAYER.html"
    out.write_text(page, encoding="utf-8")
    print(f"{out.relative_to(ROOT)}: {len(ITEMS)} 枚、{out.stat().st_size // 1024} KB")


TEMPLATE = '''<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>主人公の残り素材 依頼集</title><style>
:root{--bg:#f6f4ef;--card:#fff;--ink:#24211d;--sub:#6a645b;--line:#dcd6ca;--red:#a3262a;--code:#f1ede4}
@media(prefers-color-scheme:dark){:root{--bg:#191715;--card:#242120;--ink:#eee9e0;--sub:#aba397;--line:#3d3835;--red:#e2696b;--code:#1c1a18}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.75 "Hiragino Sans","Noto Sans JP",sans-serif}
main{max-width:760px;margin:auto;padding:24px 16px 80px}h1{font-size:25px;line-height:1.4;margin:0 0 8px}
h2{font-size:20px;margin:0 0 8px}h2 span{color:var(--red);margin-right:10px}h3{font-size:15px;margin:22px 0 6px}
p{margin:6px 0}section{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:18px 16px;margin:20px 0;scroll-margin-top:12px}
nav{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:8px;margin:18px 0}
nav a{color:inherit;text-decoration:none;background:var(--card);border:1px solid var(--line);border-radius:8px;padding:10px 12px;font-size:14px;line-height:1.5}
nav b{color:var(--red);margin-right:8px}nav a.ok{opacity:.55}nav a.ok:after{content:" 済"}
.pics{display:grid;grid-template-columns:1fr 1fr;gap:12px}figure{margin:0}img{width:100%;display:block;border-radius:6px;border:1px solid var(--line)}figcaption{font-size:13px;line-height:1.5;margin-top:6px;overflow-wrap:anywhere}
pre{margin:0;background:var(--code);border-radius:8px;padding:12px;font:14px/1.7 inherit;font-family:inherit;white-space:pre-wrap;overflow-wrap:anywhere;user-select:text;-webkit-user-select:text}
pre.long{max-height:230px;overflow:auto}
button{width:100%;min-height:46px;margin-top:8px;border:0;border-radius:8px;background:var(--red);color:#fff;font:600 15px/1 inherit;font-family:inherit;cursor:pointer}
@media(prefers-color-scheme:dark){button{color:#1b1210}}
.fix button,.common button{background:none;color:var(--red);border:1px solid var(--red);min-height:44px}button:focus-visible,a:focus-visible{outline:3px solid var(--ink);outline-offset:2px}
ul{margin:0;padding-left:1.3em}.fix{list-style:none;padding:0}.fix li{margin:0 0 16px}.fix p{font-size:14px;color:var(--sub)}
.done{display:inline-flex;align-items:center;gap:8px;min-height:44px}.done input{width:22px;height:22px;accent-color:var(--red)}.file,.note{font-size:13px;color:var(--sub);overflow-wrap:anywhere}
</style></head><body><main>
<h1>主人公の残り素材 依頼集</h1><p>残りは @COUNT@枚です。作る順番は自由ですが、上から進めるのがおすすめです。</p>
<section><h2>どの絵も手順は同じです</h2><ol style="margin:0;padding-left:1.4em"><li>Gemini で、今までと同じチャットを開く</li><li>下の2枚を、<b>この順番で</b>添付する</li><li>各番号の「送る文」をコピーして送る</li><li>できた画像を画面いっぱいに開き、<b>ダウンロードボタン</b>で保存する</li><li>Claude Code に貼る</li></ol>
<h3>添付する2枚（すべて共通）</h3><div class="pics"><figure><img src="@MODEL@" alt="主人公の設計図"><figcaption><b>1枚目</b> M01_player_model.png</figcaption></figure><figure><img src="@GRID@" alt="8コマの枠の見本"><figcaption><b>2枚目</b> guide_grid_4x2.png</figcaption></figure></div>
<p class="note">ここにある絵は確認用の縮小版です。添付には、別に受け取った元の画像を使ってください。</p></section>
<nav aria-label="素材の一覧">@NAV@</nav>
@CARDS@
<section class="common"><h2>どの絵でも使える直し方</h2><p>同じチャットで続けて送ります。3回直してもだめなら、新しいチャットで最初から作り直すほうが早いです。</p><ul class="fix">@COMMON@</ul></section>
</main><script>
document.querySelectorAll('.copy button').forEach(function(b){var label=b.textContent;b.onclick=function(){
var pre=b.previousElementSibling,done=function(ok){b.textContent=ok?'コピーしました':'文を選択しました。長押しでコピーしてください';setTimeout(function(){b.textContent=label},2500)};
var old=function(){var r=document.createRange();r.selectNodeContents(pre);var s=getSelection();s.removeAllRanges();s.addRange(r);var ok=false;try{ok=document.execCommand('copy')}catch(e){}done(ok)};
if(navigator.clipboard&&window.isSecureContext)navigator.clipboard.writeText(pre.textContent).then(function(){done(true)},old);else old()}});
document.querySelectorAll('[data-id]').forEach(function(c){var k='ps2-'+c.dataset.id,a=document.querySelector('[data-nav="'+c.dataset.id+'"]');
try{c.checked=localStorage.getItem(k)==='1'}catch(e){}a.classList.toggle('ok',c.checked);
c.onchange=function(){a.classList.toggle('ok',c.checked);try{localStorage.setItem(k,c.checked?'1':'0')}catch(e){}}});
</script></body></html>
'''

if __name__ == "__main__":
    main()
