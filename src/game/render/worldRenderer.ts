// World の状態を論理座標（320×180）で描画する。実際の解像度は canvas の変換行列が受け持つ。
import { perf } from '../../engine/perf';
import { drawSprite, isHdFrame } from '../../engine/sprites';
import { ENEMY_FRAME, PROP_FRAME, VIEW_H, VIEW_W, WEAPON_HAND, WEAPONS } from '../config';
import type { Foe } from '../entities/enemy';
import type { Effect, Item, Prop } from '../entities/objects';
import type { Player } from '../entities/player';
import type { World } from '../world';
import { drawBackground } from './background';
import { drawHud } from './hud';
import { THEMES } from './themes';
import type { Vfx } from './vfx';

type Ctx = CanvasRenderingContext2D;
type Entity = Prop | Item | Player | Foe;

/** ナイフ使いの専用絵がない間、手元に描き足すナイフの位置 */
const KNIFE_HAND: Partial<Record<number, [number, number]>> = {
  [ENEMY_FRAME.idle]: [15, 32],
  [ENEMY_FRAME.walk1]: [15, 32],
  [ENEMY_FRAME.walk2]: [15, 32],
  [ENEMY_FRAME.approach]: [18, 36],
  [ENEMY_FRAME.windup]: [16, 44],
  [ENEMY_FRAME.jab]: [35, 47],
  [ENEMY_FRAME.hook]: [34, 46],
};

/** 描画が 1 回で済むよう、放射状のぼかしは使い回す */
function softDisc(color: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, color);
  grad.addColorStop(0.45, color);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return c;
}
const shadow = softDisc('rgba(0,0,6,0.62)');
const dust = softDisc('rgba(200,196,214,0.5)');

let vignette: CanvasGradient | null = null;

export function renderWorld(g: Ctx, world: World, vfx: Vfx): void {
  const camX = world.camX - world.shakeX;
  const offY = world.shakeY;
  const theme = THEMES[world.stage.bg];

  g.save();
  if (vfx.zoom > 1.001) {
    // 注目点を動かさずに拡大する。注目点は画面内なので端は見えない
    g.translate(vfx.focus.x, vfx.focus.y);
    g.scale(vfx.zoom, vfx.zoom);
    g.translate(-vfx.focus.x, -vfx.focus.y);
  }
  drawBackground(g, world.stage.bg, camX, offY, vfx.time);
  if (vfx.dim > 0.01) {
    g.fillStyle = `rgba(5,0,15,${0.62 * vfx.dim})`;
    g.fillRect(-2, -2, VIEW_W + 4, VIEW_H + 4);
  }

  const entities: Entity[] = [...world.props, ...world.items, ...world.fighters];
  entities.sort((a, b) => a.z - b.z);
  if (perf.level >= 2) drawReflections(g, entities, camX, offY, theme.wet);
  for (const e of entities) drawShadow(g, e, camX, offY);
  vfx.drawBehind(g, camX, offY);

  for (const ghost of vfx.ghosts) {
    drawSprite(g, ghost.sheet, ghost.frame, ghost.x - camX, ghost.z - ghost.y + offY, {
      flip: ghost.flip,
      tint: ghost.color,
      alpha: 0.42 * (1 - ghost.t / 14),
    });
  }
  for (const e of entities) if (e.visible()) drawEntity(g, world, e, camX, offY, theme.rim);

  drawShockwaves(g, world, camX, offY);
  for (const fx of world.effects) drawEffect(g, fx, fx.x - camX, fx.z - fx.y + offY);
  vfx.drawFront(g, world, camX, offY);
  g.restore();

  drawOverlay(g, vfx);
  if (world.director.go && (world.frames >> 4) % 2 === 0) drawSprite(g, 'props', PROP_FRAME.go, 290, 98);
  drawHud(g, world, vfx.comboPop);
}

function drawOverlay(g: Ctx, vfx: Vfx): void {
  if (vfx.flash > 0.02) {
    g.fillStyle = `rgba(255,236,214,${Math.min(0.75, vfx.flash)})`;
    g.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  if (!vignette) {
    vignette = g.createRadialGradient(VIEW_W / 2, VIEW_H / 2, 90, VIEW_W / 2, VIEW_H / 2, 200);
    vignette.addColorStop(0, 'rgba(4,0,14,0)');
    vignette.addColorStop(1, 'rgba(4,0,14,0.6)');
  }
  g.fillStyle = vignette;
  g.fillRect(0, 0, VIEW_W, VIEW_H);
}

function shadowRadius(e: Entity): number {
  if (e.kind === 'item') return 8;
  if (e.kind === 'prop') return e.type === 'drum' ? 15 : 20;
  return e.kind === 'enemy' && e.isBoss ? 27 : 20;
}

const isGone = (e: Entity): boolean => e.remove || (e.kind === 'prop' && !!e.broken);

function drawShadow(g: Ctx, e: Entity, camX: number, offY: number): void {
  if (isGone(e)) return;
  const rx = shadowRadius(e) * Math.max(0.5, 1 - e.y / 90);
  const ry = rx * 0.3;
  g.drawImage(shadow, e.x - camX - rx, e.z - ry + offY, rx * 2, ry * 2);
}

/** 濡れた路面への映り込み */
function drawReflections(g: Ctx, entities: Entity[], camX: number, offY: number, wet: number): void {
  for (const e of entities) {
    if (isGone(e) || e.kind === 'item' || !e.visible()) continue;
    drawSprite(g, e.sheet, e.frame, e.x - camX, e.z + e.y + offY, {
      flip: e.face < 0,
      alpha: wet * 0.42,
      scaleY: -0.62,
    });
  }
}

function drawEntity(g: Ctx, world: World, e: Entity, camX: number, offY: number, rim: [string, string]): void {
  let x = e.x - camX;
  let y = e.z - e.y + offY;
  if (e.kind === 'prop' && e.jitter) x += e.jitter & 1 ? 1 : -1;
  if (e.kind === 'item') y += Math.sin(e.t / 8) * 1.2 - 1;
  const flip = e.face < 0;

  if (e.kind === 'player' || e.kind === 'enemy') {
    let [left, right] = rim;
    let spread = 0.8;
    if (e.kind === 'player' && e.state === 'sp') {
      left = right = '#ffb43a';
      spread = 1.8;
    } else if (e.kind === 'enemy' && e.form > 1) {
      // 第 2 形態のボスは赤い闘気が脈打つ
      left = right = '#ff2a3c';
      spread = 1.5 + Math.sin(world.frames * 0.2) * 0.7;
    }
    drawSprite(g, e.sheet, e.frame, x - spread, y - 0.3, { flip, tint: left, alpha: 0.8 });
    drawSprite(g, e.sheet, e.frame, x + spread, y - 0.3, { flip, tint: right, alpha: 0.8 });
  }
  drawSprite(g, e.sheet, e.frame, x, y, { flip, tint: e.flash > 0 ? '#ffffff' : undefined });
  if (e.kind === 'enemy' && !e.isBoss && e.d.knife && !isHdFrame(e.sheet, e.frame)) drawKnife(g, e, x, y);
  if (e.kind === 'player' && e.weapon) drawWeapon(g, e, WEAPONS[e.weapon.type], x, y);
}

function drawKnife(g: Ctx, foe: Foe, x: number, y: number): void {
  const hand = KNIFE_HAND[foe.frame];
  if (!hand) return;
  g.save();
  g.translate(x, y);
  g.scale(foe.face, 1);
  g.translate(hand[0], -hand[1]);
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(8, 0);
  g.lineTo(11.5, 1.8);
  g.lineTo(0, 2.4);
  g.closePath();
  g.lineWidth = 1;
  g.strokeStyle = '#101018';
  g.stroke();
  g.fillStyle = '#e8f4ff';
  g.fill();
  g.restore();
}

function drawWeapon(
  g: Ctx,
  player: Player,
  weapon: (typeof WEAPONS)[keyof typeof WEAPONS],
  x: number,
  y: number,
): void {
  const hand = WEAPON_HAND[player.frame];
  if (!hand) return;
  const [gripX, gripY] = weapon.grip;
  drawSprite(g, 'props', weapon.frame, x + player.face * (hand[0] - gripX), y - hand[1] + gripY, {
    flip: player.face < 0,
  });
}

/** 地を走る衝撃波を炎の柱として描く */
function drawShockwaves(g: Ctx, world: World, camX: number, offY: number): void {
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (const wave of world.hazards) {
    const x = wave.x - camX;
    const y = wave.z + offY;
    for (let i = 0; i < 6; i++) {
      const h = (24 - i * 3) * (0.8 + 0.2 * Math.sin(world.frames * 0.9 + i * 2));
      const fx = x - wave.dir * i * 3.4;
      const grad = g.createLinearGradient(0, y, 0, y - h);
      grad.addColorStop(0, i < 2 ? '#fff0b0' : '#ff7a2a');
      grad.addColorStop(0.5, 'rgba(255,60,40,0.7)');
      grad.addColorStop(1, 'rgba(255,30,60,0)');
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(fx - 4, y);
      g.quadraticCurveTo(fx - 3, y - h * 0.5, fx + wave.dir * 2, y - h);
      g.quadraticCurveTo(fx + 4, y - h * 0.4, fx + 4, y);
      g.fill();
    }
  }
  g.restore();
}

function drawEffect(g: Ctx, fx: Effect, x: number, y: number): void {
  const k = fx.t / fx.life;
  if (fx.frame === PROP_FRAME.dust) {
    const r = 5 + k * 9;
    g.globalAlpha = 0.6 * (1 - k);
    for (const side of [-1, 1]) g.drawImage(dust, x + side * k * 10 - r, y - r * 0.9, r * 2, r);
    g.globalAlpha = 1;
    return;
  }
  // ヒットの閃光。基準点が絵の下端なので、中心まで持ち上げる
  const heavy = fx.frame === PROP_FRAME.blast;
  drawStar(g, x, y - (heavy ? 17 : 15), (heavy ? 27 : 15) * (0.6 + 0.5 * k), k, heavy ? '#ffb43a' : '#8feaff', fx.x);
}

function drawStar(g: Ctx, x: number, y: number, radius: number, k: number, color: string, seed: number): void {
  g.save();
  g.translate(x, y);
  g.rotate(seed * 1.7);
  g.globalCompositeOperation = 'lighter';
  for (const [scale, fill, alpha] of [
    [1, color, 0.75],
    [0.55, '#ffffff', 1],
  ] as const) {
    const outer = radius * scale;
    const inner = outer * 0.26 * (1 - k);
    g.globalAlpha = alpha * (1 - k);
    g.fillStyle = fill;
    g.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8;
      const r = i % 2 ? inner : outer * (i % 4 ? 0.6 : 1);
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.fill();
  }
  g.restore();
}
