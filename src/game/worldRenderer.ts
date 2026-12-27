// World の状態を 320×180 の論理座標で描画する
import { drawSprite, pictures, sheets } from '../engine/sprites';
import { ENEMY_FRAME, PROP_FRAME, VIEW_H, WEAPON_HAND, WEAPONS } from './config';
import type { Foe } from './entities/enemy';
import type { Item, Prop } from './entities/objects';
import type { Player } from './entities/player';
import { drawHud } from './hud';
import type { World } from './world';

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

const shadows = new Map<number, HTMLCanvasElement>();
function shadowSprite(radius: number): HTMLCanvasElement {
  const rx = Math.max(4, Math.round(radius));
  const cached = shadows.get(rx);
  if (cached) return cached;
  const ry = Math.max(2, Math.round(rx * 0.3));
  const canvas = document.createElement('canvas');
  canvas.width = rx * 2;
  canvas.height = ry * 2;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  for (let y = 0; y < ry * 2; y++) {
    for (let x = 0; x < rx * 2; x++) {
      const nx = (x + 0.5 - rx) / rx;
      const ny = (y + 0.5 - ry) / ry;
      if (nx * nx + ny * ny <= 1) ctx.fillRect(x, y, 1, 1);
    }
  }
  shadows.set(rx, canvas);
  return canvas;
}

function shadowRadius(e: Entity): number {
  if (e.kind === 'item') return 7;
  if (e.kind === 'prop') return e.type === 'drum' ? 13 : 17;
  return e.kind === 'enemy' && e.isBoss ? 21 : 15;
}

export function renderWorld(ctx: Ctx, world: World): void {
  const camX = Math.round(world.camX) - world.shakeX;
  const offY = world.shakeY;
  drawBackground(ctx, world, camX, offY);

  const entities: Entity[] = [...world.props, ...world.items, ...world.fighters];
  for (const e of entities) {
    if (e.remove || (e.kind === 'prop' && e.broken)) continue;
    const shadow = shadowSprite(shadowRadius(e) * Math.max(0.5, 1 - e.y / 90));
    ctx.drawImage(shadow, Math.round(e.x - camX - shadow.width / 2), Math.round(e.z - shadow.height / 2 + offY));
  }

  entities.sort((a, b) => a.z - b.z);
  for (const e of entities) if (e.visible()) drawEntity(ctx, world, e, camX, offY);

  drawShockwaves(ctx, world, camX, offY);
  for (const fx of world.effects) {
    drawSprite(ctx, 'props', fx.frame, fx.x - camX, fx.z - fx.y + offY, { alpha: 1 - (fx.t / fx.life) * 0.5 });
  }
  if (world.director.go && (world.frames >> 4) % 2 === 0) drawSprite(ctx, 'props', PROP_FRAME.go, 290, 98 + offY);
  drawHud(ctx, world);
}

function drawEntity(ctx: Ctx, world: World, e: Entity, camX: number, offY: number): void {
  let x = e.x - camX;
  let y = e.z - e.y + offY;
  if (e.kind === 'prop' && e.jitter) x += e.jitter & 1 ? 1 : -1;
  if (e.kind === 'item') y += Math.round(Math.sin(e.t / 8)) - 1;
  const flip = e.face < 0;

  // 第 2 形態のボスは白い残像で縁取る
  if (e.kind === 'enemy' && e.form > 1 && (world.frames >> 2) % 2) {
    for (const dx of [-2, 2]) drawSprite(ctx, e.sheet, e.frame, x + dx, y, { flip, white: true, alpha: 0.3 });
  }
  drawSprite(ctx, e.sheet, e.frame, x, y, { flip, white: e.flash > 0 });
  if (e.kind === 'enemy' && !e.isBoss && e.d.knife && sheets.knife.placeholder) drawKnife(ctx, e, x, y);
  if (e.kind === 'player' && e.weapon) drawWeapon(ctx, e, WEAPONS[e.weapon.type], x, y);
}

function drawKnife(ctx: Ctx, foe: Foe, x: number, y: number): void {
  const hand = KNIFE_HAND[foe.frame];
  if (!hand) return;
  const left = Math.round(foe.face > 0 ? x + hand[0] : x - hand[0] - 10);
  const top = Math.round(y - hand[1]);
  ctx.fillStyle = '#101018';
  ctx.fillRect(left - 1, top - 1, 12, 4);
  ctx.fillStyle = '#e8f4ff';
  ctx.fillRect(left, top, 10, 2);
}

function drawWeapon(
  ctx: Ctx,
  player: Player,
  weapon: (typeof WEAPONS)[keyof typeof WEAPONS],
  x: number,
  y: number,
): void {
  const hand = WEAPON_HAND[player.frame];
  if (!hand) return;
  const [gripX, gripY] = weapon.grip;
  drawSprite(ctx, 'props', weapon.frame, x + player.face * (hand[0] - gripX), y - hand[1] + gripY, {
    flip: player.face < 0,
  });
}

function drawShockwaves(ctx: Ctx, world: World, camX: number, offY: number): void {
  for (const wave of world.hazards) {
    const x = Math.round(wave.x - camX);
    const y = Math.round(wave.z + offY);
    for (let i = 0; i < 4; i++) {
      const h = 14 - i * 3 + ((world.frames + i) % 3) * 2;
      ctx.fillStyle = i % 2 ? '#ffe23a' : '#ff5a2a';
      ctx.fillRect(x - wave.dir * i * 4, y - h, 4, h);
    }
  }
}

/** 背景画像を左右反転しながら並べ、継ぎ目を目立たなくする */
function drawBackground(ctx: Ctx, world: World, camX: number, offY: number): void {
  const { img } = pictures[world.stage.bg];
  const w = img.width;
  const h = VIEW_H + 4; // 縦揺れで端が見えないよう上下に 2px ずつ広げる
  const first = Math.floor(camX / w);
  for (let i = first; i <= first + 1; i++) {
    const x = i * w - camX;
    if (i % 2 === 0) ctx.drawImage(img, x, offY - 2, w, h);
    else {
      ctx.save();
      ctx.translate(x + w, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(img, 0, offY - 2, w, h);
      ctx.restore();
    }
  }
}
