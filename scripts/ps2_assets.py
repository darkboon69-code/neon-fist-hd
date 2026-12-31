#!/usr/bin/env python3
"""assets/ps2/ の画像を docs/ps2/sheets.json の表どおりに加工し、src/assets/ps2/ へ書き出す。

  python3 scripts/ps2_assets.py                 取り込む（npm run build:ps2）
  python3 scripts/ps2_assets.py --preview DIR   確認用の一覧画像も DIR に書き出す

キャラは、必要な 8 コマのシートがすべてそろった組だけを書き出す（docs/ps2/03_SPEC.md 2 章）。
ずれの直しは scripts/ps2_overrides.json に書く:
  {"P02": {"scale": 1.05, "cells": {"walk3": {"dx": 2, "dy": -1}}}}
  scale … 絵が小さく描かれていたら 1 より大きくする ／ dx（前へ）・dy（下へ）… 論理座標でずらす
  cells の中の scale … そのコマだけの大きさ（シートの scale の代わり） ／ flip … 左右を裏返す（後ろ向きに描かれたコマ）
  "off": ["player"] と書くと、素材がそろっていても、そのキャラは今の絵のまま動かす
  edge … エフェクトがコマの左右で切れているとき、その位置（コマの幅に対する割合）
  holes … true にすると、白などの単色背景の絵で、足の間などに残った小さなすき間も抜く
"""
import argparse
import json
import re
import shutil
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

from build_single_html import components, grow, split_sheet

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets/ps2"
OUT = ROOT / "src/assets/ps2"
TABLE = ROOT / "docs/ps2/sheets.json"
OVERRIDES = ROOT / "scripts/ps2_overrides.json"
EXTS = (".png", ".webp", ".jpg", ".jpeg")

# 立ち姿の身長（論理座標）。絵ではコマの高さの STAND 倍で描く約束
HEIGHT = {"player": 72, "awaken": 72, "grunt": 72, "knife": 71, "speed": 70, "heavy": 85, "bancho": 87, "yojimbo": 87, "sosui": 91}
STAND = 0.55
# コマの縦横比（16:9 を 4×2 に分けたもの）。半分ずつ作った横長の画像でも縮尺を求められるようにする
CELL_RATIO = 9 / 8
# 書き出す細かさ（論理座標 1 あたりのピクセル数）
# 主人公は、画質「最高」（1920×1080、倍率 6）の画面とちょうど同じ細かさにする
DENSITY = {"player": 6, "awaken": 6, "bancho": 3.2, "yojimbo": 3.2, "sosui": 3.2}
FOE_DENSITY = 3.0
# WebP の画質（色, 透明度）。書いていない組は 78, 80
QUALITY = {"player": (88, 95), "awaken": (88, 95)}
# エフェクトの 1 コマの高さ（ピクセル）と、それが論理座標でいくつにあたるか
FX_CELL, FX_HEIGHT = 240, 110
# なくても、その組を使える（見切りの絵は dash で代用する）
OPTIONAL = {"P15", "A16"}
# 基準点の x。ここにない絵は上半身の中央
HEAD = re.compile(r"^(tatsumaki|fireSpin|spin)\d")
BODY = re.compile(r"^(down|air|evade)\d")
# 小物の大きさ（論理座標の幅と高さ）。src/assets/atlas.ts の props に合わせる
PROP_SIZE = {
    "break": [(24, 37), (40, 37), (35, 37), (41, 38), (26, 32), (34, 24), (32, 37), (40, 28)],
    "items": [(24, 21), (23, 19), (24, 22), (22, 23), (15, 15), (16, 15), (18, 14), (17, 16)],
}
STILL_SIZE = {"portrait": (600, 800), "title": (1280, 720), "ending_normal": (1280, 720), "ending_true": (1280, 720)}
CUTIN_SIZE = (1280, 548)


class SheetError(Exception):
    pass


# ---- 背景を抜く
def border(a, share=0.02):
    m = max(2, int(min(a.shape[:2]) * share))
    return np.concatenate([a[:m].reshape(-1, a.shape[2]), a[-m:].reshape(-1, a.shape[2]),
                           a[:, :m].reshape(-1, a.shape[2]), a[:, -m:].reshape(-1, a.shape[2])])


def is_checker(edge):
    """透明を表す市松模様（灰色と白の 2 色）が、絵として描き込まれているか"""
    c = edge[:, :3].astype(np.int16)
    gray = (c.max(axis=1) - c.min(axis=1)) < 14
    if gray.mean() < 0.9:
        return False
    v = c[gray].mean(axis=1)
    low, high = np.percentile(v, 15), np.percentile(v, 85)
    if high - low < 8:
        return False
    near = (np.abs(v - low) < (high - low) * 0.25) | (np.abs(v - high) < (high - low) * 0.25)
    return bool(near.mean() > 0.85)


def spread(c, solid, steps):
    """solid の色を、周りへ 1px ずつ平均しながら延ばす"""
    c, known = c.copy(), solid.copy()
    for _ in range(steps):
        total, weight = np.zeros_like(c), np.zeros(known.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            k = np.roll(known, (dy, dx), (0, 1))
            total += np.roll(c, (dy, dx), (0, 1)) * k[..., None]
            weight += k
        new = ~known & (weight > 0)
        c[new] = total[new] / weight[new][:, None]
        known |= new
    return c


def cut_background(image, holes=False):
    """透過 PNG はそのまま、単色の背景は抜いて RGBA にする"""
    a = np.asarray(image.convert("RGBA")).copy()
    edge = border(a)
    # 胸から上の一枚絵は下端まで描かれているため、縁の一部が透明なら透過画像とみなす
    if (edge[:, 3] < 16).mean() > 0.25:
        a[a[..., 3] < 8] = 0
        return a
    if is_checker(edge):
        raise SheetError("透明ではなく、市松模様が絵として描き込まれています")
    key = np.median(edge[:, :3], axis=0)
    c = a[..., :3].astype(np.float32)
    diff = np.abs(c - key).max(axis=2)
    if (np.abs(edge[:, :3] - key).max(axis=1) < 40).mean() < 0.85:
        raise SheetError("背景が透明でも単色でもありません")
    paper = diff < 40
    if key.max() - key.min() > 120:
        outside = paper  # 緑など、人物に使わない鮮やかな色はどこにあっても背景
    else:
        labels = components(paper)
        count = np.bincount(labels.ravel())
        rim = np.unique(np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]]))
        exact = np.bincount(labels.ravel(), (diff < 10).ravel()) / np.maximum(count, 1)
        # 腕や足に囲まれた部分は、ほぼ背景そのものの色で、ある程度広いときだけ抜く
        back = (count > paper.size * 0.0002) & (exact > 0.9)
        if holes:
            back |= (count >= 8) & (exact > 0.6)  # 足の間などに残った小さなすき間も抜く
        back[rim] = True
        back[0] = False
        outside = back[labels]
    # 縁の 3px は、すぐ内側の色を延ばして本来の色とみなし、背景の色が混ざった割合だけ透かす
    fringe = grow(outside, 3) & ~outside
    body = spread(c, ~outside & ~fringe, 6)
    line = body - key
    mix = ((c - key) * line).sum(axis=2) / np.maximum((line ** 2).sum(axis=2), 1)
    alpha = np.where(outside, 0, np.where(fringe, np.clip(mix, 0, 1), 1)).astype(np.float32)
    c = np.where(fringe[..., None], body, c)
    if key[1] > key[0] + 80 and key[1] > key[2] + 80:
        near = grow(outside, 4)
        c[..., 1] = np.where(near, np.minimum(c[..., 1], np.maximum(c[..., 0], c[..., 2])), c[..., 1])
    out = np.dstack([np.clip(c, 0, 255), alpha * 255]).round().astype(np.uint8)
    out[out[..., 3] < 8] = 0
    return out


# ---- コマに分ける
def split_cells(a, rows):
    """4 列のシートを左上から順に分け、余白を落として返す。枠を越えた腕や武器は切らない"""
    owner = split_sheet(a[..., 3], rows, 4)
    out = []
    for i in range(rows * 4):
        mine = (owner == i + 1) & (a[..., 3] > 0)
        if not mine.any():
            raise SheetError(f"{i + 1} コマ目に何も描かれていないか、隣のコマとつながっています")
        ys, xs = np.nonzero(mine)
        box = np.s_[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
        cell = a[box].copy()
        cell[~mine[box]] = 0
        out.append(cell)
    return out


def body_of(rgba):
    """いちばん大きなかたまり（体）の範囲"""
    labels = components(rgba[..., 3] > 200)
    count = np.bincount(labels.ravel())[1:]
    if not count.size:
        raise SheetError("淡すぎて人物を見つけられないコマがあります")
    return np.nonzero(labels == count.argmax() + 1)


def shrink(rgba, scale):
    image = Image.fromarray(rgba)
    if scale == 1:
        return image
    size = (max(1, round(image.width * scale)), max(1, round(image.height * scale)))
    # 透明部分の色が縁ににじまないよう、透明度を掛けた状態で縮める
    return image.convert("RGBa").resize(size, Image.Resampling.LANCZOS).convert("RGBA")


def fit_cell(rgba, name, density, target, tweak):
    by, bx = body_of(rgba)
    ys, xs = np.nonzero(rgba[..., 3] > 6)
    x0, y0 = xs.min(), ys.min()
    top, bottom = by.min(), np.percentile(by, 99.9)
    part = (0, 0.14) if HEAD.match(name) else (0, 1) if BODY.match(name) else (0.08, 0.5)
    rows = (by >= top + (bottom - top) * part[0]) & (by <= top + (bottom - top) * part[1])
    ax, ay = float(np.median(bx[rows])) - x0, float(bottom) + 1 - y0
    scale = min(1, target / density)
    image = shrink(rgba[y0:ys.max() + 1, x0:xs.max() + 1], scale)
    out = density * scale
    meta = {"ax": round(ax * scale - tweak.get("dx", 0) * out, 1), "ay": round(ay * scale - tweak.get("dy", 0) * out, 1),
            "density": round(out, 3)}
    return image, meta, (bottom + 1 - top) / density


def cover(image, size):
    """縦横比を保って、枠いっぱいに切り抜く"""
    w, h = size
    k = max(w / image.width, h / image.height)
    a = shrink(np.asarray(image), k)
    x, y = (a.width - w) // 2, (a.height - h) // 2
    return a.crop((x, y, x + w, y + h))


# ---- 種類ごとの加工。[(書き出す名前, 画像, 位置の情報, 品質)] と注意書きを返す
def do_cells(entry, parts, tweak):
    set_, notes, result, heights = entry["set"], [], [], []
    cells = []
    for image, rows in parts:
        a = cut_background(image, tweak.get("holes", False))
        cell_h = a.shape[0] / 2 if rows == 2 else a.shape[1] / 4 * CELL_RATIO
        cells += [(c, cell_h) for c in split_cells(a, rows)]
    for (cell, cell_h), name in zip(cells, entry["frames"], strict=True):
        fix = tweak.get("cells", {}).get(name, {})
        density = cell_h * STAND / HEIGHT[set_] / fix.get("scale", tweak.get("scale", 1))
        if fix.get("flip"):
            cell = cell[:, ::-1]
        image, meta, tall = fit_cell(cell, name, density, DENSITY.get(set_, FOE_DENSITY), fix)
        result.append((f"{set_}/{name}", image, meta, QUALITY.get(set_, (78, 80))[0]))
        heights.append(tall)
    # 歩きは 8 コマとも立ち姿なので、約束の身長と比べられる
    if entry["frames"][0].startswith("walk"):
        k = float(np.median(heights)) / HEIGHT[set_]
        if abs(k - 1) > 0.06:
            notes.append(f"歩きの身長が約束の {k:.2f} 倍です。scale を {1 / k * tweak.get('scale', 1):.2f} にすると合います")
    return result, notes


def do_fx(entry, parts, tweak):
    """黒い背景の炎や光。明るさを透明度に変え、光っている所だけを切り出す。基準点はコマの中心"""
    a = np.asarray(parts[0][0].convert("RGB")).astype(np.float32)
    rim = round(a.shape[0] * 0.006)  # 画像の端に残る、色のついた線を消す
    a[:rim] = a[-rim:] = a[:, :rim] = a[:, -rim:] = 0
    ch, cw = a.shape[0] // 2, a.shape[1] // 4
    # コマの左右で切れている炎は、端へ向けて薄くする（edge はコマの幅に対する、切れている位置）
    edge = tweak.get("edge", 0) * cw
    side = np.minimum(np.arange(cw), np.arange(cw)[::-1])
    fade = np.clip((side - edge) / (cw * 0.07), 0, 1) if edge else np.ones(cw)
    out = []
    for i in range(8):
        c = np.clip((a[i // 4 * ch:(i // 4 + 1) * ch, i % 4 * cw:(i % 4 + 1) * cw] - 14) / 241, 0, 1)
        alpha = c.max(axis=2)
        color = c / np.maximum(alpha, 1e-3)[..., None]
        alpha = alpha * fade
        ys, xs = np.nonzero(alpha > 0.06)
        x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
        rgba = (np.dstack([color, alpha]) * 255)[y0:y1, x0:x1]
        k = min(1, FX_CELL / ch)
        image = shrink(rgba.round().astype(np.uint8), k)
        info = {"ax": round((cw / 2 - x0) * k, 1), "ay": round((ch / 2 - y0) * k, 1), "density": round(FX_CELL / FX_HEIGHT, 3)}
        out.append((f"fx/{entry['name']}{i + 1}", image, info, 74))
    return out, []


def do_props(entry, parts, tweak):
    out = []
    for i, (cell, size) in enumerate(zip(split_cells(cut_background(parts[0][0]), 2), PROP_SIZE[entry["name"]], strict=True), 1):
        ys, xs = np.nonzero(cell[..., 3] > 6)
        cell = cell[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
        density = max(cell.shape[1] / size[0], cell.shape[0] / size[1]) / tweak.get("scale", 1)
        k = min(1, 4 / density)
        image = shrink(cell, k)
        out.append((f"props/{entry['name']}{i}", image, {"ax": round(image.width / 2, 1), "ay": image.height, "density": round(density * k, 3)}, 82))
    return out, []


def do_bg(entry, parts, _):
    image = parts[0][0].convert("RGBA")
    layer, notes = entry["layer"], []
    a = np.asarray(image)
    top = a[: int(a.shape[0] * 0.05)]
    if layer != "far" and (top[..., 3] < 16).mean() < 0.3:
        if is_checker(top.reshape(-1, 4)):
            raise SheetError("透明ではなく、市松模様が絵として描き込まれています")
        notes.append("上側が透明になっていません")
    return [(f"bg/{entry['theme']}_{layer}{entry['index']}", cover(image, (960, 540)), None, 76 if layer == "mid" else 74)], notes


def do_still(entry, parts, _):
    name = entry["name"]
    size = STILL_SIZE.get(name, CUTIN_SIZE)
    image = parts[0][0].convert("RGBA")
    if name == "portrait" or name.startswith("cutin"):
        image = Image.fromarray(cut_background(image))
    if name == "portrait":
        a = np.asarray(image)
        ys, xs = np.nonzero(a[..., 3] > 6)
        a = a[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
        return [(f"still/{name}", shrink(a, min(1, size[1] / a.shape[0])), None, 82)], []
    return [(f"still/{name}", cover(image, size), None, 82)], []


KINDS = {"cells": do_cells, "fx": do_fx, "props": do_props, "bg": do_bg, "still": do_still}


def find(stem):
    return next((p for e in EXTS if (p := SRC / f"{stem}{e}").exists()), None)


def files_of(entry):
    """1 枚の画像、または半分ずつの _a・_b。[(パス, 段数)]"""
    stem = Path(entry["file"]).stem
    whole = find(stem)
    if whole:
        return [(whole, 2)]
    halves = [find(f"{stem}_{s}") for s in "ab"]
    return [(p, 1) for p in halves] if entry["kind"] == "cells" and all(halves) else []


def work(job):
    entry, files, tweak = job
    try:
        done, notes = KINDS[entry["kind"]](entry, [(Image.open(p), rows) for p, rows in files], tweak)
        return entry["id"], done, notes, None
    except (SheetError, OSError, ValueError) as e:
        return entry["id"], [], [], str(e)


def write_preview(folder, entry, cells):
    """灰色と紺の上に並べ、最後に前後のコマを重ねた図を付ける。黄色い線が足元、縦線が基準点"""
    k, w, h, foot = 2, 330, 300, 262
    sheet = Image.new("RGB", (w * 5, h * 2))
    draw = ImageDraw.Draw(sheet)
    items = []
    for key, image, m, _ in cells:
        s = k / m["density"]
        small = image.resize((max(1, round(image.width * s)), max(1, round(image.height * s))), Image.Resampling.LANCZOS)
        items.append((key.split("/")[1], small, round(m["ax"] * s), round(m["ay"] * s)))
    for i in range(10):
        col, row = i % 5, i // 5
        x, y = col * w, row * h
        draw.rectangle((x, y, x + w, y + h), fill=(176, 176, 176) if (col + row) % 2 else (18, 22, 48))
        draw.line((x, y + foot, x + w, y + foot), fill=(250, 210, 0))
        draw.line((x + w // 2, y + foot - 8, x + w // 2, y + foot + 14), fill=(250, 210, 0))
    for i, (name, image, ax, ay) in enumerate(items):
        x, y = i % 4 * w, i // 4 * h
        sheet.paste(image, (x + w // 2 - ax, y + foot - ay), image)
        draw.text((x + 6, y + 6), name, fill=(255, 80, 80))
        ghost = image.copy()
        ghost.putalpha(image.getchannel("A").point(lambda v: v * 90 // 255))
        sheet.paste(ghost, (4 * w + w // 2 - ax, i // 4 * h + foot - ay), ghost)
    draw.text((4 * w + 6, 6), entry["id"], fill=(255, 80, 80))
    sheet.save(folder / f"{Path(entry['file']).stem}.png")


def build_ps2(preview=None):
    """取り込んで報告する。読めない画像があれば False"""
    table = json.loads(TABLE.read_text())
    overrides = json.loads(OVERRIDES.read_text())
    off = set(overrides.get("off", []))
    found = {e["id"]: files_of(e) for e in table}
    jobs = [(e, found[e["id"]], overrides.get(e["id"], {})) for e in table if found[e["id"]] and e["kind"] in KINDS]
    with ProcessPoolExecutor() as pool:
        results = {id_: rest for id_, *rest in pool.map(work, jobs)}

    errors = {id_: r[2] for id_, r in results.items() if r[2]}
    ready = lambda e: e["id"] in results and e["id"] not in errors
    blocked = {}
    for set_ in HEIGHT:
        need = [e["id"] for e in table if e["kind"] == "cells" and e["set"] == set_ and e["id"] not in OPTIONAL]
        lacking = [e["id"] for e in table if e["id"] in need and not ready(e)]
        if lacking:
            blocked[set_] = (len(need) - len(lacking), len(need), lacking)

    for folder in [*HEIGHT, "fx", "props", "bg", "still"]:
        shutil.rmtree(OUT / folder, ignore_errors=True)
    if preview:
        Path(preview).mkdir(parents=True, exist_ok=True)
    meta, total = {}, 0
    for e in table:
        if not ready(e):
            continue
        done, notes, _ = results[e["id"]]
        for note in notes:
            print(f"注意 {e['id']} {e['title']}: {note}")
        if preview and e["kind"] == "cells":
            write_preview(Path(preview), e, done)
        if e["kind"] == "cells" and (e["set"] in blocked or e["set"] in off):
            continue
        for key, image, info, quality in done:
            path = OUT / f"{key}.webp"
            path.parent.mkdir(parents=True, exist_ok=True)
            image.save(path, quality=quality, alpha_quality=QUALITY.get(key.split("/")[0], (78, 80))[1], method=6)
            total += path.stat().st_size
            if info:
                meta[key] = info
    (OUT / "cells.json").write_text(json.dumps(meta, indent=1) + "\n")

    known = {Path(e["file"]).stem for e in table}
    known |= {f"{Path(e['file']).stem}_{s}" for e in table if e["kind"] == "cells" for s in "ab"}
    for p in sorted(SRC.glob("*")):
        if p.is_file() and p.name != "README.md" and (p.stem not in known or p.suffix.lower() not in EXTS):
            print(f"名前が違います（使いません）: {p.name}")
    for id_, reason in errors.items():
        print(f"エラー {id_}: {reason}")
    have = sum(1 for f in found.values() if f)
    print(f"PS2 素材: {have} / {len(table)} 枚、書き出し {total / 1024:.0f} KB")
    if have:
        for set_, (n, all_, lacking) in blocked.items():
            if n or any(id_ in errors for id_ in lacking):
                print(f"  {set_}: {n} / {all_} 枚。そろうまで今の絵で動きます（残り: {', '.join(lacking)}）")
        done = [s for s in HEIGHT if s not in blocked and s not in off]
        print(f"  新しい絵で動くキャラ: {', '.join(done) or 'なし'}")
        if off:
            print(f"  今の絵のまま使うキャラ（off の指定）: {', '.join(sorted(off))}")
    return not errors


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--preview", help="確認用の一覧画像を書き出すフォルダ")
    sys.exit(0 if build_ps2(parser.parse_args().preview) else 1)
