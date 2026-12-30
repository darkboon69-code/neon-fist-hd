import { drawSprite } from '../../engine/sprites';
import { drawText } from '../../engine/text';
import { CHAR_SIZE, AURA, AWAKEN, VIEW_W, WEAPONS } from '../config';
import type { World } from '../world';

type Ctx = CanvasRenderingContext2D;

const SLANT = 2.4;

function slantedBox(g: Ctx, x: number, y: number, w: number, h: number): void {
  g.beginPath();
  g.moveTo(x + SLANT, y);
  g.lineTo(x + w + SLANT, y);
  g.lineTo(x + w, y + h);
  g.lineTo(x, y + h);
  g.closePath();
}

function drawBar(
  g: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  ratio: number,
  [light, dark]: [string, string],
): void {
  slantedBox(g, x, y, w, h);
  g.fillStyle = 'rgba(12,2,26,0.85)';
  g.fill();
  if (ratio > 0) {
    const grad = g.createLinearGradient(0, y, 0, y + h);
    grad.addColorStop(0, '#fff');
    grad.addColorStop(0.25, light);
    grad.addColorStop(1, dark);
    slantedBox(g, x, y, w * Math.min(1, ratio), h);
    g.fillStyle = grad;
    g.fill();
  }
  slantedBox(g, x, y, w, h);
  g.lineWidth = 0.7;
  g.strokeStyle = 'rgba(255,255,255,0.75)';
  g.stroke();
}

export function drawHud(g: Ctx, world: World, comboPop: number): void {
  drawPlayerStatus(g, world, comboPop);
  drawTargetStatus(g, world);
  if (world.stage.survival) {
    drawText(g, `WAVE ${world.director.survivalWave}`, VIEW_W / 2, 7, {
      color: '#2ff3ff',
      align: 'center',
      scale: 1.4,
    });
  } else if (world.hard) drawText(g, 'HARD', 46, 19, { color: '#ff9020' });
}

function drawPlayerStatus(g: Ctx, world: World, comboPop: number): void {
  const { player, combo } = world;
  drawText(g, 'P1', 5, 5, { color: '#2ff3ff' });
  const ratio = player.hp / player.maxHp;
  const low: [string, string] = (world.frames >> 3) % 2 ? ['#ff5060', '#a00020'] : ['#ffb040', '#c04010'];
  drawBar(g, 16, 4.5, 80, 6, ratio, ratio > 0.3 ? ['#ffe86a', '#f08a1a'] : low);
  drawText(g, `x${player.lives}`, 102, 5);
  drawAura(g, world);
  drawText(g, String(world.score).padStart(7, '0'), 5, 19, { color: '#ff7fcb' });
  if (player.weapon) {
    const def = WEAPONS[player.weapon.type];
    drawSprite(g, 'props', def.frame, 128, 26);
    for (let i = 0; i < def.dur; i++) {
      g.fillStyle = i < player.weapon.dur ? '#2ff3ff' : '#333';
      g.fillRect(142 + i * 4, 6, 3, 3);
    }
  }
  if (combo >= 2) {
    const color = combo >= 10 ? '#ff4fb8' : combo >= 5 ? '#ffe23a' : '#fff';
    const scale = 3 * (1 + comboPop * 0.35);
    drawText(g, String(combo), 6, 29, { color, scale });
    const width = g.measureText(String(combo)).width;
    drawText(g, 'HITS', 9 + width, 29 + scale * 5 - 7, { color, scale: 1.4 });
  }
}

/** 闘気ゲージ。覚醒中は残り時間を示す */
function drawAura(g: Ctx, world: World): void {
  const { player } = world;
  const blink = (world.frames >> 3) % 2 === 0;
  if (player.awakened) {
    drawBar(g, 16, 12.5, 80, 3.6, player.awakeT / AWAKEN.frames, ['#ffd04a', '#ff3a1a']);
    drawText(g, '覚醒', 102, 12, { color: blink ? '#ffd04a' : '#ff7a3a' });
    return;
  }
  const ready = player.canAwaken;
  drawBar(g, 16, 12.5, 80, 3.6, player.aura / AURA.max, ready && blink ? ['#fff', '#ffb43a'] : ['#ff8a5a', '#c01030']);
  if (ready) drawText(g, '覚醒 OK!', 102, 12, { color: blink ? '#fff' : '#ff7a3a' });
}

/** ボスの絵のおよその背の高さ */
const BOSS_TALL = 88 * CHAR_SIZE;
/** ボス、または最後に殴った敵の体力 */
function drawTargetStatus(g: Ctx, world: World): void {
  const recent = world.targetT > 0 && world.target && !world.target.remove ? world.target : null;
  const foe = world.boss && !world.boss.remove ? world.boss : recent;
  if (!foe) return;
  const right = 280;
  const width = foe.isBoss ? 104 : 62;
  // 奥に立つ大きなボスの顔に重なる間は、薄くする
  const x = foe.x - world.camX;
  const covering = foe.isBoss && foe.z - foe.y - BOSS_TALL < 19 && x > right - width - 12 && x < right + 12;
  g.save();
  if (covering) g.globalAlpha = 0.35;
  drawText(g, foe.name, right, 4, { color: foe.isBoss ? '#ff7fcb' : '#fff', align: 'right' });
  drawBar(
    g,
    right - width,
    11.5,
    width,
    5,
    foe.hp / foe.maxHp,
    foe.form > 1 ? ['#e080ff', '#7010c0'] : ['#ff6070', '#b00828'],
  );
  // 残っている形態の数
  for (let i = foe.form; i < foe.forms; i++) {
    g.fillStyle = '#c040ff';
    g.fillRect(right - i * 6, 18.5, 5, 2.5);
  }
  g.restore();
}
