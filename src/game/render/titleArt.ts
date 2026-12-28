// タイトル画面の絵：散策路から奥へ伸びる夜の小樽運河と、構える主人公。1 枚に焼き込んで使い回す。
import { PORTRAIT_URL } from '../../assets/manifest';
import { makeCanvas, makeLayer, qualityScale } from '../../engine/canvas';
import { loadImage, pictures } from '../../engine/sprites';
import { VIEW_H, VIEW_W } from '../config';
import { FAR_BANK, farBank, gasLamp } from './canal';
import { glow, HORIZON, pick, poly, rect, starburst, vertical } from './paint';
import { seededRandom } from './random';

type Ctx = CanvasRenderingContext2D;

/** 消失点 */
const VX = 70;
const VY = 88;
/** 消失点から右へ 1 進むごとに下がる量。奥へ伸びる線はすべてこの傾きで決まる */
const WATER_EDGE = 0.096;
const WALL_TOP = 0.2;
const WALL_FOOT = 0.27;
/** 倉庫の壁のうち、目の高さにあたる行と、画面右端に来る列 */
const EYE_ROW = 59.7;
const NEAR_COLUMN = 165;
const HERO = { x: 232, foot: 174, h: 162 };

let portrait: HTMLImageElement | null = null;
let baked: { scale: number; img: HTMLCanvasElement } | null = null;

export async function loadTitleArt(): Promise<void> {
  if (!PORTRAIT_URL) return;
  try {
    portrait = await loadImage(PORTRAIT_URL);
  } catch {
    console.warn('立ち絵を読み込めないため、以前のタイトル絵を使います');
  }
}

export function drawTitleArt(g: Ctx): void {
  if (!portrait) {
    g.drawImage(pictures.bg_title, 0, 0, VIEW_W, VIEW_H);
    return;
  }
  const scale = qualityScale();
  if (baked?.scale !== scale) baked = { scale, img: bake(portrait, scale) };
  g.drawImage(baked.img, 0, 0, VIEW_W, VIEW_H);
}

function bake(hero: HTMLImageElement, scale: number): HTMLCanvasElement {
  const [img, g] = makeLayer(VIEW_W, VIEW_H, scale);
  sky(g);
  canal(g, scale);
  promenade(g);
  parapet(g);
  lamp(g, 122);
  lamp(g, 172);
  drawHero(g, hero, scale);
  return img;
}

function sky(g: Ctx): void {
  rect(g, 0, 0, VIEW_W, VIEW_H, vertical(g, 0, VY + 6, [[0, '#050b33'], [0.55, '#10266c'], [1, '#44529a']])); // prettier-ignore
  const rnd = seededRandom(5);
  for (let i = 0; i < 70; i++) rect(g, rnd() * VIEW_W, rnd() * 60, 0.5, 0.5, `rgba(255,255,255,${0.15 + rnd() * 0.6})`);
  for (let i = 0; i < 7; i++) {
    const rx = 40 + rnd() * 40;
    g.save();
    g.translate(rnd() * VIEW_W, 14 + rnd() * 44);
    g.scale(1, 0.14);
    const cloud = g.createRadialGradient(0, 0, 0, 0, 0, rx);
    cloud.addColorStop(0, 'rgba(8,8,40,0.7)');
    cloud.addColorStop(1, 'rgba(8,8,40,0)');
    rect(g, -rx, -rx, rx * 2, rx * 2, cloud);
    g.restore();
  }
  // 山と街明かり
  for (const [base, color] of [[66, '#1c2a68'], [75, '#0b1030']] as const) {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, VY + 8);
    for (let x = 0; x <= VIEW_W; x += 2) g.lineTo(x, base + Math.sin(x * 0.022 + base) * 5 + Math.sin(x * 0.06) * 1.6);
    g.lineTo(VIEW_W, VY + 8);
    g.fill();
  }
  for (let i = 0; i < 230; i++) rect(g, rnd() * 180, 78 + rnd() * 10, 0.7, 0.6, pick(rnd, ['#ffd98a', '#ffb050', '#ffe9c0', '#9fc8ff']) + pick(rnd, ['66', 'aa', 'ee'])); // prettier-ignore
}

/** 倉庫の並びを正面から描いた絵を、縦の帯に分けて遠近をつける。水面にはさかさに写す */
function canal(g: Ctx, scale: number): void {
  // 右端は 2 倍近くに引き伸ばすため、細かめに描いておく
  const density = 6;
  const [bank, b] = makeLayer(FAR_BANK.w, FAR_BANK.h, density);
  farBank(b);
  const [mirror, m] = makeLayer(VIEW_W, VIEW_H, scale);
  const step = 1 / scale;
  const depth = (x: number) => (200 * 128) / (x - VX);
  for (let x = VX + 10; x < VIEW_W; x += step) {
    const size = (x - VX) / 128;
    const column = NEAR_COLUMN - (depth(x) - depth(VIEW_W));
    const u = ((column % FAR_BANK.w) + FAR_BANK.w) % FAR_BANK.w;
    const width = Math.max(1 / density, Math.min(FAR_BANK.w - u, depth(x) - depth(x + step)));
    const top = VY - EYE_ROW * size;
    const h = FAR_BANK.h * size;
    g.drawImage(bank, u * density, 0, width * density, bank.height, x, top, step * 1.5, h);
    m.save();
    m.translate(0, (top + h) * 2);
    m.scale(1, -1);
    m.drawImage(bank, u * density, 0, width * density, bank.height, x, top, step * 1.5, h);
    m.restore();
  }

  g.save();
  g.beginPath();
  g.moveTo(VX, VY);
  g.lineTo(VIEW_W, VY + (VIEW_W - VX) * WATER_EDGE);
  g.lineTo(VIEW_W, VY + (VIEW_W - VX) * WALL_FOOT);
  g.clip();
  rect(g, 0, VY, VIEW_W, 70, vertical(g, VY, 145, [[0, '#24387c'], [1, '#07102c']])); // prettier-ignore
  g.globalAlpha = 0.74;
  for (let y = VY; y < 150; y += 0.5) {
    const near = (y - VY) / 60;
    const shift = (Math.sin(y * 2.3) + Math.sin(y * 0.9 + 1) * 0.7) * (0.15 + near * 1.1);
    g.drawImage(mirror, 0, y * scale, mirror.width, 0.5 * scale, shift, y, VIEW_W, 0.55);
  }
  g.globalAlpha = 1;
  const rnd = seededRandom(14);
  for (let i = 0; i < 240; i++) {
    const k = rnd() ** 1.6;
    rect(g, VX + rnd() * (VIEW_W - VX), VY + 2 + k * 52, 2 + k * 14, 0.3, rnd() < 0.45 ? 'rgba(255,205,130,0.3)' : 'rgba(6,10,34,0.4)'); // prettier-ignore
  }
  g.restore();
  // 運河の突き当たりの橋と街灯
  rect(g, VX - 14, VY - 2.6, 44, 2.2, '#a49a8c');
  rect(g, VX - 14, VY - 4.4, 44, 0.5, '#c8c0b4');
  for (const [x, y, r] of [[8, 78, 12], [27, 74, 15], [46, 79, 11], [60, 81, 9], [76, 82, 8], [90, 80, 10]]) starburst(g, x, y, r, '#ff9a30'); // prettier-ignore
}

/** 奥へ続く石畳。目の高さを 1、足元までの奥行きを z とした平面を投影する */
function promenade(g: Ctx): void {
  const F = 100;
  const at = (x: number, z: number): [number, number] => [VX + (F * x) / z, VY + F / z];
  const edge = 1 / WALL_FOOT;
  g.save();
  g.beginPath();
  for (const [x, y] of [[0, VY + 1.5], [VX, VY], [VIEW_W, VY + (VIEW_W - VX) * WALL_FOOT], [VIEW_W, VIEW_H], [0, VIEW_H]]) g.lineTo(x, y); // prettier-ignore
  g.clip();
  rect(g, 0, VY, VIEW_W, VIEW_H - VY, vertical(g, VY, VIEW_H, [[0, '#6a4a44'], [0.2, '#3c2c34'], [1, '#17121c']])); // prettier-ignore
  const rnd = seededRandom(31);
  const size = 0.13;
  for (let row = 0, z = 1.02; z < 7; row++, z += 0.085) {
    const left = -(VX * (z + 0.085)) / F - size;
    const right = Math.min(edge, ((VIEW_W - VX) * (z + 0.085)) / F);
    const start = Math.floor(left / size) + (row % 2) / 2;
    for (let x = start * size; x < right; x += size) {
      const tone = 25 + rnd() * 9;
      const color = `hsl(${16 + rnd() * 18},${16 + rnd() * 10}%,${tone}%)`;
      const gap = 0.007;
      poly(g, color, at(x + gap, z + gap), at(x + size - gap, z + gap), at(x + size - gap, z + 0.078), at(x + gap, z + 0.078));
      poly(g, 'rgba(255,215,160,0.14)', at(x + gap, z + 0.066), at(x + size - gap, z + 0.066), at(x + size - gap, z + 0.078), at(x + gap, z + 0.078)); // prettier-ignore
    }
  }
  // 街灯の光だまり
  for (const [x, y, r, a] of [[176, 128, 74, 0.5], [118, 106, 34, 0.45], [250, 176, 96, 0.28]]) {
    g.save();
    g.translate(x, y);
    g.scale(1, 0.3);
    glow(g, 0, 0, r, '#ff9a3c', a);
    g.restore();
  }
  g.restore();
}

/** 奥へ小さくなっていく石積みの護岸 */
function parapet(g: Ctx): void {
  const rnd = seededRandom(9);
  const y = (x: number, slope: number) => VY + (x - VX) * slope;
  const last = VIEW_W + 12;
  poly(g, '#17121c', [VX, VY], [last, y(last, WALL_TOP - 0.02)], [last, y(last, WALL_FOOT)]);
  for (const [top, bottom, length, light] of [
    [WALL_TOP + 0.034, WALL_FOOT, 9, 17],
    [WALL_TOP, WALL_TOP + 0.036, 7.5, 22],
    [WALL_TOP - 0.022, WALL_TOP + 0.002, 13, 34],
  ]) {
    // 奥行き方向に等間隔の石
    for (let z = 100; z < 1500; z += length * (0.8 + rnd() * 0.4)) {
      const x1 = VX + 26000 / z;
      const x0 = VX + 26000 / (z + length * 0.93);
      const tone = light + rnd() * 9;
      const lift = (x1 - VX) * 0.004 * rnd();
      const r = Math.min(x1 - x0, (x1 - VX) * 0.02) * 0.3;
      g.fillStyle = vertical(g, y(x0, top), y(x1, bottom), [[0, `hsl(30,26%,${tone + 12}%)`], [1, `hsl(${350 + rnd() * 20},16%,${tone * 0.55}%)`]]); // prettier-ignore
      g.beginPath();
      g.moveTo(x0 + r, y(x0, top) - lift);
      g.lineTo(x1 - r, y(x1, top) - lift);
      g.quadraticCurveTo(x1, y(x1, top), x1, y(x1, (top + bottom) / 2));
      g.quadraticCurveTo(x1, y(x1, bottom), x1 - r, y(x1, bottom) - 0.2);
      g.lineTo(x0 + r, y(x0, bottom) - 0.2);
      g.quadraticCurveTo(x0, y(x0, bottom), x0, y(x0, (top + bottom) / 2));
      g.quadraticCurveTo(x0, y(x0, top), x0 + r, y(x0, top) - lift);
      g.fill();
    }
  }
}

function lamp(g: Ctx, x: number): void {
  const size = (x - VX) / 76;
  g.save();
  g.translate(x, VY + (x - VX) * WALL_FOOT);
  g.scale(size, size);
  g.translate(0, -HORIZON - 4);
  gasLamp(g, 0);
  g.restore();
}

function drawHero(g: Ctx, hero: HTMLImageElement, scale: number): void {
  const w = (HERO.h * hero.width) / hero.height;
  const x = HERO.x - w / 2;
  const y = HERO.foot - HERO.h;
  g.save();
  g.translate(HERO.x, HERO.foot - 5);
  g.scale(1, 0.14);
  const shadow = g.createRadialGradient(0, 0, 0, 0, 0, 66);
  shadow.addColorStop(0, 'rgba(4,0,12,0.85)');
  shadow.addColorStop(1, 'rgba(4,0,12,0)');
  rect(g, -66, -66, 132, 132, shadow);
  g.restore();
  // 左の街灯と右の倉庫の光を、輪郭に細く乗せる
  const rim = makeCanvas(w * scale, HERO.h * scale);
  const r = rim.getContext('2d')!;
  for (const [color, dx] of [['#ffc46a', -0.9], ['#6f9cff', 0.9]] as const) {
    r.globalCompositeOperation = 'source-over';
    r.clearRect(0, 0, rim.width, rim.height);
    r.drawImage(hero, 0, 0, rim.width, rim.height);
    r.globalCompositeOperation = 'source-in';
    r.fillStyle = color;
    r.fillRect(0, 0, rim.width, rim.height);
    g.drawImage(rim, x + dx, y - 0.3, w, HERO.h);
  }
  g.drawImage(hero, x, y, w, HERO.h);
}
