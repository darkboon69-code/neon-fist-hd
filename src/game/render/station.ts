// STAGE 2 の背景：雨の夜の小樽駅前。煉瓦の駅舎、バスのりば、客待ちのタクシー、裏手の山。
import { VIEW_H, VIEW_W } from '../config';
import { asphalt, BLEED, glow, HORIZON, masonry, pick, poly, rect, skyline, starburst, vertical, type Rnd } from './paint';
import { seededRandom } from './random';
import type { Theme } from './themes';

type Ctx = CanvasRenderingContext2D;

/** 駅舎の足元。ここから HORIZON までが駅前広場 */
const BASE = 93;
/** ボス戦の画面で駅舎が中央に来るよう、広いタイルに 1 度だけ建てる */
const MID_W = 1000;
const GROUND_W = 512;
const STATION_X = 780;
const GOTHIC = '"Hiragino Kaku Gothic ProN", "Hiragino Sans", "Noto Sans JP", "Yu Gothic", sans-serif';
const TAXIS: [number, string][] = [
  [606, '#f2f4f8'],
  [640, '#20242e'],
  [858, '#f2f4f8'],
  [892, '#f2f4f8'],
  [926, '#d8dde6'],
];

function label(g: Ctx, text: string, x: number, y: number, size: number, color: string, font = GOTHIC): void {
  g.font = `900 ${size}px ${font}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = color;
  g.fillText(text, x, y);
}

/** 格子の入った縦長の窓。中の明かりが上へ行くほど暗くなる */
function tallWindow(g: Ctx, x: number, y: number, w: number, h: number, lit: boolean): void {
  rect(g, x - 0.8, y - 0.8, w + 1.6, h + 1.6, '#1b1518');
  const pane: [number, string][] = lit ? [[0, '#b8752e'], [0.6, '#ffc766'], [1, '#ffe6a8']] : [[0, '#131c34'], [1, '#2c3c5c']]; // prettier-ignore
  rect(g, x, y, w, h, vertical(g, y, y + h, pane));
  if (lit) glow(g, x + w / 2, y + h * 0.6, h * 0.6, '#ff9a3c', 0.22);
  for (let i = 1; i < 3; i++) rect(g, x + (w * i) / 3 - 0.2, y, 0.4, h, '#1b1518');
  for (let wy = y + 4; wy < y + h; wy += 4) rect(g, x, wy, w, 0.4, '#1b1518');
}

function brickWall(g: Ctx, x: number, top: number, w: number, bottom: number, rnd: Rnd): void {
  const h = bottom - top;
  rect(g, x, top, w, h, vertical(g, top, bottom, [[0, '#7a5440'], [0.5, '#a8744c'], [1, '#c08a58']])); // prettier-ignore
  masonry(g, x, top, w, h, 3.6, 1.3, rnd);
  // 笠木
  rect(g, x - 1, top - 1.8, w + 2, 2.4, '#8f98a8');
  rect(g, x - 1, top - 1.8, w + 2, 0.5, '#d4dcea');
  rect(g, x, top + 0.6, w, 1, 'rgba(10,4,16,0.4)');
}

function clock(g: Ctx, x: number, y: number, r: number): void {
  const disc = (radius: number, fill: string) => {
    g.fillStyle = fill;
    g.beginPath();
    g.arc(x, y, radius, 0, Math.PI * 2);
    g.fill();
  };
  disc(r + 1.7, '#241a1c');
  disc(r, '#fff6dc');
  g.strokeStyle = '#241a1c';
  g.lineCap = 'round';
  const hand = (turn: number, from: number, to: number, width: number) => {
    const a = turn * Math.PI * 2 - Math.PI / 2;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(x + Math.cos(a) * from, y + Math.sin(a) * from);
    g.lineTo(x + Math.cos(a) * to, y + Math.sin(a) * to);
    g.stroke();
  };
  for (let i = 0; i < 12; i++) hand(i / 12, r * 0.8, r * 0.9, i % 3 ? 0.3 : 0.7);
  // 11 時 22 分
  hand(11.37 / 12, 0, r * 0.5, 0.9);
  hand(22 / 60, 0, r * 0.76, 0.6);
  glow(g, x, y, r * 3, '#ffe0a0', 0.4);
}

function stationHall(g: Ctx, cx: number, rnd: Rnd): void {
  // 左右の翼
  for (const [x, w] of [
    [cx - 186, 116],
    [cx + 70, 112],
  ]) {
    brickWall(g, x, 46, w, BASE, rnd);
    for (let wx = x + 10; wx < x + w - 10; wx += 14) {
      tallWindow(g, wx, 52, 7, 13, rnd() < 0.45);
      tallWindow(g, wx, 76, 7, 12, rnd() < 0.7);
    }
    rect(g, x, 69, w, 2, '#8f98a8');
    rect(g, x, 71, w, 0.8, 'rgba(10,4,16,0.4)');
  }

  // 中央の棟
  brickWall(g, cx - 74, 25, 148, BASE, rnd);
  for (const [side, dir] of [[-74, 1], [74, -1]]) poly(g, 'rgba(10,4,20,0.3)', [cx + side, 26], [cx + side + dir * 2, 26], [cx + side + dir * 2, BASE], [cx + side, BASE]); // prettier-ignore
  // 大窓 6 枚と、その間を貫く 3 本の柱
  for (const dx of [-49, -33, -15, 5, 23, 39]) tallWindow(g, cx + dx, 41, 10, 30, true);
  rect(g, cx - 18, 26, 36, 12, '#a8a494');
  masonry(g, cx - 18, 26, 36, 12, 2.4, 2.4, rnd);
  for (const dx of [-20.5, 0, 20.5]) {
    const x = cx + dx - 2.6;
    rect(g, x, 17, 5.2, 55, vertical(g, 17, 72, [[0, '#8a5c40'], [1, '#c98f5c']])); // prettier-ignore
    masonry(g, x, 17, 5.2, 55, 2.6, 1.3, rnd);
    rect(g, x, 17, 0.6, 55, 'rgba(255,220,170,0.35)');
    rect(g, x + 4.4, 17, 0.8, 55, 'rgba(10,4,16,0.4)');
    rect(g, x - 0.5, 16, 6.2, 1.4, '#6a4634');
  }
  clock(g, cx, 32, 6.4);

  // 1 階の入口と、張り出した庇
  for (const dx of [-42, 0, 42]) {
    const x = cx + dx - 13;
    rect(g, x, 79, 26, BASE - 79, '#1b1518');
    rect(g, x + 1, 80, 24, BASE - 80, vertical(g, 79, BASE, [[0, '#fff0c0'], [1, '#e09a4a']])); // prettier-ignore
    for (const px of [6, 12, 18]) rect(g, x + px + 0.7, 80, 0.7, BASE - 80, '#2a1c1a');
    rect(g, x + 1, 83.5, 24, 0.6, '#2a1c1a');
    glow(g, x + 13, 88, 26, '#ffb050', 0.42);
    // 中を行き交う人影
    for (let i = 0; i < 2; i++) person(g, x + 4 + rnd() * 18, BASE, 9, '#2c1c20');
  }
  poly(g, '#2c2226', [cx - 86, 73], [cx + 86, 73], [cx + 92, 78], [cx - 92, 78]);
  rect(g, cx - 92, 77.4, 184, 1.6, '#e8c890');
  for (const dx of [-63, -21, 21, 63]) poly(g, '#b8a48c', [cx + dx - 4, 79], [cx + dx + 4, 79], [cx + dx + 1.5, 83], [cx + dx - 1.5, 83]); // prettier-ignore

  // 庇の上の駅名
  [...'小樽駅'].forEach((ch, i) => {
    const x = cx + (i - 1) * 20;
    rect(g, x - 0.4, 70, 0.8, 4, '#2c2226');
    glow(g, x, 65, 13, '#40ffb0', 0.4);
    label(g, ch, x + 0.5, 65.6, 12.5, '#06231c');
    label(g, ch, x, 65, 12.5, '#5cf0b0');
    label(g, ch, x, 65, 11.6, '#d8ffec');
  });
}

function person(g: Ctx, x: number, y: number, h: number, color: string): void {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y - h * 0.88, h * 0.12, 0, Math.PI * 2);
  g.fill();
  rect(g, x - h * 0.15, y - h * 0.75, h * 0.3, h * 0.42, color);
  rect(g, x - h * 0.13, y - h * 0.35, h * 0.11, h * 0.35, color);
  rect(g, x + h * 0.03, y - h * 0.35, h * 0.11, h * 0.35, color);
}

function wheel(g: Ctx, x: number, y: number, r: number): void {
  for (const [radius, fill] of [[r, '#0c0a10'], [r * 0.55, '#8a92a0']] as const) {
    g.fillStyle = fill;
    g.beginPath();
    g.arc(x, y, radius, 0, Math.PI * 2);
    g.fill();
  }
}

/** 屋根に行灯をのせた客待ちのタクシー（左向き） */
function taxi(g: Ctx, x: number, body: string): void {
  const y = 100;
  rect(g, x - 1, y - 0.6, 32, 1.4, 'rgba(0,0,8,0.5)');
  poly(g, body, [x + 7, y - 7], [x + 11, y - 11.6], [x + 21, y - 11.6], [x + 26, y - 7]);
  poly(g, '#1c2a40', [x + 8.4, y - 7], [x + 11.6, y - 10.8], [x + 15.4, y - 10.8], [x + 15.4, y - 7]);
  poly(g, '#1c2a40', [x + 16.4, y - 7], [x + 16.4, y - 10.8], [x + 20.6, y - 10.8], [x + 24.4, y - 7]);
  poly(g, body, [x, y - 5.6], [x + 7, y - 7.2], [x + 28, y - 7.2], [x + 30, y - 6], [x + 30, y - 1.6], [x, y - 1.6]);
  rect(g, x, y - 2.8, 30, 1.2, 'rgba(0,0,10,0.35)');
  rect(g, x + 7, y - 6.6, 20, 0.35, 'rgba(255,255,255,0.6)');
  rect(g, x + 14.8, y - 13.4, 3, 1.9, '#ffd23a');
  glow(g, x + 16.3, y - 12.6, 7, '#ffc020', 0.7);
  rect(g, x, y - 5.2, 1.3, 1.6, '#fff8d8');
  glow(g, x - 1, y - 4.4, 12, '#ffe8a0', 0.55);
  rect(g, x + 28.9, y - 5.4, 1.1, 1.8, '#ff3a3a');
  glow(g, x + 30, y - 4.4, 7, '#ff2020', 0.6);
  wheel(g, x + 6, y - 1.6, 2.5);
  wheel(g, x + 24, y - 1.6, 2.5);
}

function bus(g: Ctx, x: number, stripe: string, dest: string): void {
  const y = 100;
  const w = 74;
  rect(g, x - 1, y - 0.6, w + 2, 1.4, 'rgba(0,0,8,0.5)');
  rect(g, x, y - 25, w, 23, vertical(g, y - 25, y - 2, [[0, '#f4f4f8'], [1, '#a8acb8']])); // prettier-ignore
  rect(g, x, y - 9, w, 4.4, stripe);
  rect(g, x, y - 3.4, w, 1.4, '#3a3440');
  for (let i = 0; i < 6; i++) {
    rect(g, x + 13 + i * 10, y - 21, 8.8, 9, vertical(g, y - 21, y - 12, [[0, '#fff0c0'], [1, '#e8b060']])); // prettier-ignore
    if (i % 2) person(g, x + 17 + i * 10, y - 9.4, 9, 'rgba(40,24,30,0.85)');
  }
  rect(g, x, y - 9, w, 0.4, 'rgba(0,0,0,0.3)');
  rect(g, x + 1.6, y - 20, 8, 17, '#26344c');
  rect(g, x + 5.4, y - 20, 0.5, 17, '#a8acb8');
  rect(g, x + 13, y - 24.4, 22, 3, '#120c10');
  label(g, dest, x + 24, y - 22.8, 2.8, '#ffae3a');
  glow(g, x + w / 2, y - 16, 34, '#ffb860', 0.22);
  wheel(g, x + 17, y - 2.4, 3.4);
  wheel(g, x + 58, y - 2.4, 3.4);
}

function busTerminal(g: Ctx, x: number, w: number): void {
  rect(g, x, 50, w, BASE - 50, vertical(g, 50, BASE, [[0, '#3c4458'], [1, '#6a6458']])); // prettier-ignore
  for (let i = 0; i < w - 20; i += 22) {
    rect(g, x + 8 + i, 74, 17, BASE - 74, vertical(g, 72, BASE, [[0, '#fff2cc'], [1, '#c88c4c']])); // prettier-ignore
    rect(g, x + 16 + i, 74, 0.7, BASE - 74, '#2a2a34');
  }
  glow(g, x + w * 0.3, 84, 60, '#ffb860', 0.3);
  glow(g, x + w * 0.75, 84, 60, '#ffb860', 0.3);
  // 青い庇と、その上の看板
  rect(g, x - 4, 62, w + 8, 8, vertical(g, 62, 70, [[0, '#2f74d8'], [1, '#17408a']])); // prettier-ignore
  rect(g, x - 4, 70, w + 8, 1, '#dce8ff');
  label(g, 'Bus Terminal', x + w * 0.62, 66.2, 5, '#f4f8ff', 'Arial, sans-serif');
  rect(g, x + 80, 49, w - 84, 11, '#f0f0ec');
  label(g, '余市・ニセコ・積丹・札幌方面', x + 80 + (w - 84) / 2, 54.8, 7.2, '#23386a');
  g.fillStyle = '#f0f0ec';
  g.beginPath();
  g.ellipse(x + 38, 54, 38, 14, 0, Math.PI, 0);
  g.rect(x, 53.5, 76, 7);
  g.fill();
  label(g, 'バスのりば', x + 38, 51, 11, '#c8283c');
  glow(g, x + 38, 52, 40, '#fff0d8', 0.2);
  for (let i = 0; i <= w; i += 48) rect(g, x + i - 1, 71, 2, BASE - 71, '#2a3448');
}

const SHOPS: [number, number, string, string, string][] = [
  [0, 52, '三角市場', '#e84a3a', '#54463e'],
  [52, 44, '寿司', '#2f7dd0', '#3c4456'],
  [96, 56, '海鮮丼', '#ffa52a', '#5a3c34'],
  [152, 50, '喫茶', '#46c08a', '#463a4c'],
];

function shops(g: Ctx, rnd: Rnd): void {
  for (const [x, w, name, color, wall] of SHOPS) {
    const top = 36 + rnd() * 14;
    rect(g, x, top, w, BASE - top, vertical(g, top, BASE, [[0, wall], [1, '#1e1822']])); // prettier-ignore
    rect(g, x, top, w, 1.2, 'rgba(210,225,255,0.3)');
    rect(g, x + w - 1, top, 1, BASE - top, 'rgba(0,0,10,0.5)');
    for (let wx = x + 7; wx < x + w - 9; wx += 13) tallWindow(g, wx, top + 6, 7, 9, rnd() < 0.6);
    rect(g, x + 4, 78, w - 8, BASE - 78, vertical(g, 78, BASE, [[0, '#fff0c0'], [1, '#d88a40']])); // prettier-ignore
    for (let i = 1; i < 5; i++) rect(g, x + 4 + ((w - 8) * i) / 5, 78, 0.7, BASE - 78, '#241a1c');
    rect(g, x + 3, 67, w - 6, 10, color);
    rect(g, x + 3, 67, w - 6, 0.6, 'rgba(255,255,255,0.5)');
    label(g, name, x + w / 2, 72.4, 8, '#fff8ea');
    glow(g, x + w / 2, 74, w * 0.6, color, 0.3);
    glow(g, x + w / 2, 88, w * 0.6, '#ff9a3c', 0.35);
  }
}

/** 車道側に立つ信号機つきの柱。手前なので路面と同じ速さで流れる */
function signalPole(g: Ctx, x: number): void {
  const iron = '#39454f';
  rect(g, x - 1.4, 20, 2.8, HORIZON - 18, vertical(g, 20, HORIZON, [[0, iron], [1, '#1a1e28']])); // prettier-ignore
  rect(g, x - 1, 20, 0.5, HORIZON - 18, 'rgba(190,215,255,0.4)');
  rect(g, x, 27, 30, 1.2, iron);
  rect(g, x + 13, 23.5, 19, 7, '#1a1e26');
  rect(g, x + 12, 22.5, 21, 1, '#56626e');
  ['#1c5a4c', '#5a4818', '#ff3a30'].forEach((c, i) => {
    g.fillStyle = c;
    g.beginPath();
    g.arc(x + 16.5 + i * 6, 27, 2.1, 0, Math.PI * 2);
    g.fill();
  });
  glow(g, x + 28.5, 27, 13, '#ff3020', 0.75);
  // 歩行者用
  rect(g, x - 6, 61, 5, 9, '#1a1e26');
  rect(g, x - 5.2, 62, 3.4, 3.2, '#4a1c1c');
  rect(g, x - 5.2, 65.8, 3.4, 3.2, '#3affb0');
  glow(g, x - 3.5, 67.4, 9, '#20ffa0', 0.6);
  rect(g, x - 2, 79, 4, 15, '#e8b820');
  [...'横断歩道'].forEach((ch, i) => label(g, ch, x, 81.2 + i * 3.5, 3, '#1c1610'));
}

function streetLamp(g: Ctx, x: number): void {
  rect(g, x - 0.9, 18, 1.8, HORIZON - 16, vertical(g, 18, HORIZON, [[0, '#4a5866'], [1, '#1a1e28']])); // prettier-ignore
  poly(g, '#4a5866', [x - 0.9, 18], [x + 13, 15], [x + 13, 16.4], [x - 0.9, 20]);
  rect(g, x + 8, 15.6, 9, 1.8, '#fff4d0');
  starburst(g, x + 12.5, 17, 24, '#ffd080');
}

export const STATION: Theme = {
  rim: ['#ffc070', '#7fb4ff'],
  rain: 0.55,
  rainColor: 'rgba(180,210,255,0.42)',
  embers: false,
  steamEvery: 230,
  wet: 0.52,
  tileW: { far: 480, mid: MID_W, ground: GROUND_W },

  far(g, w) {
    rect(g, 0, -BLEED, w, HORIZON + BLEED, vertical(g, -BLEED, 80, [[0, '#0a1030'], [0.6, '#1c2a58'], [1, '#54507c']])); // prettier-ignore
    const rnd = seededRandom(19);
    for (let i = 0; i < 12; i++) {
      const rx = 40 + rnd() * 36;
      g.save();
      g.translate(rx + rnd() * (w - rx * 2), 6 + rnd() * 34);
      g.scale(1, 0.16);
      const cloud = g.createRadialGradient(0, 0, 0, 0, 0, rx);
      cloud.addColorStop(0, 'rgba(96,96,150,0.4)');
      cloud.addColorStop(1, 'rgba(96,96,150,0)');
      rect(g, -rx, -rx, rx * 2, rx * 2, cloud);
      g.restore();
    }
    // 駅の裏山。色づいた木々を重ねる
    const hill = (x: number) => {
      const a = (x / w) * Math.PI * 2;
      return 32 - Math.sin(a - 0.6) * 11 - Math.sin(a * 2 + 1) * 6 - Math.sin(a * 5) * 1.6;
    };
    g.fillStyle = '#16233a';
    g.beginPath();
    g.moveTo(0, HORIZON);
    for (let x = 0; x <= w; x += 2) g.lineTo(x, hill(x));
    g.lineTo(w, HORIZON);
    g.fill();
    for (let i = 0; i < 2600; i++) {
      const x = rnd() * w;
      const depth = Math.sqrt(rnd());
      const r = 1 + rnd() * 1.8;
      g.fillStyle = pick(rnd, ['#1a3038', '#1e3a3a', '#2a4438', '#4a4434', '#5c4030', '#141f36']);
      g.globalAlpha = 0.75;
      for (const tx of x < 4 ? [x, x + w] : [x, x - w]) {
        g.beginPath();
        g.arc(tx, hill(x) + 1 + depth * 44, r, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.globalAlpha = 1;
    skyline(g, w, 23, { base: HORIZON, min: 28, max: 46, body: '#1c2444', edge: '#2c3050', lights: ['#ffd98a', '#ffb860', '#9fd0ff'], density: 0.3 }); // prettier-ignore
  },

  mid(g, w) {
    const rnd = seededRandom(52);
    // 駅前広場
    rect(g, 0, BASE - 1, w, HORIZON + BLEED - BASE + 1, vertical(g, BASE - 1, HORIZON, [[0, '#6a5c58'], [1, '#2a2a3a']])); // prettier-ignore
    shops(g, rnd);
    busTerminal(g, 226, 330);
    stationHall(g, STATION_X, rnd);
    // 入口前のスロープの手すりと植え込み
    for (const dy of [0, 2.6]) rect(g, STATION_X + 26, 89 + dy, 74, 0.6, '#c8d0dc');
    for (let i = 0; i <= 74; i += 9.25) rect(g, STATION_X + 26 + i, 89, 0.6, 7, '#c8d0dc');
    for (let i = 0; i < 170; i++) {
      g.fillStyle = pick(rnd, ['#24442c', '#35602f', '#4d7a38', '#e8dcc8']);
      g.beginPath();
      g.arc(STATION_X + 30 + rnd() * 34, 95 - rnd() * 5, 0.5 + rnd() * 0.9, 0, Math.PI * 2);
      g.fill();
    }
    rect(g, 0, 96, w, 0.6, 'rgba(255,230,190,0.3)');
    for (const [x, body] of TAXIS) taxi(g, x, body);
    bus(g, 262, '#c8283c', '札幌駅前');
    bus(g, 420, '#2f74c8', '余市');
    // 傘をさす人
    for (const [x, color] of [[214, '#d83a4a'], [366, '#e8c040'], [380, '#4a7ad0'], [574, '#e8e8f0'], [706, '#d83a4a'], [834, '#46a878'], [968, '#8a5ac0']] as const) {
      person(g, x, 101, 14, '#1c1a26');
      poly(g, color, [x - 6, 88.6], [x - 3.4, 85.6], [x, 84.6], [x + 3.4, 85.6], [x + 6, 88.6]);
      rect(g, x - 0.2, 85, 0.4, 9, '#c8c8d0');
    }
  },

  ground(g, w) {
    const rnd = seededRandom(33);
    asphalt(g, w, 38, [[0, '#3c4256'], [0.15, '#2b3040'], [1, '#141722']], 'rgba(110,130,180,0.28)'); // prettier-ignore
    // 歩道と点字ブロック
    rect(g, 0, HORIZON, w, 9, vertical(g, HORIZON, HORIZON + 9, [[0, '#6a6266'], [1, '#4c4850']])); // prettier-ignore
    for (let x = 0; x < w; x += 8) rect(g, x, HORIZON, 0.4, 9, 'rgba(0,0,0,0.3)');
    rect(g, 0, HORIZON + 4.4, w, 0.4, 'rgba(0,0,0,0.3)');
    rect(g, 0, HORIZON + 2, w, 1.9, '#c89a28');
    for (let x = 0; x < w; x += 4) rect(g, x, HORIZON + 2, 0.4, 1.9, 'rgba(60,30,0,0.4)');
    rect(g, 0, HORIZON + 9, w, 0.8, 'rgba(255,255,255,0.4)');
    rect(g, 0, HORIZON + 9.8, w, 2.2, '#14141c');
    // 車道の線と横断歩道。手前へ行くほど広がる
    rect(g, 0, HORIZON + 15, w, 0.9, 'rgba(235,235,245,0.32)');
    for (let x = 0; x < w; x += 64) if (x < 150 || x > 310) rect(g, x, 150, 34, 1.7, 'rgba(235,235,245,0.3)');
    const y0 = HORIZON + 17;
    const y1 = VIEW_H + BLEED;
    for (let i = 0; i < 6; i++) {
      const at = (k: number, y: number): [number, number] => [230 + (i - 3 + k) * (y === y0 ? 17 : 25), y];
      poly(g, vertical(g, y0, y1, [[0, 'rgba(235,235,245,0.34)'], [1, 'rgba(235,235,245,0.2)']]), at(0, y0), at(0.55, y0), at(0.55, y1), at(0, y1)); // prettier-ignore
    }
    for (let i = 0; i < 700; i++) rect(g, rnd() * (w - 3), y0 + rnd() * (y1 - y0), 0.6 + rnd() * 2, 0.4, 'rgba(24,26,38,0.35)'); // prettier-ignore
    signalPole(g, 152);
    streetLamp(g, 472);
    for (const [x, color, a] of [[180, '#ff4030', 0.16], [484, '#ffc070', 0.32]] as const) {
      g.save();
      g.beginPath();
      g.rect(0, HORIZON, w, VIEW_H);
      g.clip();
      g.translate(x, HORIZON + 24);
      g.scale(1, 0.34);
      glow(g, 0, 0, 96, color, a);
      g.restore();
    }
  },

  live(g, camX, time) {
    // 先頭のタクシーのハザード
    if (time % 64 > 32) return;
    for (const [x] of [TAXIS[0], TAXIS[2]]) {
      const sx = (((x - camX) % MID_W) + MID_W) % MID_W;
      if (sx > VIEW_W + 40) continue;
      for (const dx of [2, 28]) glow(g, sx + dx, 94, 6, '#ff9a20', 0.8);
    }
  },
};
