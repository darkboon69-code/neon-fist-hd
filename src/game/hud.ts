import { drawText } from '../engine/pixelFont';
import { drawSprite } from '../engine/sprites';
import { VIEW_W, WEAPONS } from './config';
import type { World } from './world';

type Ctx = CanvasRenderingContext2D;

function drawBar(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  ratio: number,
  color: string,
  back = '#3a0010',
): void {
  const fill = Math.max(0, Math.round(w * ratio));
  ctx.fillStyle = '#000';
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = back;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, fill, h);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(x, y, fill, 1);
}

export function drawHud(ctx: Ctx, world: World): void {
  drawPlayerStatus(ctx, world);
  drawTargetStatus(ctx, world);
  if (world.stage.survival) {
    drawText(ctx, `WAVE ${world.director.survivalWave}`, VIEW_W / 2, 28, { color: '#2ff3ff', align: 'center' });
  } else if (world.hard) drawText(ctx, 'HARD', 38, 13, { color: '#ff9020' });
}

function drawPlayerStatus(ctx: Ctx, world: World): void {
  const { player, combo } = world;
  drawText(ctx, 'P1', 5, 5, { color: '#2ff3ff' });
  const ratio = player.hp / player.maxHp;
  const color = ratio > 0.3 ? '#ffe23a' : (world.frames >> 3) % 2 ? '#ff3040' : '#ff9020';
  drawBar(ctx, 15, 5, 80, 5, ratio, color);
  drawText(ctx, `x${player.lives}`, 99, 5);
  drawText(ctx, String(world.score).padStart(7, '0'), 5, 13, { color: '#ff2fa8' });
  if (player.weapon) {
    const def = WEAPONS[player.weapon.type];
    drawSprite(ctx, 'props', def.frame, 126, 26);
    for (let i = 0; i < def.dur; i++) {
      ctx.fillStyle = i < player.weapon.dur ? '#2ff3ff' : '#333';
      ctx.fillRect(140 + i * 4, 6, 3, 3);
    }
  }
  if (combo >= 2) {
    const comboColor = combo >= 10 ? '#ff2fa8' : combo >= 5 ? '#ffe23a' : '#fff';
    drawText(ctx, `${combo} HITS`, 5, 21, { color: comboColor, scale: 2 });
  }
}

/** ボス、または最後に殴った敵の体力 */
function drawTargetStatus(ctx: Ctx, world: World): void {
  const recent = world.targetT > 0 && world.target && !world.target.remove ? world.target : null;
  const foe = world.boss && !world.boss.remove ? world.boss : recent;
  if (!foe) return;
  const right = 280;
  const width = foe.isBoss ? 96 : 60;
  drawText(ctx, foe.name, right, 5, { color: foe.isBoss ? '#ff2fa8' : '#fff', align: 'right' });
  drawBar(ctx, right - width, 12, width, 4, foe.hp / foe.maxHp, foe.form > 1 ? '#c040ff' : '#ff3040', '#200');
  // 残っている形態の数
  for (let i = foe.form; i < foe.forms; i++) {
    ctx.fillStyle = '#c040ff';
    ctx.fillRect(right - i * 5, 19, 4, 3);
  }
}
