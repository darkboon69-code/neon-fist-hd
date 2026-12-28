import './styles.css';
import { audioStatus, initAudio } from './engine/audio/audio';
import { initInput, input, takePresses } from './engine/input';
import { beginFrame } from './engine/canvas';
import { perf, samplePerf } from './engine/perf';
import { applyControlStyle, loadSettings } from './engine/settings';
import { loadSprites, ps2Memory } from './engine/sprites';
import { initViewport, onViewportChange, viewport } from './engine/viewport';
import { VIEW_H, VIEW_W } from './game/config';
import { Game } from './game/game';
import { createEndingScene } from './game/scenes/ending';
import { createGarageScene } from './game/scenes/garage';
import { createResultScene } from './game/scenes/result';
import { createStageScene } from './game/scenes/stage';
import { createTitleScene } from './game/scenes/title';
import { loadBackgrounds } from './game/render/background';
import { loadTitleArt } from './game/render/titleArt';
import { clipPreview } from './game/render/clipPreview';
import { lookOf } from './game/render/looks';
import { tickBanner } from './game/ui/dom';

const game = new Game();
game.scenes = {
  title: createTitleScene(game),
  garage: createGarageScene(game),
  stage: createStageScene(game),
  result: createResultScene(game),
  ending: createEndingScene(game),
};

// 自動検証（scripts/verify-*.mjs・preview-clips.mjs）とデバッグ用
const debug = { __game: game, __input: input, __audio: audioStatus, __perf: perf, __look: lookOf };
Object.assign(window, debug, { __clips: clipPreview, __ps2: ps2Memory });

const STEP_MS = 1000 / 60;
const MAX_STEPS = 4;
let pending = 0;
let lastTime = 0;

/** 表示の更新頻度によらず、ゲームは 60fps 固定で進める */
function loop(now: number): void {
  requestAnimationFrame(loop);
  if (!lastTime) lastTime = now;
  if (game.sceneName === 'stage' && !game.scene?.busy) samplePerf(now - lastTime);
  pending += Math.min(100, now - lastTime);
  lastTime = now;
  const suspended = viewport.portrait || document.hidden;
  let steps = 0;
  while (pending >= STEP_MS && steps < MAX_STEPS) {
    pending -= STEP_MS;
    steps++;
    const presses = takePresses();
    if (!suspended && !game.scene?.busy) {
      game.scene?.update?.(presses);
      tickBanner();
    }
  }
  if (steps >= MAX_STEPS) pending = 0; // 処理が追いつかないときは溜めずに捨てる
  const ctx = beginFrame();
  if (game.scene?.busy) {
    ctx.fillStyle = '#04000e';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  } else game.scene?.render(ctx);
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
    await Promise.all([loadSprites(), loadBackgrounds(), loadTitleArt()]);
  } catch (e) {
    document.getElementById('ui')!.textContent = `読み込みエラー: ${(e as Error).message}`;
    return;
  }
  game.goto('title');
  requestAnimationFrame(loop);
}

void boot();
