// ステージごとの背景をコードで描く。層ごとに 1 枚の横長タイルへ焼き込み、実行中は貼るだけにする。
import type { LayerId, ThemeId } from '../../assets/manifest';
import { makeCanvas } from '../../engine/canvas';
import { VIEW_H, VIEW_W } from '../config';
import { CANAL } from './canal';
import { asphalt, BLEED, glow, HORIZON, rect, skyline, vertical } from './paint';
import { PARK } from './park';
import { seededRandom } from './random';
import { STATION } from './station';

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
  /** 遠景の動く速さ。省くと標準の 0.2 */
  farSpeed?: number;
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

export const THEMES: Record<ThemeId, Theme> = {
  canal: CANAL,
  station: STATION,
  park: PARK,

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
