// ステージごとの背景をコードで描く。層ごとに 1 枚の横長タイルへ焼き込み、実行中は貼るだけにする。
import type { LayerId, ThemeId } from '../../assets/manifest';
import { makeCanvas } from '../../engine/canvas';
import { VIEW_H, VIEW_W } from '../config';
import { seededRandom } from './random';

type Ctx = CanvasRenderingContext2D;

/** 壁と地面の境目の高さ */
export const HORIZON = 103;
/** 揺れで端が見えないよう、上下に余分に描く幅 */
export const BLEED = 6;

export interface Theme {
  /** キャラクターの縁に乗せる光 [左, 右] */
  rim: [string, string];
  /** 雨の量（0 でなし）と色 */
  rain: number;
  rainColor: string;
  /** 舞い上がる火の粉 */
  embers: boolean;
  /** 蒸気の出る位置（ステージ座標の間隔） */
  steamEvery: number;
  /** 路面への映り込みの強さ */
  wet: number;
  tileW: Record<LayerId, number>;
  far(g: Ctx, w: number): void;
  mid(g: Ctx, w: number): void;
  ground(g: Ctx, w: number): void;
}

function vertical(g: Ctx, y0: number, y1: number, stops: [number, string][]): CanvasGradient {
  const grad = g.createLinearGradient(0, y0, 0, y1);
  for (const [at, color] of stops) grad.addColorStop(at, color);
  return grad;
}

function rect(g: Ctx, x: number, y: number, w: number, h: number, fill: string | CanvasGradient): void {
  g.fillStyle = fill;
  g.fillRect(x, y, w, h);
}

function glow(g: Ctx, x: number, y: number, r: number, color: string, alpha = 1): void {
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, color);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = alpha;
  rect(g, x - r, y - r, r * 2, r * 2, grad);
  g.restore();
}

/** 光る枠と文字の看板。vertical が true なら縦書き */
function neonSign(g: Ctx, x: number, y: number, w: number, h: number, text: string, color: string, tall = false): void {
  glow(g, x + w / 2, y + h / 2, Math.max(w, h) * 0.95, color, 0.32);
  rect(g, x, y, w, h, 'rgba(10,4,24,0.94)');
  g.save();
  const density = g.getTransform().a;
  g.strokeStyle = color;
  g.lineWidth = 0.9;
  g.shadowColor = color;
  g.shadowBlur = 5 * density;
  g.strokeRect(x + 1, y + 1, w - 2, h - 2);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const chars = [...text];
  const size = tall ? Math.min(w - 3, (h - 4) / chars.length) : Math.min(h - 4, (w - 5) / chars.length);
  g.font = `900 ${size}px "Hiragino Kaku Gothic ProN", "Hiragino Sans", "Noto Sans JP", "Yu Gothic", sans-serif`;
  const put = (style: string) => {
    g.fillStyle = style;
    if (tall) chars.forEach((ch, i) => g.fillText(ch, x + w / 2, y + h / 2 + (i - (chars.length - 1) / 2) * size));
    else g.fillText(text, x + w / 2, y + h / 2 + 0.4);
  };
  put(color);
  g.shadowBlur = 0;
  g.globalAlpha = 0.55;
  put('#fff');
  g.restore();
}

/** 窓の明かりが灯るビルの列 */
function skyline(
  g: Ctx,
  w: number,
  seed: number,
  o: { base: number; min: number; max: number; body: string; edge: string; lights: string[]; density: number },
): void {
  const rnd = seededRandom(seed);
  let x = 0;
  while (x < w) {
    const bw = Math.min(w - x, 16 + rnd() * 26);
    const bh = o.min + rnd() * (o.max - o.min);
    const top = o.base - bh;
    rect(
      g,
      x,
      top,
      bw,
      bh,
      vertical(g, top, o.base, [
        [0, o.body],
        [1, o.edge],
      ]),
    );
    rect(g, x, top, bw, 0.5, 'rgba(255,255,255,0.1)');
    if (rnd() < 0.35) {
      const mast = x + bw / 2;
      rect(g, mast, top - 9, 0.5, 9, o.body);
      glow(g, mast, top - 9, 3, '#ff3040', 0.9);
    }
    for (let wy = top + 3; wy < o.base - 2; wy += 3.4) {
      for (let wx = x + 2; wx < x + bw - 2.4; wx += 2.9) {
        if (rnd() > o.density) continue;
        g.globalAlpha = 0.25 + rnd() * 0.6;
        rect(g, wx, wy, 1.5, 1.7, o.lights[Math.floor(rnd() * o.lights.length)]);
        g.globalAlpha = 1;
      }
    }
    x += bw + (rnd() < 0.3 ? 2 : 0);
  }
}

/** 遠近のついた路面の筋・ひび・水たまり */
function asphalt(g: Ctx, w: number, seed: number, stops: [number, string][], puddle: string): void {
  const rnd = seededRandom(seed);
  const bottom = VIEW_H + BLEED;
  rect(g, 0, HORIZON, w, bottom - HORIZON, vertical(g, HORIZON, bottom, stops));
  for (let i = 0; i < w * 3.2; i++) {
    const depth = rnd();
    const y = HORIZON + 2 + depth * depth * (bottom - HORIZON);
    g.globalAlpha = 0.03 + rnd() * 0.07;
    rect(g, rnd() * (w - 5), y, 0.6 + depth * 3.4, 0.3 + depth * 0.5, rnd() < 0.5 ? '#fff' : '#000');
  }
  g.globalAlpha = 1;
  for (let i = 0; i < w / 48; i++) {
    const rx = 13 + rnd() * 20;
    const x = rx + rnd() * (w - rx * 2);
    const y = HORIZON + 16 + rnd() * 52;
    const ry = rx * 0.17;
    g.save();
    g.translate(x, y);
    g.scale(1, ry / rx);
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, rx);
    grad.addColorStop(0, puddle);
    grad.addColorStop(0.75, puddle);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    rect(g, -rx, -rx, rx * 2, rx * 2, grad);
    g.restore();
    rect(g, x - rx * 0.5, y - ry * 0.5, rx * 0.8, 0.35, 'rgba(255,255,255,0.22)');
  }
}

const SHOPS: { name: string; sub: string; neon: string; wall: [string, string]; h: number }[] = [
  { name: '中華 紅蓮', sub: '餃子', neon: '#ff4a5a', wall: ['#4a2434', '#2a1526'], h: 78 },
  { name: 'ラーメン', sub: '深夜', neon: '#ffb43a', wall: ['#4a3830', '#291c22'], h: 66 },
  { name: 'カラオケ', sub: '歌', neon: '#2ff3ff', wall: ['#283a54', '#171d34'], h: 86 },
  { name: '酒場 龍', sub: '酒', neon: '#ff2fa8', wall: ['#402348', '#24142f'], h: 72 },
  { name: 'GAME', sub: '電遊', neon: '#a06bff', wall: ['#2c2858', '#181634'], h: 82 },
  { name: '質屋', sub: '買取', neon: '#7dff8a', wall: ['#28423c', '#152424'], h: 64 },
  { name: '麻雀 天', sub: '雀', neon: '#ff7a2f', wall: ['#4a2c28', '#28171c'], h: 80 },
  { name: 'ホテル', sub: '宿', neon: '#ff5fc8', wall: ['#38284c', '#1d1530'], h: 88 },
];

function shop(g: Ctx, x: number, w: number, def: (typeof SHOPS)[number], rnd: () => number): void {
  const top = HORIZON - def.h;
  rect(
    g,
    x,
    top,
    w,
    def.h,
    vertical(g, top, HORIZON, [
      [0, def.wall[0]],
      [1, def.wall[1]],
    ]),
  );
  rect(g, x, top, w, 1.4, 'rgba(255,255,255,0.14)');
  rect(g, x + w - 1.2, top, 1.2, def.h, 'rgba(0,0,0,0.4)');
  rect(g, x, top, 0.5, def.h, 'rgba(255,255,255,0.1)');
  // 屋上の給水タンクと室外機
  rect(g, x + w * 0.62, top - 7, 11, 7, '#1c1830');
  rect(g, x + w * 0.62, top - 7, 11, 0.6, '#4a4668');

  // 2 階の窓
  for (let wy = top + 7; wy < HORIZON - 49; wy += 15) {
    for (let i = 0; i < 3; i++) {
      const wx = x + 13 + i * ((w - 20) / 3);
      const lit = rnd() < 0.62;
      rect(g, wx - 0.8, wy - 0.8, 14.6, 11.6, '#120c1e');
      const pane: [number, string][] = lit
        ? [
            [0, '#ffe3a0'],
            [1, '#d9823c'],
          ]
        : [
            [0, '#25304c'],
            [1, '#141a2e'],
          ];
      rect(g, wx, wy, 13, 10, vertical(g, wy, wy + 10, pane));
      if (lit) glow(g, wx + 6.5, wy + 5, 13, '#ff9a3c', 0.2);
      if (lit && rnd() < 0.5) rect(g, wx + rnd() * 7, wy + 3.5, 3.4, 6.5, 'rgba(50,20,20,0.6)');
      rect(g, wx + 6.2, wy, 0.6, 10, '#120c1e');
      rect(g, wx - 1.5, wy + 10.6, 16, 0.9, 'rgba(255,255,255,0.13)');
    }
  }

  // 1 階の店先
  const front = HORIZON - 31;
  rect(g, x + 4, front, w - 8, 31, '#140d1c');
  const inside = vertical(g, front, HORIZON, [
    [0, '#fff0c4'],
    [0.5, '#f0a050'],
    [1, '#6a3020'],
  ]);
  rect(g, x + 6, front + 9, w * 0.5, 22, inside);
  glow(g, x + 6 + w * 0.25, HORIZON - 9, 30, '#ff9a4a', 0.38);
  for (let i = 0; i <= 4; i++) rect(g, x + 6 + (i * w * 0.5) / 4 - 0.4, front + 9, 0.8, 22, '#2a1418');
  // のれん
  for (let i = 0; i < 5; i++) {
    const nx = x + 6.5 + i * (w * 0.1);
    rect(
      g,
      nx,
      front + 9,
      w * 0.1 - 1,
      7,
      vertical(g, front + 9, front + 16, [
        [0, def.neon],
        [1, '#401020'],
      ]),
    );
  }
  // 自動販売機
  const vx = x + w * 0.5 + 12;
  rect(
    g,
    vx,
    HORIZON - 22,
    12,
    22,
    vertical(g, HORIZON - 22, HORIZON, [
      [0, '#e8f4ff'],
      [0.6, '#5fa8e0'],
      [1, '#244a80'],
    ]),
  );
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4; c++) {
      rect(
        g,
        vx + 1.3 + c * 2.5,
        HORIZON - 20 + r * 4.2,
        1.7,
        3,
        ['#ff4a5a', '#ffe23a', '#3ad080', '#f8f8ff'][(r + c) % 4],
      );
    }
  }
  rect(g, vx + 1.5, HORIZON - 6, 9, 3, '#0c1420');
  glow(g, vx + 6, HORIZON - 12, 20, '#6fc8ff', 0.42);
  // 庇
  g.fillStyle = vertical(g, front - 1, front + 7, [
    [0, '#5a2030'],
    [1, '#26101c'],
  ]);
  g.beginPath();
  g.moveTo(x + 3, front);
  g.lineTo(x + w - 3, front);
  g.lineTo(x + w, front + 6.5);
  g.lineTo(x, front + 6.5);
  g.fill();
  neonSign(g, x + 9, front - 14, w - 25, 14, def.name, def.neon);
  neonSign(g, x + w - 11, top + 9, 10, Math.min(34, def.h - 38), def.sub, def.neon, true);
}

function powerPole(g: Ctx, x: number, next: number): void {
  rect(
    g,
    x,
    14,
    2.4,
    HORIZON - 11,
    vertical(g, 14, HORIZON, [
      [0, '#2c2638'],
      [1, '#14101c'],
    ]),
  );
  rect(g, x + 0.3, 14, 0.5, HORIZON - 11, 'rgba(255,190,150,0.25)');
  rect(g, x - 7, 19, 16, 1.2, '#241f30');
  rect(g, x - 5, 27, 12, 1, '#241f30');
  g.strokeStyle = 'rgba(12,8,20,0.9)';
  g.lineWidth = 0.55;
  for (const [y, sag] of [
    [19, 13],
    [20.5, 17],
    [27, 12],
  ]) {
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo((x + next) / 2, y + sag, next, y);
    g.stroke();
  }
}

const CONTAINERS: [string, string][] = [
  ['#b8432f', '#5c1f1c'],
  ['#2f7d84', '#143c46'],
  ['#c98a2c', '#66401a'],
  ['#3d5fae', '#1c2c58'],
  ['#6b4a94', '#33224c'],
  ['#4a7d4c', '#213e2a'],
];

function container(
  g: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  [light, dark]: [string, string],
  label: string,
): void {
  rect(
    g,
    x,
    y,
    w,
    h,
    vertical(g, y, y + h, [
      [0, light],
      [0.35, light],
      [1, dark],
    ]),
  );
  for (let i = 3; i < w - 3; i += 3) {
    rect(g, x + i, y + 2, 1.1, h - 4, 'rgba(0,0,0,0.26)');
    rect(g, x + i + 1.1, y + 2, 0.5, h - 4, 'rgba(255,255,255,0.12)');
  }
  rect(g, x, y, w, 1.3, 'rgba(255,255,255,0.25)');
  rect(g, x, y + h - 1.6, w, 1.6, 'rgba(0,0,0,0.5)');
  for (const cx of [x, x + w - 1.8]) rect(g, cx, y, 1.8, h, dark);
  g.fillStyle = 'rgba(255,255,255,0.5)';
  g.font = '900 6.5px "Helvetica Neue", Arial, sans-serif';
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  g.fillText(label, x + 6, y + 10);
}

function crane(g: Ctx, x: number, s: number): void {
  g.save();
  g.translate(x, HORIZON);
  g.scale(s, s);
  g.strokeStyle = '#111c36';
  g.lineCap = 'square';
  const line = (width: number, ...p: [number, number][]) => {
    g.lineWidth = width;
    g.beginPath();
    p.forEach(([px, py], i) => g[i ? 'lineTo' : 'moveTo'](px, py));
    g.stroke();
  };
  line(3, [0, 0], [4, -68]);
  line(3, [34, 0], [30, -68]);
  line(2, [2, -28], [32, -28]);
  line(4, [-42, -68], [72, -68]);
  line(1.2, [17, -92], [-42, -68]);
  line(1.2, [17, -92], [72, -68]);
  line(2, [10, -68], [17, -92], [24, -68]);
  line(0.7, [-26, -68], [-26, -34]);
  g.fillStyle = '#111c36';
  g.fillRect(-31, -36, 10, 4);
  g.restore();
  glow(g, x + 17 * s, HORIZON - 92 * s, 6, '#ff3040');
}

export const THEMES: Record<ThemeId, Theme> = {
  arcade: {
    rim: ['#2ff3ff', '#ff2fa8'],
    rain: 1,
    rainColor: 'rgba(190,220,255,0.5)',
    embers: false,
    steamEvery: 210,
    wet: 0.62,
    tileW: { far: 480, mid: 640, ground: 512 },
    far(g, w) {
      rect(
        g,
        0,
        -BLEED,
        w,
        HORIZON + BLEED,
        vertical(g, -BLEED, HORIZON, [
          [0, '#0a0a2a'],
          [0.55, '#2a1450'],
          [1, '#7a2668'],
        ]),
      );
      glow(g, w * 0.3, HORIZON, 90, '#ff2fa8', 0.25);
      glow(g, w * 0.7, HORIZON, 90, '#3060ff', 0.25);
      skyline(g, w, 5, {
        base: HORIZON,
        min: 42,
        max: 90,
        body: '#1a1440',
        edge: '#36205c',
        lights: ['#ffd98a', '#7fd8ff', '#ff8ad0'],
        density: 0.26,
      });
    },
    mid(g, w) {
      const rnd = seededRandom(21);
      const sw = w / SHOPS.length;
      SHOPS.forEach((def, i) => shop(g, i * sw, sw, def, rnd));
      for (let x = 78; x < w; x += 160) {
        powerPole(g, x, x + 160);
        powerPole(g, x - w, x - w + 160);
      }
      rect(g, 0, HORIZON - 1.5, w, 1.5, '#0c0814');
    },
    ground(g, w) {
      asphalt(
        g,
        w,
        8,
        [
          [0, '#2c2740'],
          [0.12, '#211d33'],
          [1, '#121020'],
        ],
        'rgba(70,90,150,0.3)',
      );
      // 歩道と縁石
      rect(
        g,
        0,
        HORIZON,
        w,
        7,
        vertical(g, HORIZON, HORIZON + 7, [
          [0, '#4a4460'],
          [1, '#322d46'],
        ]),
      );
      for (let x = 0; x < w; x += 16) rect(g, x, HORIZON, 0.5, 7, 'rgba(0,0,0,0.35)');
      rect(g, 0, HORIZON + 7, w, 0.7, 'rgba(255,255,255,0.28)');
      rect(g, 0, HORIZON + 7.7, w, 2, '#15111f');
      for (let x = 0; x < w; x += 64) rect(g, x, 171, 36, 1.8, 'rgba(230,225,255,0.17)');
    },
  },

  harbor: {
    rim: ['#7fc8ff', '#ffb45a'],
    rain: 0.45,
    rainColor: 'rgba(170,205,255,0.42)',
    embers: false,
    steamEvery: 170,
    wet: 0.5,
    tileW: { far: 480, mid: 640, ground: 512 },
    far(g, w) {
      rect(
        g,
        0,
        -BLEED,
        w,
        HORIZON + BLEED,
        vertical(g, -BLEED, HORIZON, [
          [0, '#050b22'],
          [0.6, '#10284e'],
          [1, '#2f5f86'],
        ]),
      );
      const rnd = seededRandom(3);
      for (let i = 0; i < 90; i++) rect(g, rnd() * w, rnd() * 52, 0.6, 0.6, `rgba(255,255,255,${0.2 + rnd() * 0.6})`);
      skyline(g, w, 14, {
        base: HORIZON - 5,
        min: 7,
        max: 26,
        body: '#142a4a',
        edge: '#1c3a5e',
        lights: ['#ffd98a', '#9fe0ff'],
        density: 0.3,
      });
      // 海面
      rect(
        g,
        0,
        HORIZON - 6,
        w,
        6,
        vertical(g, HORIZON - 6, HORIZON, [
          [0, '#24507a'],
          [1, '#0c1c36'],
        ]),
      );
      for (let i = 0; i < 120; i++)
        rect(g, rnd() * (w - 6), HORIZON - 5.5 + rnd() * 5, 2 + rnd() * 4, 0.35, `rgba(255,220,160,${rnd() * 0.5})`);
      for (const [x, s] of [
        [70, 1],
        [225, 0.8],
        [370, 0.94],
      ])
        crane(g, x, s);
    },
    mid(g, w) {
      const rnd = seededRandom(17);
      const labels = ['GUREN', 'NF-88', 'KAIUN', 'TOKYO', 'SOSUI'];
      const h = 24;
      let x = 4;
      while (x < w - 50) {
        const cw = 58 + Math.floor(rnd() * 3) * 10;
        const stack = 1 + Math.floor(rnd() * 3);
        for (let i = 0; i < stack; i++) {
          const box = Math.min(cw, w - x - 2);
          container(
            g,
            x + (i ? rnd() * 5 - 2.5 : 0),
            HORIZON - h * (i + 1),
            box,
            h,
            CONTAINERS[Math.floor(rnd() * CONTAINERS.length)],
            labels[Math.floor(rnd() * labels.length)],
          );
        }
        x += cw + (rnd() < 0.35 ? 26 : 3);
      }
      // 投光器
      for (let lx = 54; lx < w; lx += 160) {
        rect(g, lx, 17, 1.8, HORIZON - 17, '#141a28');
        rect(g, lx - 6, 15, 14, 4, '#2a3448');
        rect(g, lx - 5, 18, 12, 1.4, '#fff6d8');
        glow(g, lx + 1, 19, 26, '#ffdfa0', 0.85);
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.fillStyle = vertical(g, 19, HORIZON, [
          [0, 'rgba(255,220,150,0.28)'],
          [1, 'rgba(255,200,120,0)'],
        ]);
        g.beginPath();
        g.moveTo(lx - 5, 19);
        g.lineTo(lx + 7, 19);
        g.lineTo(lx + 40, HORIZON);
        g.lineTo(lx - 38, HORIZON);
        g.fill();
        g.restore();
      }
    },
    ground(g, w) {
      asphalt(
        g,
        w,
        31,
        [
          [0, '#33425a'],
          [0.15, '#25303f'],
          [1, '#121824'],
        ],
        'rgba(90,150,200,0.28)',
      );
      rect(g, 0, HORIZON, w, 4, '#1a1612');
      g.fillStyle = '#d9a21e';
      for (let x = 0; x < w; x += 16) {
        g.beginPath();
        g.moveTo(x + 3, HORIZON);
        g.lineTo(x + 11, HORIZON);
        g.lineTo(x + 8, HORIZON + 4);
        g.lineTo(x, HORIZON + 4);
        g.fill();
      }
      rect(g, 0, HORIZON + 4, w, 0.6, 'rgba(255,255,255,0.2)');
      for (const y of [122, 124.5]) rect(g, 0, y, w, 0.9, 'rgba(160,190,220,0.2)');
      for (let x = 0; x < w; x += 128) rect(g, x, HORIZON + 4, 0.7, 80, 'rgba(0,0,0,0.3)');
    },
  },

  rooftop: {
    rim: ['#ff5a3c', '#ff2fa8'],
    rain: 0,
    rainColor: '',
    embers: true,
    steamEvery: 260,
    wet: 0.4,
    tileW: { far: 640, mid: 640, ground: 512 },
    far(g, w) {
      rect(
        g,
        0,
        -BLEED,
        w,
        HORIZON + BLEED,
        vertical(g, -BLEED, HORIZON, [
          [0, '#12031c'],
          [0.5, '#4a0a2c'],
          [1, '#c43a30'],
        ]),
      );
      const mx = 238;
      const my = 38;
      glow(g, mx, my, 92, '#ff4a2a', 0.65);
      const moon = g.createRadialGradient(mx - 8, my - 8, 3, mx, my, 25);
      moon.addColorStop(0, '#ffe6bc');
      moon.addColorStop(0.55, '#ff9a5a');
      moon.addColorStop(1, '#d8342c');
      g.fillStyle = moon;
      g.beginPath();
      g.arc(mx, my, 25, 0, Math.PI * 2);
      g.fill();
      for (const [cx, cy, r] of [
        [-7, 4, 5],
        [8, -7, 3.6],
        [5, 10, 4],
        [-2, -12, 2.4],
      ]) {
        g.fillStyle = 'rgba(150,30,30,0.22)';
        g.beginPath();
        g.arc(mx + cx, my + cy, r, 0, Math.PI * 2);
        g.fill();
      }
      const rnd = seededRandom(9);
      for (let i = 0; i < 10; i++) {
        const cx = 60 + rnd() * (w - 120);
        const cy = 12 + rnd() * 56;
        const rx = 34 + rnd() * 24;
        g.save();
        g.translate(cx, cy);
        g.scale(1, 0.09);
        const cloud = g.createRadialGradient(0, 0, 0, 0, 0, rx);
        cloud.addColorStop(0, 'rgba(30,4,24,0.6)');
        cloud.addColorStop(1, 'rgba(30,4,24,0)');
        rect(g, -rx, -rx, rx * 2, rx * 2, cloud);
        g.restore();
      }
      skyline(g, w, 40, {
        base: HORIZON,
        min: 24,
        max: 60,
        body: '#33102e',
        edge: '#6a1c34',
        lights: ['#ffcf8a', '#ff7a5a'],
        density: 0.24,
      });
      skyline(g, w, 77, {
        base: HORIZON,
        min: 10,
        max: 40,
        body: '#1a0820',
        edge: '#2e0c26',
        lights: ['#ffd98a', '#7fd8ff', '#ff5fa8'],
        density: 0.34,
      });
    },
    mid(g, w) {
      // 屋上の設備と大看板
      for (const x of [40, 356]) {
        rect(
          g,
          x,
          HORIZON - 26,
          30,
          26,
          vertical(g, HORIZON - 26, HORIZON, [
            [0, '#4c3448'],
            [1, '#20121f'],
          ]),
        );
        rect(g, x, HORIZON - 26, 30, 1, 'rgba(255,170,130,0.5)');
        for (let i = 0; i < 5; i++) rect(g, x + 3, HORIZON - 21 + i * 3.4, 24, 1.2, 'rgba(0,0,0,0.45)');
      }
      const tx = 536;
      for (const lx of [tx + 3, tx + 28]) rect(g, lx, HORIZON - 30, 2, 30, '#1c0f1e');
      rect(
        g,
        tx,
        HORIZON - 60,
        33,
        32,
        vertical(g, HORIZON - 60, HORIZON - 28, [
          [0, '#6a4458'],
          [1, '#2a1626'],
        ]),
      );
      for (let i = 0; i < 4; i++) rect(g, tx, HORIZON - 54 + i * 7, 33, 0.7, 'rgba(0,0,0,0.4)');
      rect(g, tx, HORIZON - 60, 1.2, 32, 'rgba(255,150,120,0.55)');
      for (const [x, text, color] of [
        [126, '紅蓮タワー', '#ff3a4a'],
        [430, '総帥', '#ffb43a'],
      ] as const) {
        const sw = text.length * 15 + 8;
        for (const lx of [x + 6, x + sw - 8]) rect(g, lx, HORIZON - 40, 2, 40, '#1c0f1e');
        neonSign(g, x, HORIZON - 62, sw, 24, text, color);
      }
      // フェンス
      g.save();
      g.beginPath();
      g.rect(0, HORIZON - 21, w, 21);
      g.clip();
      g.strokeStyle = 'rgba(214,170,190,0.24)';
      g.lineWidth = 0.35;
      for (let x = -24; x < w + 24; x += 4) {
        g.beginPath();
        g.moveTo(x, HORIZON);
        g.lineTo(x + 21, HORIZON - 21);
        g.moveTo(x, HORIZON - 21);
        g.lineTo(x + 21, HORIZON);
        g.stroke();
      }
      g.restore();
      for (let x = 0; x < w; x += 32) rect(g, x, HORIZON - 23, 1.4, 23, '#8a6a80');
      rect(g, 0, HORIZON - 23, w, 1.4, '#c89aa8');
      rect(g, 0, HORIZON - 2.5, w, 2.5, '#2a1424');
    },
    ground(g, w) {
      asphalt(
        g,
        w,
        52,
        [
          [0, '#5a2c3c'],
          [0.14, '#3c2032'],
          [1, '#1a0e1c'],
        ],
        'rgba(220,80,70,0.2)',
      );
      rect(g, 0, HORIZON, w, 0.8, 'rgba(255,110,90,0.7)');
      for (const y of [116, 134, 160]) rect(g, 0, y, w, 0.6, 'rgba(0,0,0,0.4)');
      // 奥の一点に向かう目地
      g.strokeStyle = 'rgba(0,0,0,0.3)';
      g.lineWidth = 0.6;
      for (let x = 0; x < w; x += 64) {
        g.beginPath();
        g.moveTo(x + 20, HORIZON);
        g.lineTo(x + 6, VIEW_H + BLEED);
        g.stroke();
      }
    },
  },
};

/** 中景を上下反転してぼかした、路面への映り込み */
export function bakeReflection(mid: CanvasImageSource, w: number, scale: number): HTMLCanvasElement {
  // Safari は canvas の filter に対応していないため、縮小と拡大でぼかす
  const small = makeCanvas(w / 2, 40);
  const s = small.getContext('2d')!;
  s.imageSmoothingQuality = 'high';
  s.translate(0, 40);
  s.scale(1, -1);
  s.drawImage(mid, 0, 0, w * scale, (HORIZON + BLEED) * scale, 0, 0, small.width, 40);
  const out = makeCanvas(w, VIEW_H + BLEED - HORIZON);
  const g = out.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(small, 0, 0, out.width, out.height);
  g.globalCompositeOperation = 'destination-in';
  g.fillStyle = vertical(g, 0, out.height, [
    [0, 'rgba(0,0,0,0.95)'],
    [1, 'rgba(0,0,0,0.12)'],
  ]);
  g.fillRect(0, 0, out.width, out.height);
  return out;
}

/** タイル幅が画面より狭いと継ぎ目の処理が破綻するため、開発時に気付けるようにする */
for (const [id, t] of Object.entries(THEMES)) {
  if (Object.values(t.tileW).some((w) => w < VIEW_W)) throw new Error(`背景タイルが狭すぎます: ${id}`);
}
