// STAGE 1 の背景：夜の小樽運河。手前から石畳の散策路とガス灯、護岸、水面、対岸の石造倉庫、山と街明かり。
import { makeCanvas } from '../../engine/canvas';
import { VIEW_H, VIEW_W } from '../config';
import { BLEED, glow, HORIZON, rect, vertical } from './paint';
import { seededRandom } from './random';
import type { Theme } from './themes';

type Ctx = CanvasRenderingContext2D;
type Rnd = () => number;

/** 対岸の石垣の上端と、水面の始まり */
const QUAY = 66;
const WATER = 72;
/** 手前の護岸の上端 */
const PARAPET = 93;
const MID_W = 640;
const GROUND_W = 512;
const LAMP_EVERY = 256;
const LAMP_X = 92;
const FONT = '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif';

function poly(g: Ctx, fill: string | CanvasGradient, ...points: [number, number][]): void {
  g.fillStyle = fill;
  g.beginPath();
  for (const [x, y] of points) g.lineTo(x, y);
  g.fill();
}

const pick = <T>(rnd: Rnd, list: readonly T[]): T => list[Math.floor(rnd() * list.length)];

/** 長時間露光の写真のような、光条の出る街灯の光 */
function starburst(g: Ctx, x: number, y: number, r: number, color: string): void {
  glow(g, x, y, r, color, 0.6);
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.translate(x, y);
  for (let i = 0; i < 14; i++) {
    g.rotate(Math.PI / 7);
    const len = r * (i % 2 ? 0.62 : 0.95);
    const ray = g.createLinearGradient(0, 0, len, 0);
    ray.addColorStop(0, 'rgba(255,240,200,0.75)');
    ray.addColorStop(1, 'rgba(255,170,70,0)');
    poly(g, ray, [0, -0.35], [len, 0], [0, 0.35]);
  }
  g.restore();
}

type Wall = 'plaster' | 'stone' | 'brick';
interface Warehouse {
  w: number;
  top: number;
  wall: Wall;
  /** 平入りは屋根の斜面が、妻入りは三角の壁が正面に見える */
  roof: 'slope' | 'gable';
  tiles: [string, string];
  doors: number;
  ivy?: number;
  sign?: boolean;
}
const WALLS: Record<Wall, [string, string]> = {
  plaster: ['#8d7355', '#e6bd80'],
  stone: ['#5d5043', '#b98d5a'],
  brick: ['#6d3526', '#c4683a'],
};
const WAREHOUSES: Warehouse[] = [
  { w: 178, top: 34, wall: 'plaster', roof: 'slope', tiles: ['#1d6a62', '#0f3b40'], doors: 3, ivy: 52, sign: true },
  { w: 126, top: 36, wall: 'stone', roof: 'slope', tiles: ['#3a4356', '#1c2233'], doors: 3 },
  { w: 84, top: 32, wall: 'brick', roof: 'gable', tiles: ['#46384a', '#221a2a'], doors: 1 },
  // ここに橋のかかった切れ目が入る
  { w: 74, top: 37, wall: 'stone', roof: 'gable', tiles: ['#3a4356', '#1c2233'], doors: 1, ivy: 26 },
  { w: 100, top: 35, wall: 'plaster', roof: 'slope', tiles: ['#6a3a30', '#33191c'], doors: 2, sign: true },
];
const GAP_AFTER = 2;
const GAP_X = 388;
const GAP_W = 78;

/** 石や煉瓦の目地。1 個ずつ色を揺らす */
function masonry(g: Ctx, x: number, y: number, w: number, h: number, bw: number, bh: number, rnd: Rnd): void {
  for (let row = 0; row * bh < h; row++) {
    const rowH = Math.min(bh, h - row * bh);
    for (let bx = row % 2 ? -bw / 2 : 0; bx < w; bx += bw) {
      const left = Math.max(0, bx);
      const width = Math.min(w, bx + bw) - left;
      rect(g, x + left, y + row * bh, width, rowH, rnd() < 0.5 ? `rgba(255,225,170,${rnd() * 0.13})` : `rgba(20,8,20,${rnd() * 0.22})`); // prettier-ignore
      rect(g, x + left, y + row * bh, 0.25, rowH, 'rgba(20,10,16,0.45)');
    }
    rect(g, x, y + row * bh, w, 0.25, 'rgba(20,10,16,0.45)');
  }
}

function ivy(g: Ctx, x: number, top: number, w: number, rnd: Rnd): void {
  const greens = ['#1f3d24', '#2c5a2c', '#47702f', '#173020'];
  const reds = ['#8c2f22', '#b5482a', '#6a2420'];
  for (let i = 0; i < w * 26; i++) {
    const u = rnd();
    // 屋根際は茂り、下へ行くほどまばらに垂れる
    const reach = (QUAY - top) * (0.45 + 0.5 * Math.abs(Math.sin(u * 9 + 1)));
    const y = top + rnd() * rnd() * reach;
    g.fillStyle = pick(rnd, u > 0.62 && rnd() < 0.75 ? reds : greens);
    g.beginPath();
    g.arc(x + u * w, y, 0.4 + rnd() * 0.75, 0, Math.PI * 2);
    g.fill();
  }
}

function warehouse(g: Ctx, x: number, d: Warehouse, rnd: Rnd): void {
  const { w, top, wall } = d;
  const h = QUAY - top;
  const [dark, lit] = WALLS[wall];
  const ridge = top - (d.roof === 'gable' ? 17 : 15);
  // 壁は足元の照明で下ほど明るい
  const paint = vertical(g, ridge, QUAY, [
    [0, dark],
    [0.45, dark],
    [1, lit],
  ]);
  rect(g, x, top, w, h, paint);
  if (wall === 'stone') masonry(g, x, top, w, h, 7, 3.6, rnd);
  else if (wall === 'brick') masonry(g, x, top, w, h, 3.4, 1.5, rnd);
  else {
    // 漆喰の染みと、剥がれた跡
    for (let i = 0; i < w * 0.8; i++) {
      const sx = x + rnd() * (w - 4);
      rect(g, sx, top + rnd() * h * 0.6, 0.4 + rnd() * 2.4, 2 + rnd() * 10, `rgba(50,30,30,${0.04 + rnd() * 0.08})`);
    }
    rect(g, x, QUAY - 5, w, 5, 'rgba(60,40,36,0.35)');
  }

  if (d.roof === 'slope') {
    const roof = vertical(g, ridge, top, [
      [0, d.tiles[1]],
      [1, d.tiles[0]],
    ]);
    poly(g, roof, [x + 7, ridge], [x + w - 7, ridge], [x + w + 1.5, top + 1], [x - 1.5, top + 1]);
    g.strokeStyle = 'rgba(0,0,0,0.3)';
    g.lineWidth = 0.35;
    for (let i = 1; i < w / 5; i++) {
      const t = (i * 5) / w;
      g.beginPath();
      g.moveTo(x + 7 + t * (w - 14), ridge);
      g.lineTo(x + t * w, top);
      g.stroke();
    }
    rect(g, x + 7, ridge - 0.7, w - 14, 1, '#5a6478');
    // 採光用の小屋根
    for (let dx = 34; dx < w - 26; dx += 46) {
      const cx = x + dx;
      rect(g, cx - 4, top - 11, 8, 7, '#2a2630');
      rect(g, cx - 2.6, top - 9.6, 5.2, 4.6, '#ffc870');
      rect(g, cx - 0.2, top - 9.6, 0.5, 4.6, '#2a2630');
      poly(g, d.tiles[1], [cx, top - 15.5], [cx + 6, top - 10.6], [cx - 6, top - 10.6]);
      glow(g, cx, top - 7, 8, '#ff9a3c', 0.35);
    }
  } else {
    const mid = x + w / 2;
    g.save();
    g.beginPath();
    g.moveTo(x, top + 0.2);
    g.lineTo(mid, ridge);
    g.lineTo(x + w, top + 0.2);
    g.clip();
    rect(g, x, ridge, w, top - ridge + 0.5, paint);
    masonry(g, x, ridge, w, top - ridge, wall === 'brick' ? 3.4 : 7, wall === 'brick' ? 1.5 : 3.6, rnd);
    g.restore();
    const slope = (a: number): [number, number][] => [
      [mid, ridge - 2.4],
      [mid + a * (w / 2 + 3), top + 0.6],
      [mid + a * (w / 2 + 0.5), top + 1.6],
      [mid, ridge + 0.6],
    ];
    for (const side of [-1, 1]) poly(g, d.tiles[0], ...slope(side));
    rect(g, mid - 3, ridge + 6, 6, 6, '#22181e');
    rect(g, mid - 2.2, ridge + 6.8, 4.4, 4.4, '#ffcf80');
    rect(g, mid - 0.25, ridge + 6.8, 0.5, 4.4, '#22181e');
  }
  rect(g, x, top + 1, w, 1.4, 'rgba(10,4,16,0.5)');
  rect(g, x + w - 0.8, top, 0.8, h, 'rgba(10,4,16,0.55)');

  const bay = w / d.doors;
  for (let i = 0; i < d.doors; i++) {
    const cx = x + bay * (i + 0.5);
    // 足元からの照明
    g.save();
    g.beginPath();
    g.rect(x, top + 1, w, h - 1);
    g.clip();
    glow(g, cx - bay * 0.3, QUAY, 24, '#ff9a3c', 0.36);
    glow(g, cx + bay * 0.3, QUAY, 24, '#ffb050', 0.36);
    g.restore();
    warehouseDoor(g, cx, wall === 'plaster');
    for (const wx of [cx - bay * 0.33, cx + bay * 0.33]) {
      rect(g, wx - 2.6, top + 6, 5.2, 7, '#1d161c');
      const on = rnd() < 0.6;
      rect(g, wx - 1.9, top + 6.7, 3.8, 5.6, on ? '#ffc766' : '#26344a');
      if (on) glow(g, wx, top + 9.5, 8, '#ff9a3c', 0.3);
      rect(g, wx - 0.2, top + 6.7, 0.4, 5.6, '#1d161c');
      rect(g, wx - 1.9, top + 9.2, 3.8, 0.4, '#1d161c');
    }
  }
  if (d.ivy) ivy(g, x + w - d.ivy, top - 1, d.ivy, rnd);
  if (d.sign) {
    // 壁に描かれた朱色の屋号（山形に「紅」）
    const sx = x + bay * 0.5 - bay * 0.18;
    g.fillStyle = g.strokeStyle = '#c8301e';
    g.lineWidth = 0.8;
    g.beginPath();
    g.moveTo(sx - 3.4, top + 6.4);
    g.lineTo(sx, top + 4.4);
    g.lineTo(sx + 3.4, top + 6.4);
    g.stroke();
    g.font = `900 6px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('紅', sx, top + 10);
  }
}

/** 庇のついた入口。漆喰の倉庫は、文字の入った青緑の鉄扉を左右に開いている */
function warehouseDoor(g: Ctx, cx: number, shutters: boolean): void {
  const y = QUAY - 17;
  rect(g, cx - 5, y, 10, 17, '#1a1218');
  rect(g, cx - 4, y + 1.2, 8, 15.8, vertical(g, y, QUAY, [[0, '#ffe2a0'], [1, '#c8702c']])); // prettier-ignore
  rect(g, cx - 0.3, y + 1.2, 0.6, 15.8, '#3a2018');
  rect(g, cx - 4, y + 8, 8, 0.5, '#3a2018');
  glow(g, cx, y + 9, 17, '#ff9a3c', 0.4);
  poly(g, '#1f3f3c', [cx - 10, y - 3.4], [cx + 10, y - 3.4], [cx + 12, y], [cx - 12, y]);
  rect(g, cx - 12, y, 24, 0.7, '#0d1c1e');
  if (!shutters) return;
  g.font = `900 5.4px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (const [side, text] of [
    [-1, '紅蓮'],
    [1, '倉庫'],
  ] as const) {
    const sx = cx + side * 9;
    rect(g, sx - 3.6, y + 1, 7.2, 16, '#17464e');
    rect(g, sx - 3.1, y + 1.5, 6.2, 15, vertical(g, y, QUAY, [[0, '#2b7f86'], [1, '#3fa3a0']])); // prettier-ignore
    g.fillStyle = '#f4ecd8';
    [...text].forEach((ch, i) => g.fillText(ch, sx, y + 5.6 + i * 6.6));
  }
}

/** 倉庫の切れ目から見える橋と、奥の街灯 */
function bridge(g: Ctx, x: number, w: number): void {
  const y = QUAY - 8;
  rect(g, x, y - 4, w, 0.8, '#b8b0a8');
  for (let i = 0; i < w; i += 2.6) rect(g, x + i, y - 4, 0.5, 4, '#8a847e');
  rect(g, x, y, w, 5, vertical(g, y, y + 5, [[0, '#a49a8c'], [1, '#4a4448']])); // prettier-ignore
  rect(g, x, y + 5, w, WATER - y - 5, '#0a1024');
  for (const px of [0.02, 0.48, 0.94]) rect(g, x + w * px, y + 5, 3, WATER - y - 5, '#4e4848');
  for (const [px, py, r] of [
    [0.12, 14, 15],
    [0.34, 17, 11],
    [0.52, 12, 17],
    [0.72, 18, 11],
    [0.9, 14, 14],
  ]) {
    rect(g, x + w * px - 0.3, y - py, 0.6, py, '#1a1620');
    starburst(g, x + w * px, y - py, r, '#ff9a30');
  }
}

/** 対岸をさかさに写し、さざ波で横に揺らした水面 */
function water(g: Ctx, w: number): void {
  const density = g.getTransform().a;
  const mirror = makeCanvas(w * 2, WATER);
  const m = mirror.getContext('2d')!;
  m.imageSmoothingQuality = 'high';
  m.translate(0, WATER);
  m.scale(1, -1);
  m.drawImage(g.canvas, 0, BLEED * density, g.canvas.width, WATER * density, 0, 0, w * 2, WATER);
  const bottom = HORIZON + BLEED;
  rect(g, 0, WATER, w, bottom - WATER, vertical(g, WATER, bottom, [[0, '#142850'], [1, '#07102a']])); // prettier-ignore
  // 見える水面の丈に倉庫の屋根まで収まるよう、縦に縮めて写す
  const squash = (PARAPET + 4 - WATER) / 56;
  const step = 0.5;
  g.save();
  g.globalAlpha = 0.72;
  for (let y = 0; y < bottom - WATER; y += step) {
    const sy = y / squash;
    if (sy + 1 > WATER) break;
    const shift = Math.sin(y * 2.7) * (0.25 + y * 0.05) + Math.sin(y * 1.1 + 2) * 0.3;
    // タイルの端で途切れないよう、隣の分も描く
    for (const tile of [-w, 0, w]) g.drawImage(mirror, 0, sy, w * 2, step / squash, tile + shift, WATER + y, w, step + 0.1);
  }
  g.restore();
  const rnd = seededRandom(63);
  for (let i = 0; i < 260; i++) {
    const depth = rnd();
    const len = 2 + depth * 9;
    rect(g, rnd() * (w - len), WATER + 1 + depth * (bottom - WATER - 1), len, 0.25, rnd() < 0.5 ? 'rgba(4,8,28,0.4)' : 'rgba(170,190,240,0.12)'); // prettier-ignore
  }
}

/** 対岸の低い石垣と草 */
function farQuay(g: Ctx, x: number, w: number, rnd: Rnd): void {
  rect(g, x, QUAY, w, WATER - QUAY, vertical(g, QUAY, WATER, [[0, '#8a6a48'], [1, '#30242a']])); // prettier-ignore
  masonry(g, x, QUAY, w, WATER - QUAY, 5, 2, rnd);
  for (let i = 0; i < w * 1.6; i++) {
    const h = 0.6 + rnd() * 1.8;
    rect(g, x + rnd() * (w - 0.5), QUAY + 0.6 - h, 0.45, h, pick(rnd, ['#33502a', '#4d6a30', '#6d6a34', '#24381f']));
  }
}

/** 二灯式のガス灯 */
function gasLamp(g: Ctx, x: number): void {
  const iron = '#17141c';
  const shine = 'rgba(255,200,130,0.5)';
  const top = 30;
  rect(g, x - 1.1, top + 8, 2.2, HORIZON - top - 8, iron);
  rect(g, x - 0.8, top + 8, 0.4, HORIZON - top - 8, shine);
  poly(g, iron, [x - 2, 78], [x + 2, 78], [x + 3.4, HORIZON + 3], [x - 3.4, HORIZON + 3]);
  rect(g, x - 2.8, 77, 5.6, 1.4, iron);
  rect(g, x - 4.4, HORIZON + 1.5, 8.8, 2.5, iron);
  poly(g, iron, [x, top - 5], [x + 1.4, top + 9], [x - 1.4, top + 9]);
  g.strokeStyle = iron;
  g.lineWidth = 1.1;
  for (const side of [-1, 1]) {
    const lx = x + side * 11;
    g.beginPath();
    g.moveTo(x, top + 18);
    g.quadraticCurveTo(lx, top + 17, lx, top + 10);
    g.stroke();
    rect(g, lx - 2, top + 9, 4, 1.2, iron);
    const lamp = vertical(g, top - 1, top + 9, [[0, '#fff8dc'], [0.6, '#ffe49a'], [1, '#ffb850']]); // prettier-ignore
    poly(g, lamp, [lx - 4, top - 1], [lx + 4, top - 1], [lx + 2.2, top + 9], [lx - 2.2, top + 9]);
    poly(g, iron, [lx - 5, top - 1], [lx - 1.6, top - 4.6], [lx + 1.6, top - 4.6], [lx + 5, top - 1]);
    rect(g, lx - 0.4, top - 6.4, 0.8, 2, iron);
    for (const e of [-1, 0, 1]) poly(g, iron, [lx + e * 4 - 0.2, top - 1], [lx + e * 4 + 0.2, top - 1], [lx + e * 2.2 + 0.2, top + 9], [lx + e * 2.2 - 0.2, top + 9]); // prettier-ignore
    starburst(g, lx, top + 3.5, 25, '#ffb24a');
  }
}

/** 護岸の前に置かれた花の鉢 */
function planter(g: Ctx, x: number, rnd: Rnd): void {
  const y = HORIZON + 4;
  poly(g, vertical(g, y - 7, y, [[0, '#80624a'], [1, '#33242a']]), [x - 9, y - 7], [x + 9, y - 7], [x + 7, y], [x - 7, y]); // prettier-ignore
  rect(g, x - 9.6, y - 7.6, 19.2, 1.4, '#94745a');
  for (let i = 0; i < 90; i++) {
    const a = rnd() * Math.PI;
    const r = rnd();
    g.fillStyle = i < 58 ? pick(rnd, ['#1f3d24', '#2f5a2c', '#47702f']) : pick(rnd, ['#d8344a', '#ff6a7a', '#f4e8e0']);
    g.beginPath();
    g.arc(x + Math.cos(a) * r * 9, y - 8 - Math.sin(a) * r * 4.4, 0.5 + rnd() * 0.6, 0, Math.PI * 2);
    g.fill();
  }
}

/** 角の取れた自然石を積んだ、手前の護岸 */
function parapet(g: Ctx, w: number, rnd: Rnd): void {
  rect(g, 0, PARAPET + 2, w, HORIZON - PARAPET, '#1c1620');
  const stones = (y: number, h: number, avg: number, light: number) => {
    const count = Math.round(w / avg);
    const cuts = Array.from({ length: count }, (_, i) => ((i + 0.5 * (rnd() - 0.5)) * w) / count);
    cuts.forEach((x, i) => {
      const sw = (i + 1 < count ? cuts[i + 1] : cuts[0] + w) - x;
      const lift = rnd() * 0.8;
      const tone = light + rnd() * 9;
      // タイルの端をまたぐ石は両側に描く
      for (const sx of [x, x - w, x + w]) {
        if (sx > w || sx + sw < 0) continue;
        g.fillStyle = vertical(g, y, y + h, [[0, `hsl(30,24%,${tone + 13}%)`], [1, `hsl(${350 + rnd() * 20},16%,${tone * 0.55}%)`]]); // prettier-ignore
        g.beginPath();
        g.ellipse(sx + sw / 2, y + h / 2 - lift / 2, sw / 2 - 0.2, h / 2 + 0.3, 0, 0, Math.PI * 2);
        g.rect(sx + 0.9, y + 0.7 - lift, sw - 1.8, h - 0.9 + lift);
        g.fill();
        rect(g, sx + 1.6, y + 0.7 - lift, sw - 3.2, 0.35, 'rgba(255,220,170,0.35)');
      }
    });
  };
  stones(PARAPET + 6.4, 4, 9, 20);
  stones(PARAPET + 3.2, 3.6, 8, 22);
  stones(PARAPET - 0.6, 4.4, 13, 31);
}

/** 石畳。手前ほど石を大きくする */
function cobbles(g: Ctx, w: number, rnd: Rnd): void {
  const bottom = VIEW_H + BLEED;
  rect(g, 0, HORIZON, w, bottom - HORIZON, '#17121c');
  let y = HORIZON;
  for (let row = 0; y < bottom; row++) {
    const depth = (y - HORIZON) / (bottom - HORIZON);
    const h = 1.7 + depth * 3.6;
    const count = Math.round(w / (4.6 + depth * 6));
    const sw = w / count;
    for (let i = 0; i < count; i++) {
      const x = (i + (row % 2) / 2) * sw;
      const tone = 24 - depth * 6 + rnd() * 8;
      const fill = `hsl(${18 + rnd() * 16},${15 + rnd() * 9}%,${tone}%)`;
      for (const sx of x + sw > w ? [x, x - w] : [x]) {
        rect(g, sx + 0.3, y + 0.25, sw - 0.6, h - 0.5, fill);
        rect(g, sx + 0.6, y + 0.25, sw - 1.2, 0.3, 'rgba(255,215,160,0.16)');
        rect(g, sx + 0.3, y + h - 0.7, sw - 0.6, 0.45, 'rgba(8,2,14,0.28)');
      }
    }
    y += h;
  }
  rect(g, 0, HORIZON, w, 5, vertical(g, HORIZON, HORIZON + 5, [[0, 'rgba(8,2,14,0.6)'], [1, 'rgba(8,2,14,0)']])); // prettier-ignore
  rect(g, 0, 138, w, bottom - 138, vertical(g, 138, bottom, [[0, 'rgba(8,4,26,0)'], [1, 'rgba(8,4,26,0.5)']])); // prettier-ignore
}

/** ガス灯が石畳に落とす光だまり */
function lampPool(g: Ctx, x: number): void {
  g.save();
  g.beginPath();
  g.rect(0, HORIZON, GROUND_W, VIEW_H);
  g.clip();
  g.translate(x, HORIZON + 22);
  g.scale(1, 0.32);
  glow(g, 0, 0, 118, '#ff9a3c', 0.34);
  glow(g, 0, -20, 58, '#ffc070', 0.26);
  g.restore();
}

export const CANAL: Theme = {
  rim: ['#ffc46a', '#6f9cff'],
  rain: 0,
  rainColor: '',
  embers: false,
  // 運河から上がる夜霧
  steamEvery: 190,
  wet: 0.26,
  tileW: { far: 480, mid: MID_W, ground: GROUND_W },

  far(g, w) {
    rect(g, 0, -BLEED, w, HORIZON + BLEED, vertical(g, -BLEED, 74, [[0, '#050b33'], [0.5, '#0f2468'], [1, '#3a4a92']])); // prettier-ignore
    const rnd = seededRandom(12);
    for (let i = 0; i < 70; i++) rect(g, rnd() * w, rnd() * 34, 0.5, 0.5, `rgba(255,255,255,${0.15 + rnd() * 0.5})`);
    for (let i = 0; i < 9; i++) {
      const rx = 34 + rnd() * 34;
      const cx = rx + rnd() * (w - rx * 2);
      g.save();
      g.translate(cx, 8 + rnd() * 30);
      g.scale(1, 0.13);
      const cloud = g.createRadialGradient(0, 0, 0, 0, 0, rx);
      cloud.addColorStop(0, 'rgba(8,8,36,0.75)');
      cloud.addColorStop(1, 'rgba(8,8,36,0)');
      rect(g, -rx, -rx, rx * 2, rx * 2, cloud);
      g.restore();
    }
    // 天狗山の稜線と、斜面の街明かり。周期をタイル幅に合わせて継ぎ目を消す
    const ridge = (x: number, seed: number) => {
      const a = (x / w) * Math.PI * 2;
      return Math.sin(a + seed) * 7 + Math.sin(a * 2 + seed * 3) * 4 + Math.sin(a * 5 + seed) * 1.4;
    };
    for (const [base, seed, color] of [
      [30, 1, '#22327a'],
      [42, 4, '#0b1030'],
    ] as const) {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(0, HORIZON);
      for (let x = 0; x <= w; x += 2) g.lineTo(x, base + ridge(x, seed));
      g.lineTo(w, HORIZON);
      g.fill();
    }
    for (let i = 0; i < 700; i++) {
      const x = rnd() * w;
      const y = 42 + ridge(x, 4) + 3 + Math.sqrt(rnd()) * 24;
      rect(g, x, y, 0.7, 0.6, pick(rnd, ['#ffd98a', '#ffb050', '#ffe9c0', '#9fc8ff']) + pick(rnd, ['66', 'aa', 'ee']));
    }
  },

  mid(g, w) {
    const rnd = seededRandom(41);
    bridge(g, GAP_X, GAP_W);
    let x = 0;
    WAREHOUSES.forEach((d, i) => {
      warehouse(g, x, d, rnd);
      farQuay(g, x, d.w, rnd);
      x += d.w + (i === GAP_AFTER ? GAP_W : 0);
    });
    water(g, w);
  },

  ground(g, w) {
    const rnd = seededRandom(27);
    cobbles(g, w, rnd);
    parapet(g, w, rnd);
    for (let x = LAMP_X; x < w; x += LAMP_EVERY) {
      lampPool(g, x);
      gasLamp(g, x);
      planter(g, x + 118, rnd);
    }
  },

  live(g, camX, time) {
    // 水面に伸びた灯りのきらめき。位置は決め打ちで、明るさだけを揺らす
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = '#ffc878';
    for (let i = 0; i < 64; i++) {
      const wx = (i * 137.5) % MID_W;
      const x = (((wx - camX) % MID_W) + MID_W) % MID_W;
      if (x > VIEW_W) continue;
      const light = Math.sin(time * (0.03 + (i % 5) * 0.008) + i * 2.4);
      if (light <= 0) continue;
      const depth = ((i * 0.618) % 1) * (PARAPET - WATER - 1);
      g.globalAlpha = light * 0.42;
      g.fillRect(x + Math.sin(time * 0.02 + i) * 1.5, WATER + 1 + depth, 2.5 + depth * 0.22, 0.4);
    }
    g.restore();
  },
};
