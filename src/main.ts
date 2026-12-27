import './styles.css';
import { audioStatus, initAudio } from './engine/audio/audio';
import { initInput, input, takePresses } from './engine/input';
import { applyControlStyle, loadSettings } from './engine/settings';
import { loadSprites } from './engine/sprites';
import { initViewport, onViewportChange, viewport } from './engine/viewport';
import { VIEW_H, VIEW_W } from './game/config';
import { Game } from './game/game';
import { createEndingScene } from './game/scenes/ending';
import { createGarageScene } from './game/scenes/garage';
import { createResultScene } from './game/scenes/result';
import { createStageScene } from './game/scenes/stage';
import { createTitleScene } from './game/scenes/title';
import { tickBanner } from './game/ui/dom';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ctx = canvas.getContext('2d', { alpha: false })!;
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const game = new Game();
game.scenes = {
  title: createTitleScene(game),
  garage: createGarageScene(game),
  stage: createStageScene(game),
  result: createResultScene(game),
  ending: createEndingScene(game),
};

// 自動検証（scripts/verify-parity.mjs）とデバッグ用
Object.assign(window, { __game: game, __input: input, __audio: audioStatus });

const STEP_MS = 1000 / 60;
const MAX_STEPS = 4;
let pending = 0;
let lastTime = 0;

/** 表示の更新頻度によらず、ゲームは 60fps 固定で進める */
function loop(now: number): void {
  requestAnimationFrame(loop);
  if (!lastTime) lastTime = now;
  pending += Math.min(100, now - lastTime);
  lastTime = now;
  const suspended = viewport.portrait || document.hidden;
  let steps = 0;
  while (pending >= STEP_MS && steps < MAX_STEPS) {
    pending -= STEP_MS;
    steps++;
    const presses = takePresses();
    if (!suspended) {
      game.scene?.update?.(presses);
      tickBanner();
    }
  }
  if (steps >= MAX_STEPS) pending = 0; // 処理が追いつかないときは溜めずに捨てる
  ctx.imageSmoothingEnabled = false;
  game.scene?.render(ctx);
}

async function boot(): Promise<void> {
  loadSettings();
  applyControlStyle();
  initViewport();
  initInput();
  initAudio();
  const autoPause = () => game.scene?.autoPause?.();
  onViewportChange((view, changed) => {
    if (changed && view.portrait) autoPause();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) autoPause();
  });
  try {
    await loadSprites();
  } catch (e) {
    document.getElementById('ui')!.textContent = `読み込みエラー: ${(e as Error).message}`;
    return;
  }
  game.goto('title');
  requestAnimationFrame(loop);
}

void boot();
