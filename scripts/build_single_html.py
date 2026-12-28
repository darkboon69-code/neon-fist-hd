#!/usr/bin/env python3
"""assets/ の画像と音声をゲーム用に加工し、単体の index.html をビルドする。

  python3 scripts/build_single_html.py              素材の加工 → npm run build
  python3 scripts/build_single_html.py --assets     素材の加工だけ
  python3 scripts/build_single_html.py --preview F  透過結果の一覧画像も F に書き出す

必要なもの: Python 3, Pillow, numpy, ffmpeg（音声を加工するとき）, Node.js（ビルドするとき）
"""
import argparse
import json
import shutil
import subprocess
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets"
OUT_IMG = ROOT / "src/assets/hd"
OUT_VOICE = ROOT / "src/assets/voice"
OUT_SE = ROOT / "src/assets/se"

# (ファイル, 列数, 行の境目の y, [(組, 論理座標 1 あたりのピクセル数, コマ名の並び)...])
# コマ名の末尾の "<" は、左向きに描かれているので反転する印。"-" は使わないセル
SHEETS = [
    ("player_normal_sheet.jpg", 4, (0, 288, 576, 864), [
        ("player", 3.65, "idle1 - - dash"),
        ("player", 3.65, "jab straight upper jumpKick"),
        ("player", 3.65, "specialRush grab hurt down"),
    ]),
    ("player_awaken_sheet.jpg", 4, (0, 288, 576, 864), [
        ("awaken", 3.65, "awakenTransform awakenIdle awakenWalk awakenDash"),
        ("awaken", 3.65, "highKick awakenJab awakenStraight awakenUpper"),
        ("awaken", 3.65, "awakenTornadoKick awakenSuperFinisher awakenHurt awakenVictory"),
    ]),
    ("enemies_sheet.jpg", 3, (0, 226, 436, 651, 864), [
        ("grunt", 2.85, "idle attack< hurt<"),
        ("knife", 2.85, "idle attack< hurt<"),
        ("heavy", 2.4, "idle attack< hurt<"),
        ("speed", 2.85, "idle attack< hurt<"),
    ]),
    ("bosses_sheet.jpg", 4, (0, 288, 576, 864), [
        ("bancho", 3.0, "idle attack special< hurt<"),
        ("yojimbo", 3.0, "idle attack special< hurt<"),
        ("sosui", 3.0, "idle attack special< hurt<"),
    ]),
]
# 囲まれた真っ白な部分を、この画素数から背景とみなす（目や歯は抜かない）
HOLE_MIN = 14
# 塗りつぶしが内側へ漏れる場所を守る範囲（セル内の多角形）
PROTECT = {"knife/attack": [[(42, 142), (92, 107), (104, 120), (62, 141)]]}
# 灰色の軌跡（刃の風切りなど）を半透明にする範囲
TRAILS = {"knife/attack": [[(0, 0), (384, 0), (384, 165), (0, 165)]]}
# 足元の基準点の x は不透明部分の中央値から決める。炎などに引かれてずれるコマだけ補正する
ANCHOR_SHIFT = {
    "awaken/awakenStraight": -28,
    "player/omniCharge": -14, "player/omniRushA": -14, "player/omniRushB": -14,
    "awaken/kick1": -14, "awaken/kick2": -14, "awaken/kick3": -14, "awaken/kick4": -14,
}
# あれば使う 1 コマだけの追加画像（白背景・右向き。シートのセルと同じ構図）
EXTRAS = [("player", "highKick", 3.65, "player_normal_highkick")]

# 透過済みの追加シート（assets/sprites/）。ファイルがなければその絵だけ飛ばし、ゲーム側は既存のコマで代用する
#   (ファイル, 列数, 基準点の決め方, 行ごとの (組, [(コマ名, 論理座標 1 あたりのピクセル数)...]))
# 基準点の x: "trunk" = 上半身の中央（歩きで胴がぶれない）, "head" = 頭の中央（回転軸）, "body" = 全体の中央
SPRITES = [
    ("01_player_walk_4f.png", 4, "trunk", [("player", "walk1:9.25 walk2:9.25 walk3:9.25 walk4:9.25")]),
    ("02_player_weapon_attack_2x2.png", 2, "body", [
        ("player", "pipeWindup:4.85 pipeSwing:4.85"),
        ("player", "bokkenWindup:4.85 bokkenSwing:4.85"),
    ]),
    ("03_player_pipe_idle_walk_4f.png", 4, "trunk", [("player", "pipeIdle:8.4 pipeWalk1:8.4 pipeWalk2:8.4 pipeWalk3:8.4")]),
    ("04_player_bokken_idle_walk_4f.png", 4, "trunk", [
        ("player", "bokkenIdle:7.7 bokkenWalk1:7.7 bokkenWalk2:7.7 bokkenWalk3:7.7"),
    ]),
    ("05_player_heal_items_3f.png", 3, "trunk", [("player", "eatNikuman:9.1 eatRamen:9.1 healed:9.1")]),
    ("06_player_special_omni_rush_4f.png", 4, "head", [("player", "omniCharge:5 omniRushA:5 omniRushB:5 omniFinish:5")]),
    ("07_player_jump_tatsumaki_4f.png", 4, "head", [("player", "tatsumaki1:6.8 tatsumaki2:6.8 tatsumaki3:6.8 tatsumaki4:6.8")]),
    ("08_awaken_jump_tatsumaki_4f.png", 4, "head", [("awaken", "tatsumaki1:13.6 tatsumaki2:13.6 tatsumaki3:13.6 tatsumaki4:13.6")]),
    ("09_enemies_regular_walk_4x3.png", 3, "trunk", [
        ("grunt", "walk1:3.58 walk2:3.58 walk3:3.58"),
        ("heavy", "walk1:3.05 walk2:3.05 walk3:3.05"),
        ("knife", "walk1:3.6 walk2:3.6 walk3:3.6"),
        ("speed", "walk1:3.65 walk2:3.65 walk3:3.65"),
    ]),
    ("10_enemies_boss_walk_3x3.png", 3, "trunk", [
        ("bancho", "walk1:3.15 walk2:3.15 walk3:3.15"),
        ("yojimbo", "walk1:3.1 walk2:3.1 walk3:3.1"),
        ("sosui", "walk1:3.05 walk2:3.05 walk3:3.05"),
    ]),
    ("11_enemies_regular_down_getup_4x2.png", 2, "body", [
        ("grunt", "down:9.2 getup:9.2"),
        ("heavy", "down:7.8 getup:7.8"),
        ("knife", "down:9.2 getup:9.2"),
        ("speed", "down:9.2 getup:9.2"),
    ]),
    ("12_enemies_boss_down_getup_3x2.png", 2, "body", [
        ("bancho", "down:9.8 getup:8.2"),
        ("yojimbo", "down:9.8 getup:8.2"),
        ("sosui", "down:9.8 getup:8.2"),
    ]),
    ("13_awaken_attack_kicks_4f.png", 4, "head", [("awaken", "kick1:10.3 kick2:10.3 kick3:10.3 kick4:10.3")]),
    ("14_awaken_weapon_attack_2x2.png", 2, "body", [
        ("awaken", "pipeWindup:9.7 pipeSwing:9.7"),
        ("awaken", "bokkenWindup:9.7 bokkenSwing:9.7"),
    ]),
    ("15_awaken_pipe_idle_walk_4f.png", 4, "trunk", [
        ("awaken", "pipeIdle:16.8 pipeWalk1:16.8 pipeWalk2:16.8 pipeWalk3:16.8"),
    ]),
    ("16_awaken_bokken_idle_walk_4f.png", 4, "trunk", [
        ("awaken", "bokkenIdle:15.4 bokkenWalk1:15.4 bokkenWalk2:15.4 bokkenWalk3:15.4"),
    ]),
]
# 書き出す細かさの上限（論理座標 1 あたりのピクセル数）
SPRITE_DENSITY = 4.0


def grow(mask, n=1):
    for _ in range(n):
        m = mask.copy()
        m[1:] |= mask[:-1]
        m[:-1] |= mask[1:]
        m[:, 1:] |= mask[:, :-1]
        m[:, :-1] |= mask[:, 1:]
        mask = m
    return mask


def flood(seed, passable):
    region = seed & passable
    while True:
        nxt = grow(region) & passable
        if nxt.sum() == region.sum():
            return region
        region = nxt


def area(shape, polygons):
    mask = Image.new("1", shape[::-1])
    for points in polygons:
        ImageDraw.Draw(mask).polygon(points, fill=1)
    return np.asarray(mask)


def patches(mask):
    """つながった部分ごとに分ける"""
    mask = mask.copy()
    while mask.any():
        seed = np.zeros_like(mask)
        seed[tuple(np.argwhere(mask)[0])] = True
        patch = flood(seed, mask)
        mask &= ~patch
        yield patch


def cut_out(rgb, protect=(), trails=()):
    """白背景を抜く。輪郭線の外にある炎や光は「白の上に重ねた色」とみなして半透明に戻す。"""
    c = rgb.astype(np.float32)
    r, b = c[..., 0], c[..., 2]
    lum = c @ np.array([0.299, 0.587, 0.114], np.float32)
    low = c.min(axis=2)
    sat = c.max(axis=2) - low
    ink = lum < 100
    # 輪郭線のわずかな切れ目から内側へ漏れないよう、線を 1px 太らせて塗る
    wall = grow(ink) | area(ink.shape, protect)

    seed = np.zeros_like(ink)
    seed[0] = seed[-1] = seed[:, 0] = seed[:, -1] = True
    paper = ~wall & (low > 232)
    background = flood(seed, paper)
    # 腕や脚に囲まれて外周から届かない、ある程度の大きさの真っ白な部分も背景とみなす
    for patch in patches(~wall & ~background & (low > 244)):
        if patch.sum() >= HOLE_MIN:
            background |= flood(patch, paper)

    # 背景から、炎や光の色だけをたどって広げる。肌・白髪・布の色では止まる
    neutral = sat < 24
    skin = (r < 250) & (r - b > 24) & (r - b < 150) & (lum > 90) & (lum < 225)
    floor = np.arange(ink.shape[0])[:, None] > ink.shape[0] * 0.8
    gray_ok = floor | area(ink.shape, trails)
    effect = ~wall & ~skin & (~neutral | (low > 232) | gray_ok)
    outside = flood(background, effect | background)
    # 塗り残した輪郭のきわを 2px だけ含め、白いにじみを取り除く
    rim = grow(outside, 2) & grow(ink, 3) & ~outside & ~area(ink.shape, protect)
    # 体から離れた、輪郭線を持たない色の塊も光として扱う
    core = ~outside & ~grow(outside, 4)
    loose = ~outside & ~rim & ~neutral & ~grow(core, 7) & ~grow(ink, 4)
    fringe = ~outside & ~rim & neutral & (low > 185) & ~grow(core, 3) & ~grow(ink, 3)
    outside |= (loose | fringe) & ~area(ink.shape, protect)

    alpha = np.ones_like(lum)
    a = np.clip((1 - low / 255 - 0.03) / 0.97, 0, 1)
    region = outside | rim
    safe = np.maximum(a, 1e-3)[..., None]
    color = np.where(region[..., None], (c - (1 - safe) * 255) / safe, c)
    # 白地では淡く見えていた光を、暗い背景でも光って見える明るさと濃さにする
    lit = region & ~neutral
    color[lit] = color[lit] * 0.35 + c[lit] * 0.65
    glow = np.where(neutral, a, a**0.5)
    # 色味のない淡い部分は床の影か圧縮ノイズなので消す（輪郭線のにじみと刃の軌跡は残す）
    glow[neutral & ~grow(ink, 2) & ~area(ink.shape, trails)] = 0
    alpha[outside] = glow[outside]
    # 輪郭のきわは、紙の白が混ざった分だけ透かす（不透明のまま残すと白い点線に見える）
    edge = np.clip((236 - low) / 116, 0, 1)
    alpha[rim] = edge[rim]
    keep = np.maximum(edge, 1e-3)[..., None]
    color = np.where(rim[..., None], (c - (1 - keep) * 255) / keep, color)
    color[outside & neutral & area(ink.shape, trails)] = 230
    out = np.dstack([np.clip(color, 0, 255), alpha * 255]).round().astype(np.uint8)
    enclosed = ~region & ~grow(ink) & (low > 244)
    return out, enclosed


def cells():
    for file, cols, edges, layout in SHEETS:
        sheet = Image.open(SRC / file).convert("RGB")
        w = sheet.width // cols
        for r, (group, density, names) in enumerate(layout):
            for i, name in enumerate(names.split()):
                if name == "-":
                    continue
                box = (i * w, edges[r], (i + 1) * w, edges[r + 1])
                yield group, name.rstrip("<"), name.endswith("<"), density, np.asarray(sheet.crop(box))
    for group, name, density, stem in EXTRAS:
        for path in SRC.glob(f"{stem}.*"):
            image = Image.open(path).convert("RGB").resize((288, 288), Image.Resampling.LANCZOS)
            yield group, name, False, density, np.asarray(image)


def components(mask):
    """つながった部分に番号を振る（0 は背景）。行ごとの連続区間をつないでいく"""
    parent, spans, previous = [0], [], []

    def root(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for y, row in enumerate(mask):
        edges = np.flatnonzero(np.diff(np.r_[0, row.astype(np.int8), 0]))
        line = []
        for x0, x1 in zip(edges[::2], edges[1::2]):
            touching = [root(label) for a, b, label in previous if a <= x1 and b >= x0]
            label = min(touching, default=len(parent))
            if not touching:
                parent.append(label)
            for other in touching:
                parent[other] = label
            line.append((x0, x1, label))
            spans.append((y, x0, x1, label))
        previous = line
    labels = np.zeros(mask.shape, np.int32)
    for y, x0, x1, label in spans:
        labels[y, x0:x1] = root(label)
    return labels


def spread_owner(owner, faint, steps):
    """持ち主の決まった画素から、つながった淡い画素へ持ち主を広げる"""
    for _ in range(steps):
        spread = owner.copy()
        for source, target in (
            (np.s_[:-1, :], np.s_[1:, :]), (np.s_[1:, :], np.s_[:-1, :]),
            (np.s_[:, :-1], np.s_[:, 1:]), (np.s_[:, 1:], np.s_[:, :-1]),
        ):
            spread[target] = np.where(spread[target] == 0, owner[source], spread[target])
        owner = np.where(faint, spread, 0)
    return owner


def split_sheet(alpha, rows, cols):
    """シートの画素をコマごとの持ち主（1〜rows*cols、左上から）に分ける。腕や炎がセルの境目を越えていても切らない"""
    height, width = alpha.shape
    ys, xs = np.arange(height), np.arange(width)
    labels = components(alpha > 150)
    count = np.bincount(labels.ravel())
    total = np.maximum(count, 1)
    middle = np.bincount(labels.ravel(), np.repeat(ys, width)) / total
    center = np.bincount(labels.ravel(), np.tile(xs, height)) / total
    table = (middle * rows // height * cols + center * cols // width + 1).astype(np.int32)
    table[0] = count[0] = 0
    bodies = [int(np.argmax(np.where(table == i + 1, count, 0))) for i in range(rows * cols)]
    # 小さな炎や火の粉は、セルの位置ではなく、いちばん近い大きな絵の持ち物とみなす
    large = count >= count[bodies].min() * 0.02
    spots = np.argwhere(large[labels[::4, ::4]]) * 4
    near = labels[spots[:, 0], spots[:, 1]]
    for label in np.flatnonzero((count > 0) & ~large):
        gap = ((spots - (middle[label], center[label])) ** 2).sum(axis=1)
        table[label] = table[near[gap.argmin()]]
    # 輪郭のにじみや淡い効果も近い持ち主に付ける。遠くまでは粗い画像で広げる
    faint = alpha > 0
    owner = spread_owner(table[labels], faint, 8)
    small = (height // 4, width // 4)
    crop = np.s_[:small[0] * 4, :small[1] * 4]
    coarse = owner[crop].reshape(small[0], 4, small[1], 4).max(axis=(1, 3))
    coarse = spread_owner(coarse, np.ones(small, bool), 40).repeat(4, axis=0).repeat(4, axis=1)
    owner[crop] = np.where(faint[crop] & (owner[crop] == 0), coarse, owner[crop])
    rest = np.nonzero(faint & (owner == 0))
    owner[rest] = rest[0] * rows // height * cols + rest[1] * cols // width + 1
    return owner


def sheet_cells(entry):
    file, cols, anchor, layout = entry
    path = SRC / "sprites" / file
    if not path.exists():
        print(f"素材なし（代わりの絵で動きます）: {path.relative_to(ROOT)}")
        return []
    sheet = np.asarray(Image.open(path).convert("RGBA"))
    owner = split_sheet(sheet[..., 3], len(layout), cols)
    out = []
    for r, (group, names) in enumerate(layout):
        for i, item in enumerate(names.split()):
            name, density = item.split(":")
            cell = sheet.copy()
            cell[owner != r * cols + i + 1] = 0
            out.append((f"{group}/{name}", *fit_sprite(cell, anchor, float(density))))
    return out


def sprite_cells():
    """透過済みシートのコマを (キー, 画像, 基準点, 細かさ) にして返す"""
    with ProcessPoolExecutor() as pool:
        for found in pool.map(sheet_cells, SPRITES):
            yield from found


def fit_sprite(rgba, anchor, density):
    ys, xs = np.nonzero(rgba[..., 3] > 6)
    rgba = rgba[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    # 足元は、効果ではなく体（いちばん大きなかたまり）で測る
    labels = components(rgba[..., 3] > 200)
    body = labels == np.bincount(labels.ravel())[1:].argmax() + 1
    by, bx = np.nonzero(body)
    top, bottom = by.min(), np.percentile(by, 99.9)
    part = {"body": (0, 1), "trunk": (0.08, 0.5), "head": (0, 0.14)}[anchor]
    rows = (by >= top + (bottom - top) * part[0]) & (by <= top + (bottom - top) * part[1])
    ax, ay = float(np.median(bx[rows])), float(bottom)
    image = Image.fromarray(rgba)
    scale = min(1, SPRITE_DENSITY / density)
    if scale < 1:
        size = (max(1, round(image.width * scale)), max(1, round(image.height * scale)))
        # 透明部分の色が縁ににじまないよう、透明度を掛けた状態で縮める
        image = image.convert("RGBa").resize(size, Image.Resampling.LANCZOS).convert("RGBA")
    return image, ax * scale, ay * scale, density * scale


def build_images(preview):
    for group in {g for *_, layout in SHEETS for g, _, _ in layout}:
        shutil.rmtree(OUT_IMG / group, ignore_errors=True)
    meta, tiles = {}, []
    for group, name, mirrored, density, rgb in cells():
        key = f"{group}/{name}"
        rgba, enclosed = cut_out(rgb, PROTECT.get(key, ()), TRAILS.get(key, ()))
        h, w = rgba.shape[:2]
        # 隣のセルで切れた効果が直線に見えないよう、端に届いている側だけぼかす
        ramp = np.clip(np.arange(w) / 40, 0, 1)
        if (rgba[:, :3, 3] > 30).any():
            rgba[..., 3] = (rgba[..., 3] * ramp).astype(np.uint8)
        if (rgba[:, -3:, 3] > 30).any():
            rgba[..., 3] = (rgba[..., 3] * ramp[::-1]).astype(np.uint8)
        solid = rgba[..., 3] > 250
        ys, xs = np.nonzero(rgba[..., 3] > 6)
        x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
        by, bx = np.nonzero(solid)
        ax = float(np.median(bx)) + ANCHOR_SHIFT.get(key, 0)
        ay = float(np.percentile(by, 99.9))
        img = Image.fromarray(rgba).crop((x0, y0, x1, y1))
        ax -= x0
        if mirrored:
            img = img.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
            ax = img.width - ax
        path = OUT_IMG / f"{key}.webp"
        path.parent.mkdir(parents=True, exist_ok=True)
        img.save(path, quality=86, alpha_quality=90, method=6)
        meta[key] = {"ax": round(ax, 1), "ay": round(ay - y0, 1), "density": density}
        tiles.append((key, img, meta[key], enclosed.sum(), rgba, enclosed))
    for key, img, ax, ay, density in sprite_cells():
        ax += ANCHOR_SHIFT.get(key, 0)
        img.save(OUT_IMG / f"{key}.webp", quality=86, alpha_quality=90, method=6)
        meta[key] = {"ax": round(ax, 1), "ay": round(ay, 1), "density": round(density, 3)}
        tiles.append((key, img, meta[key], 0, None, None))
    (OUT_IMG / "cells.json").write_text(json.dumps(meta, indent=1) + "\n")
    if preview:
        write_preview(tiles, preview)
    total = sum(p.stat().st_size for p in OUT_IMG.glob("*/*.webp"))
    print(f"画像 {len(tiles)} コマ / {total / 1024:.0f} KB")


def write_preview(tiles, path):
    size, cols = 380, 6
    rows = -(-len(tiles) // cols)
    canvas = Image.new("RGB", (cols * size, rows * size), (30, 70, 90))
    draw = ImageDraw.Draw(canvas)
    for i, (key, img, m, _, _, _) in enumerate(tiles):
        ox, oy = i % cols * size, i // cols * size
        x, y = ox + size // 2 - round(m["ax"]), oy + size - 14 - round(m["ay"])
        canvas.paste(img, (x, y), img)
        draw.line((ox + size // 2, oy + size - 14, ox + size // 2, oy + size), fill=(255, 255, 0))
        draw.text((ox + 4, oy + 4), key, fill=(255, 255, 255))
    canvas.save(path)


# 出力名: 使う区間（秒）の並び。区間どうしは短い間を空けてつなぎ、"~" の後は間を空けず滑らかにつなぐ
VOICES = {
    "voice_attack1": ("voice_attack_ata.wav", [(0, 0.46)]),
    "voice_attack2": ("voice_attack_ata.wav", [(0.84, 1.6)]),
    "voice_kick": ("voice_kick_howata.wav", [(0.2, 0.7), (0.94, 1.46), (2.1, 2.46)]),
    # 叫びの伸ばしが 5 秒以上あるため、立ち上がりと終わりだけをつなぐ
    "voice_awaken": ("voice_awaken_roar.wav", [(1.1, 2.0), "~", (5.05, 5.8), (6.25, 9.05), (9.28, 11.6)]),
    "voice_rush": ("voice_special_hyakuretsu.wav", [(0, 1.52)]),
    "voice_finish": ("voice_special_hyakuretsu.wav", [(1.78, 2.42), (2.74, 4.53)]),
}
# 出力名: (元のファイル, 音量をそろえる目標 RMS, ビットレート)。声と重なる 2 本は控えめにする
SOUNDS = {
    "se_jump": ("se_jump.wav", 0.12, "64k"),
    "se_awaken": ("se_awaken.wav", 0.11, "80k"),
    "se_special_omni_rush": ("se_special_omni_rush.wav", 0.1, "80k"),
}
RATE = 24000
GAP = 0.07


def build_sounds():
    OUT_SE.mkdir(parents=True, exist_ok=True)
    for name, (file, loudness, bitrate) in SOUNDS.items():
        path = SRC / "se" / file
        if not path.exists():
            print(f"素材なし（合成音で鳴ります）: {path.relative_to(ROOT)}")
            continue
        raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", "44100", "-f", "f32le", "-"],
                             capture_output=True, check=True).stdout
        wave = np.frombuffer(raw, np.float32)
        loud = np.flatnonzero(np.abs(wave) > 0.004)
        wave = wave[loud[0]:loud[-1] + 1]
        heard = wave[np.abs(wave) > 0.02]
        wave = np.tanh(wave * (loudness / np.sqrt((heard**2).mean()))).astype(np.float32)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", "44100", "-ac", "1", "-i", "-",
                        "-c:a", "libmp3lame", "-b:a", bitrate, OUT_SE / f"{name}.mp3"], input=wave.tobytes(), check=True)
        print(f"効果音 {name}: {wave.size / 44100:.2f} 秒 / 最大 {np.abs(wave).max():.2f}")


def build_voices():
    OUT_VOICE.mkdir(parents=True, exist_ok=True)
    for name, (file, parts) in VOICES.items():
        raw = subprocess.run(["ffmpeg", "-v", "error", "-i", SRC / file, "-ac", "1", "-ar", str(RATE), "-f", "f32le", "-"],
                             capture_output=True, check=True).stdout
        wave = np.frombuffer(raw, np.float32)
        out, blend = np.zeros(0, np.float32), False
        for part in parts:
            if part == "~":
                blend = True
                continue
            clip = wave[int(part[0] * RATE):int(part[1] * RATE)].copy()
            edge = np.linspace(0, 1, int((0.12 if blend else 0.006) * RATE), dtype=np.float32)
            clip[:edge.size] *= edge
            tail = np.linspace(1, 0, int(0.006 * RATE), dtype=np.float32)
            clip[-tail.size:] *= tail
            if blend:
                out[-edge.size:] *= edge[::-1]
                out[-edge.size:] += clip[:edge.size]
                out = np.concatenate([out, clip[edge.size:]])
            else:
                gap = np.zeros(int(GAP * RATE) if out.size else 0, np.float32)
                out = np.concatenate([out, gap, clip])
            blend = False
        # 音量をそろえる。大きな山は歪ませずに丸める
        voiced = out[np.abs(out) > 0.02]
        out = np.tanh(out * (0.2 / np.sqrt((voiced**2).mean()))) * 0.95
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-",
                        "-c:a", "libmp3lame", "-b:a", "56k", OUT_VOICE / f"{name}.mp3"], input=out.tobytes(), check=True)
        print(f"音声 {name}: {out.size / RATE:.2f} 秒")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--assets", action="store_true", help="素材の加工だけを行う")
    parser.add_argument("--preview", help="透過結果の一覧画像を書き出す")
    args = parser.parse_args()
    build_images(args.preview)
    build_voices()
    build_sounds()
    from ps2_assets import build_ps2  # 互いに読み込むため、ここで読む

    build_ps2()
    if not args.assets:
        subprocess.run([shutil.which("npm") or "npm", "run", "build"], cwd=ROOT, check=True)
