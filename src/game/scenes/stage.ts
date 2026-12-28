import { duckBgm, playBgm } from '../../engine/audio/audio';
import { input, resetInput, showAwakeButton } from '../../engine/input';
import { resetPerf } from '../../engine/perf';
import { VIEW_H, VIEW_W } from '../config';
import { STAGES, SURVIVAL } from '../data/stages';
import type { Game, Scene, StageParams } from '../game';
import { applyResult, evaluate } from '../progress';
import { autoSave } from '../save';
import { at, button, clearUi, confirmDialog, h, hideBanner, isModalOpen, mount, showBanner, u } from '../ui/dom';
import { openSettingsMenu } from '../ui/settingsMenu';
import { World, type StageResult } from '../world';
import { prepareBackground } from '../render/background';
import { Vfx } from '../render/vfx';
import { renderWorld } from '../render/worldRenderer';

const controls = document.getElementById('controls')!;
const pauseButton = document.getElementById('btn-pause')!;

function showControls(visible: boolean): void {
  controls.classList.toggle('hidden', !visible);
  pauseButton.classList.toggle('hidden', !visible);
}

export interface StageScene extends Scene<StageParams> {
  readonly world: World | null;
}

export function createStageScene(game: Game): StageScene {
  let world: World | null = null;
  let vfx = new Vfx();
  let paused = false;

  function finish(result: StageResult): void {
    const ev = evaluate(result);
    const applied = applyResult(game.progress, result, ev);
    const saved = autoSave(game.progress);
    game.goto('result', { result, ev, ...applied, saved });
  }

  function setPaused(on: boolean): void {
    if (!world) return;
    paused = on;
    duckBgm(on);
    resetInput();
    clearUi();
    showControls(!on);
    if (!on) return;
    const retire = () =>
      confirmDialog('リタイアしますか？ 獲得済みのクレジットは持ち帰れます。', 'リタイア', () => world?.retire());
    mount(
      h('div.panel', { style: { ...at(90, 34), width: u(140) } }, [
        h('h2', { text: 'PAUSE' }),
        h('div.menu', { style: { position: 'static' } }, [
          button('▶ 再開', () => setPaused(false), { primary: true }),
          button('設定', openSettingsMenu),
          button('リタイア（拠点へ）', retire),
        ]),
      ]),
    );
  }

  return {
    enter(params) {
      if (params.id === 1 && !params.cont) game.progress.runContinues = 0;
      clearUi();
      hideBanner();
      paused = false;
      const stage = params.id === 'survival' ? SURVIVAL : STAGES[params.id];
      world = new World(
        stage,
        game.progress,
        { onFinish: finish, banner: showBanner },
        { ...params, classic: game.classicRules },
      );
      vfx = new Vfx();
      resetPerf();
      prepareBackground(stage.bg);
      playBgm(stage.bgm);
      resetInput();
      showAwakeButton(false);
      input.enabled = true;
      showControls(true);
      pauseButton.onclick = (e) => {
        e.stopPropagation();
        setPaused(!paused);
      };
    },
    exit() {
      duckBgm(false);
      input.enabled = false;
      showControls(false);
      pauseButton.onclick = null;
      hideBanner();
      world = null;
    },
    autoPause() {
      if (world && !paused) setPaused(true);
    },
    update(presses) {
      if (presses.pause && !isModalOpen()) setPaused(!paused);
      if (paused || !world) return;
      const current = world;
      current.update(input, presses);
      vfx.update(current);
      showAwakeButton(current.player.canAwaken);
    },
    render(ctx) {
      if (!world) return;
      renderWorld(ctx, world, vfx);
      if (paused) {
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      }
    },
    get world() {
      return world;
    },
  };
}
