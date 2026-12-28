// STAGE 3 の背景：夜明け前の札幌 大通公園。ライトアップされたテレビ塔、噴水、秋の木立、花壇。
import { VIEW_H, VIEW_W } from '../config';
import { BLEED, glow, HORIZON, pick, poly, rect, skyline, starburst, vertical, type Rnd } from './paint';
import { seededRandom } from './random';
import type { Theme } from './themes';

type Ctx = CanvasRenderingContext2D;

const MID_W = 1000;
const GROUND_W = 512;
const TOWER_X = 288;
/** 噴水の中心。2 つめはボス戦の画面で、奥のテレビ塔と並ぶ */
const FOUNTAINS = [404, 872];
/** 噴水の縁と水面の高さ */
const BASIN = 98;
const GREENS = ['#1c3a2c', '#28502f', '#3a6a34', '#5a8438'];
const GOLDS = ['#6a5a24', '#a8842a', '#d8ac38', '#f0cc58'];
const REDS = ['#5a2a24', '#9a4428', '#c8622e', '#e88a40'];

function disc(g: Ctx, x: number, y: number, r: number, fill: string): void {
  g.fillStyle = fill;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

function line(g: Ctx, color: string, width: number, ...points: [number, number][]): void {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  for (const [x, y] of points) g.lineTo(x, y);
  g.stroke();
}

/** 赤い鉄骨と白い芯、緑の展望台、電光時計のテレビ塔 */
function tvTower(g: Ctx, x: number): void {
  const base = 88;
  const top = 21;
  glow(g, x, 54, 62, '#ff5a34', 0.4);
  /** 高さ y での脚の開き。裾へ向かって広がる */
  const half = (y: number) => 1.7 + ((y - top) / (base - top)) ** 1.8 * 13;
  rect(g, x - 0.35, 1, 0.7, 22, '#e8dce0');
  rect(g, x - 0.8, 10, 1.6, 12, '#f07a5a');
  for (let y = top; y < base; ) {
    const next = Math.min(base, y + 2.4 + (y - top) * 0.07);
    const a = half(y);
    const b = half(next);
    // 白い芯の骨組み
    line(g, 'rgba(255,238,220,0.75)', 0.4, [x - 1.6, y], [x + 1.6, next]);
    line(g, 'rgba(255,238,220,0.75)', 0.4, [x + 1.6, y], [x - 1.6, next]);
    line(g, '#c8402c', 0.45, [x - a, y], [x + b, next]);
    line(g, '#c8402c', 0.45, [x + a, y], [x - b, next]);
    line(g, '#ff7a50', 0.5, [x - b, next], [x + b, next]);
    for (const side of [-1, 1]) line(g, '#ff6a44', 1.1, [x + side * a, y], [x + side * b, next]);
    y = next;
  }
  // 展望台
  poly(g, '#1f5560', [x - 6.4, 35], [x + 6.4, 35], [x + 4.6, 40], [x - 4.6, 40]);
  rect(g, x - 6.6, 31.4, 13.2, 3.8, '#2f7a84');
  rect(g, x - 6, 32.4, 12, 1.6, '#fff0b8');
  rect(g, x - 4.4, 29.8, 8.8, 1.6, '#1f5560');
  glow(g, x, 33, 14, '#ffd890', 0.5);
  // 電光時計
  rect(g, x - 6, 52, 12, 7.4, '#140c10');
  g.font = '700 5.2px "Courier New", monospace';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#ffa030';
  g.fillText('4:52', x, 56);
  glow(g, x, 56, 15, '#ff8a20', 0.5);
  // 足元の建物
  rect(g, x - 15, 82, 30, 7, '#28707c');
  for (let i = 0; i < 9; i++) rect(g, x - 13.6 + i * 3.1, 83.4, 2.2, 2.4, '#ffe0a0');
  glow(g, x, 12, 6, '#ff3030', 0.9);
}

/** 葉の塊を下から上へ重ねる。街灯の側（下）ほど明るい */
function tree(g: Ctx, x: number, base: number, h: number, colors: string[], rnd: Rnd): void {
  const r = h * 0.34;
  const cy = base - h * 0.62;
  poly(g, '#2a1c1e', [x - 1.2, base], [x - 0.7, cy], [x + 0.7, cy], [x + 1.4, base]);
  for (const s of [-1, 1]) line(g, '#2a1c1e', 0.8, [x, base - h * 0.34], [x + s * r * 0.6, cy]);
  for (let i = 0; i < h * 9; i++) {
    const a = rnd() * Math.PI * 2;
    const d = Math.sqrt(rnd());
    const px = x + Math.cos(a) * d * r * (0.95 + 0.14 * Math.sin(a * 5 + x));
    const py = cy + Math.sin(a) * d * h * 0.38;
    // 上は空の暗さに沈み、下と外側に光が当たる
    const shade = (py - cy) / (h * 0.38) + rnd() * 1.3 - 0.5;
    const tone = shade < -0.5 ? 0 : shade < 0.1 ? 1 : shade < 0.75 ? 2 : 3;
    disc(g, px, py, 0.7 + rnd() * 1.4, i < h * 2.4 ? colors[0] : colors[tone]);
  }
}

/** 公園の両脇に建つオフィスビル */
function tower(g: Ctx, x: number, w: number, top: number, wall: [string, string], glass: boolean, rnd: Rnd): void {
  rect(g, x, top, w, HORIZON - top, vertical(g, top, HORIZON, [[0, wall[0]], [1, wall[1]]])); // prettier-ignore
  rect(g, x, top, w, 1, 'rgba(255,190,170,0.5)');
  rect(g, x + w - 1.4, top, 1.4, HORIZON - top, 'rgba(8,4,24,0.4)');
  for (let y = top + 4; y < HORIZON - 14; y += glass ? 5 : 6.4) {
    if (glass) rect(g, x, y + 3.6, w, 1.4, 'rgba(230,220,220,0.4)');
    for (let wx = x + 3; wx < x + w - 5; wx += glass ? 4.4 : 7) {
      const on = rnd() < 0.3;
      const ww = glass ? 3.8 : 4.4;
      rect(g, wx, y, ww, 3.4, on ? pick(rnd, ['#ffdc94', '#ffc468', '#d8ecff']) : 'rgba(26,28,62,0.75)');
      if (!on && rnd() < 0.5) rect(g, wx, y, ww, 1, 'rgba(255,150,150,0.25)');
    }
  }
}

/** 石の水盤を重ねた噴水。水は live で動かす */
function fountain(g: Ctx, x: number): void {
  glow(g, x, 78, 58, '#58c8ff', 0.36);
  const stone: [number, string][] = [
    [0, '#c8b8b0'],
    [1, '#54485c'],
  ];
  const bowl = (y: number, r: number, h: number) => {
    poly(g, vertical(g, y, y + h, stone), [x - r, y], [x + r, y], [x + r * 0.36, y + h], [x - r * 0.36, y + h]);
    rect(g, x - r, y - 0.8, r * 2, 1.2, '#a8e8ff');
  };
  // 風見のついた柱
  rect(g, x - 0.4, 40, 0.8, 24, '#3a2c34');
  rect(g, x - 7, 50, 14, 0.7, '#3a2c34');
  poly(g, '#3a2c34', [x - 9, 50.3], [x - 6, 48.8], [x - 6, 51.8]);
  rect(g, x - 3, 62, 6, BASIN - 62, vertical(g, 62, BASIN, stone));
  bowl(62, 6, 5);
  bowl(72, 12, 6);
  bowl(82, 19, 9);
  g.fillStyle = vertical(g, BASIN - 4, BASIN + 5, [[0, '#b0a4a8'], [1, '#4a4054']]); // prettier-ignore
  g.beginPath();
  g.ellipse(x, BASIN, 62, 6, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = vertical(g, BASIN - 5, BASIN + 3, [[0, '#2c6a9c'], [1, '#8adcff']]); // prettier-ignore
  g.beginPath();
  g.ellipse(x, BASIN - 1, 57, 4.2, 0, 0, Math.PI * 2);
  g.fill();
  rect(g, x - 3, 90, 6, 6, '#8a7c80');
}

const JETS = [-1, -0.8, -0.6, -0.4, 0.4, 0.6, 0.8, 1].map((k) => ({ reach: k * 48, rise: 34 + (1 - Math.abs(k)) * 12 }));

function drawJets(g: Ctx, x: number, time: number): void {
  g.lineCap = 'round';
  JETS.forEach(({ reach, rise }, i) => {
    const sway = Math.sin(time * 0.05 + i) * 1.2;
    const from = x + Math.sign(reach) * 5;
    const to = x + reach + sway;
    const cx = x + reach * 0.42;
    const cy = 70 - rise;
    g.strokeStyle = 'rgba(150,220,255,0.32)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(from, 74);
    g.quadraticCurveTo(cx, cy, to, BASIN - 1);
    g.stroke();
    // 弧に沿って流れる水のつぶ
    g.fillStyle = 'rgba(240,252,255,0.85)';
    for (let n = 0; n < 9; n++) {
      const t = (n / 9 + time * 0.011 + i * 0.37) % 1;
      const u = 1 - t;
      const px = u * u * from + 2 * u * t * cx + t * t * to;
      const py = u * u * 74 + 2 * u * t * cy + t * t * (BASIN - 1);
      const s = 0.6 + t * 0.6;
      g.fillRect(px - s / 2, py - s / 2, s, s * 1.5);
    }
    // 落ちた先のしぶき
    g.fillStyle = 'rgba(220,245,255,0.4)';
    const splash = (time * 0.05 + i * 0.3) % 1;
    g.fillRect(to - 3 * splash - 1, BASIN - 2 - splash * 2, 2 + splash * 6, 0.6);
  });
}

function parkLamp(g: Ctx, x: number, base: number): void {
  rect(g, x - 0.7, 48, 1.4, base - 48, '#1c1a26');
  rect(g, x - 1.8, base - 4, 3.6, 4, '#1c1a26');
  poly(g, '#fff4d0', [x - 2.8, 41], [x + 2.8, 41], [x + 1.6, 48], [x - 1.6, 48]);
  poly(g, '#1c1a26', [x - 3.6, 41], [x, 38], [x + 3.6, 41]);
  starburst(g, x, 44.5, 20, '#ffc878');
}

function bench(g: Ctx, x: number): void {
  for (const y of [90, 92.4]) rect(g, x, y, 22, 1.5, '#9a6238');
  rect(g, x - 1, 95.4, 24, 1.6, '#b87844');
  for (const lx of [x + 1, x + 19.6]) rect(g, lx, 90, 1.2, 11, '#241c24');
}

function shrub(g: Ctx, x: number, y: number, r: number, rnd: Rnd): void {
  for (let i = 0; i < r * r * 3.2; i++) {
    const a = -rnd() * Math.PI;
    const d = Math.sqrt(rnd());
    const py = Math.sin(a) * d;
    const color = pick(rnd, py < -0.6 ? ['#7a9a3c', '#9ab84a', '#5a8438'] : ['#1c3a2c', '#28502f', '#3a6a34']);
    disc(g, x + Math.cos(a) * d * r, y + py * r * 1.1, 0.5 + rnd() * 0.7, color);
  }
}

/** 植え込みの中に立つ「大通公園」の白い文字 */
function parkSign(g: Ctx, x: number, rnd: Rnd): void {
  for (const [dx, r] of [[-46, 11], [-30, 8], [32, 9], [48, 12]]) shrub(g, x + dx, 101, r, rnd); // prettier-ignore
  poly(g, vertical(g, 90, 102, [[0, '#8a7c80'], [1, '#3c3444']]), [x - 36, 92], [x + 36, 92], [x + 40, 102], [x - 40, 102]); // prettier-ignore
  g.font = '900 13px "Hiragino Kaku Gothic ProN", "Hiragino Sans", "Noto Sans JP", "Yu Gothic", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  [...'大通公園'].forEach((ch, i) => {
    const k = i - 1.5;
    g.save();
    g.translate(x + k * 17, 87 + k * k * 0.9);
    g.rotate(k * 0.07);
    g.fillStyle = '#2a2438';
    g.fillText(ch, 0.8, 0.8);
    g.fillStyle = '#fffaf0';
    g.fillText(ch, 0, 0);
    g.restore();
  });
  glow(g, x, 88, 44, '#ffe8c0', 0.32);
}

/** 色とりどりのパンジーが並ぶ、手前の花壇 */
function flowerBed(g: Ctx, x: number, w: number, rnd: Rnd): void {
  const y = HORIZON + 4;
  rect(g, x, y - 7, w, 7, '#1c2a20');
  const palettes = [
    ['#ffcf2a', '#ffb01a', '#ffe470'],
    ['#8a90ff', '#6a70e8', '#b4b8ff'],
    ['#c02468', '#8a1850', '#e84a8a'],
    ['#ff7a2a', '#e85a1a', '#ffa050'],
    ['#a01c30', '#d0304a', '#701428'],
  ];
  for (let i = 0; i < w * 6; i++) {
    const u = rnd();
    const depth = Math.sqrt(rnd());
    const fx = x + 1.4 + u * (w - 2.8);
    const fy = y - 10 + depth * 8.6 + Math.sin(u * 23) * 0.8;
    if (rnd() < 0.2) disc(g, fx, fy, 0.9, pick(rnd, GREENS));
    else {
      // 色ごとに帯をなして咲く
      const band = Math.floor(u * 9 + depth * 1.6 + rnd() * 1.1) % palettes.length;
      disc(g, fx, fy, 0.7 + depth * 0.7, pick(rnd, palettes[band]));
      if (depth > 0.6) disc(g, fx, fy, 0.3, '#2a1020');
    }
  }
  rect(g, x - 1, y - 1.6, w + 2, 3, vertical(g, y - 2, y + 1.4, [[0, '#c87a5a'], [1, '#5a3034']])); // prettier-ignore
  for (let i = 0; i < w; i += 5) rect(g, x + i, y - 1.6, 0.4, 3, 'rgba(30,10,20,0.5)');
}

function paving(g: Ctx, w: number, rnd: Rnd): void {
  const bottom = VIEW_H + BLEED;
  rect(g, 0, HORIZON, w, bottom - HORIZON, '#2c2434');
  let y = HORIZON;
  for (let row = 0; y < bottom; row++) {
    const depth = (y - HORIZON) / (bottom - HORIZON);
    const h = 2.8 + depth * 7;
    const count = Math.round(w / (12 + depth * 14));
    const sw = w / count;
    for (let i = 0; i < count; i++) {
      const x = (i + (row % 2) / 2) * sw;
      // 5 列ごとに赤みのある石の帯を入れる
      const accent = row % 5 === 2;
      const tone = (accent ? 34 : 42) - depth * 15 + rnd() * 4;
      const fill = accent ? `hsl(350,24%,${tone}%)` : `hsl(${325 + rnd() * 30},${8 + rnd() * 5}%,${tone}%)`;
      for (const sx of x + sw > w ? [x, x - w] : [x]) {
        rect(g, sx + 0.25, y + 0.2, sw - 0.5, h - 0.4, fill);
        rect(g, sx + 0.25, y + 0.2, sw - 0.5, 0.35, 'rgba(255,215,195,0.2)');
      }
    }
    y += h;
  }
  rect(g, 0, HORIZON, w, 7, vertical(g, HORIZON, HORIZON + 7, [[0, 'rgba(12,4,24,0.5)'], [1, 'rgba(12,4,24,0)']])); // prettier-ignore
  rect(g, 0, 136, w, bottom - 136, vertical(g, 136, bottom, [[0, 'rgba(18,8,40,0)'], [1, 'rgba(18,8,40,0.5)']])); // prettier-ignore
  // 散り敷いた落ち葉
  for (let i = 0; i < w * 0.55; i++) {
    const depth = rnd();
    const s = 0.7 + depth * 1.3;
    g.save();
    g.translate(2 + rnd() * (w - 4), HORIZON + 6 + depth * 70);
    g.rotate(rnd() * 3);
    g.globalAlpha = 0.75;
    g.fillStyle = pick(rnd, ['#d8a030', '#b8582a', '#e8c050', '#8a3c28']);
    g.beginPath();
    g.ellipse(0, 0, s, s * 0.42, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
}

export const PARK: Theme = {
  rim: ['#ffa066', '#8f8aff'],
  rain: 0,
  rainColor: '',
  embers: false,
  steamEvery: 260,
  wet: 0.2,
  // テレビ塔が最後まで画面に残るよう、遠景はゆっくり動かす
  farSpeed: 0.1,
  tileW: { far: 480, mid: MID_W, ground: GROUND_W },

  far(g, w) {
    rect(g, 0, -BLEED, w, HORIZON + BLEED, vertical(g, -BLEED, 92, [[0, '#131442'], [0.4, '#3a2868'], [0.72, '#a04878'], [1, '#ff9a5c']])); // prettier-ignore
    const rnd = seededRandom(8);
    for (let i = 0; i < 50; i++) rect(g, rnd() * w, rnd() * 28, 0.5, 0.5, `rgba(255,255,255,${0.15 + rnd() * 0.5})`);
    // 下から朝焼けに染まる雲
    for (let i = 0; i < 16; i++) {
      const rx = 26 + rnd() * 40;
      const y = 14 + rnd() * 46;
      g.save();
      g.translate(rx + rnd() * (w - rx * 2), y);
      g.scale(1, 0.1);
      const cloud = g.createRadialGradient(0, 0, 0, 0, 0, rx);
      cloud.addColorStop(0, y > 34 ? 'rgba(255,150,120,0.5)' : 'rgba(130,80,150,0.5)');
      cloud.addColorStop(1, 'rgba(180,90,130,0)');
      rect(g, -rx, -rx, rx * 2, rx * 2, cloud);
      g.restore();
    }
    const lights = ['#ffe0a0', '#ffc070', '#cfe4ff'];
    skyline(g, w, 61, { base: HORIZON, min: 26, max: 52, body: '#6a3a68', edge: '#a85a6a', lights, density: 0.16 });
    skyline(g, w, 90, { base: HORIZON, min: 16, max: 34, body: '#3a2450', edge: '#6a3a58', lights, density: 0.28 });
    tvTower(g, TOWER_X);
  },

  mid(g, w) {
    const rnd = seededRandom(74);
    tower(g, 0, 46, 14, ['#3c5a78', '#2a3454'], true, rnd);
    tower(g, 48, 58, 36, ['#8a7884', '#4a3c54'], false, rnd);
    tower(g, 108, 34, 28, ['#6a4048', '#38243c'], false, rnd);
    tower(g, 962, 38, 24, ['#74809c', '#38385a'], true, rnd);
    // 奥の木立は塔を隠さない高さに抑える
    for (let x = 8; x < w - 8; x += 15) tree(g, x + rnd() * 6, 97, 24 + rnd() * 8, pick(rnd, [GREENS, GREENS, GOLDS, REDS]), rnd); // prettier-ignore
    // 芝生
    rect(g, 0, 94, w, HORIZON + BLEED - 94, vertical(g, 94, HORIZON, [[0, '#28502f'], [1, '#4a7a38']])); // prettier-ignore
    for (let i = 0; i < w * 3; i++) rect(g, rnd() * w, 94 + rnd() * 14, 0.4, 0.9, pick(rnd, ['#6a9a44', '#2c5a30', '#86b050']));
    for (const [x, h, colors] of [
      [18, 58, GOLDS], [92, 52, GREENS], [262, 50, REDS], [326, 46, GREENS], [502, 56, GOLDS], [548, 48, GREENS],
      [604, 60, REDS], [668, 54, GREENS], [722, 60, GOLDS], [772, 46, GREENS], [972, 54, REDS],
    ] as [number, number, string[]][]) tree(g, x, 100, h, colors, rnd); // prettier-ignore
    for (const x of FOUNTAINS) fountain(g, x);
    parkSign(g, 178, rnd);
    for (const x of [58, 234, 330, 478, 636, 796, 946]) parkLamp(g, x, 101);
    for (const x of [30, 520, 574, 690, 742]) bench(g, x);
  },

  ground(g, w) {
    const rnd = seededRandom(47);
    paving(g, w, rnd);
    flowerBed(g, 16, 150, rnd);
    flowerBed(g, 272, 150, rnd);
    g.save();
    g.beginPath();
    g.rect(0, HORIZON, w, VIEW_H);
    g.clip();
    for (const x of [218, 470]) {
      g.save();
      g.translate(x, HORIZON + 18);
      g.scale(1, 0.32);
      glow(g, 0, 0, 104, '#ffa860', 0.26);
      g.restore();
    }
    g.restore();
  },

  live(g, camX, time) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (const x of FOUNTAINS) {
      const sx = (((x - camX) % MID_W) + MID_W) % MID_W;
      for (const at of [sx, sx - MID_W]) if (at > -60 && at < VIEW_W + 60) drawJets(g, at, time);
    }
    g.restore();
  },
};
