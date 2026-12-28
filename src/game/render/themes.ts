// ステージごとの背景をコードで描く。層ごとに 1 枚の横長タイルへ焼き込み、実行中は貼るだけにする。
import type { LayerId, ThemeId } from '../../assets/manifest';
import { makeCanvas } from '../../engine/canvas';
import { VIEW_H, VIEW_W } from '../config';
import { CANAL } from './canal';
import { BLEED, glow, HORIZON, rect, vertical } from './paint';
import { seededRandom } from './random';

type Ctx = CanvasRenderingContext2D;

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
  /** 中景の上で毎フレーム動かすもの。camX は中景の座標 */
  live?(g: Ctx, camX: number, time: number): void;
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
  canal: CANAL,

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
