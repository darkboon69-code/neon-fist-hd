import { playBgm } from '../../engine/audio/audio';
import { drawText } from '../../engine/text';
import { PORTRAIT_URL } from '../../assets/manifest';
import { pictures } from '../../engine/sprites';
import { VIEW_H, VIEW_W } from '../config';
import { STAGES, type StageNo } from '../data/stages';
import type { Game, Scene } from '../game';
import { isStageUnlocked } from '../progress';
import { at, button, clearUi, h, mount, row, u } from '../ui/dom';
import { openSaveMenu } from '../ui/saveMenu';
import { openSettingsMenu } from '../ui/settingsMenu';
import { openUpgradeMenu } from '../ui/upgradeMenu';

export function createGarageScene(game: Game): Scene {
  let selected: StageNo = 1;
  let hard = false;

  function draw(): void {
    clearUi();
    const { progress } = game;
    const { upgrades } = progress;
    const best = progress.best[selected];
    const style = { position: 'absolute', ...at(8, 30), height: u(140), width: 'auto' };
    if (PORTRAIT_URL) mount(h('img', { src: PORTRAIT_URL, alt: '', style }));

    const stageButtons = ([1, 2, 3] as const).map((n) => {
      const unlocked = isStageUnlocked(progress, n);
      const select = () => {
        selected = n;
        draw();
      };
      return button(unlocked ? `STAGE ${n}` : `🔒 ${n}`, select, { sm: true, disabled: !unlocked, on: selected === n });
    });

    const cleared = progress.flags.flag_game_clear;
    const toggleHard = () => {
      hard = !hard;
      draw();
    };
    const hardButton = cleared
      ? button(hard ? 'HARD 報酬x1.5' : '難易度 NORMAL', toggleHard, { sm: true, on: hard })
      : null;
    const goButton = button('▶ 出撃', () => game.goto('stage', { id: selected, hard }), { sm: true, primary: true });

    const inline = { position: 'static' };
    mount(
      h('div.panel', { style: { ...at(112, 20), width: u(200) } }, [
        h('h2', { text: 'GARAGE / 拠点' }),
        row('所持クレジット', `${progress.credits} CR`),
        row('強化', `HP Lv${upgrades.hp + 1} / 攻 Lv${upgrades.atk + 1} / 必 Lv${upgrades.sp + 1}`),
        h('div.menu', { style: { ...inline, marginTop: u(3) } }, [
          h('div.grid3', {}, stageButtons),
          row(STAGES[selected].title, best ? `最高 ${best.rank} / ${best.score}` : '未クリア'),
          h(cleared ? 'div.grid2' : 'div.menu', { style: inline }, [hardButton, goButton]),
          h('div.grid2', {}, [
            button('強化・図鑑', () => openUpgradeMenu(game, draw), { sm: true }),
            button('セーブ', () => openSaveMenu(game, true), { sm: true }),
            button('設定', openSettingsMenu, { sm: true }),
            button('タイトルへ', () => game.goto('title'), { sm: true }),
          ]),
        ]),
      ]),
    );
  }

  return {
    enter() {
      playBgm('bgm_title');
      const { progress } = game;
      selected = ([3, 2, 1] as const).find((n) => isStageUnlocked(progress, n))!;
      if (!progress.flags.flag_game_clear) hard = false;
      draw();
    },
    render(ctx) {
      ctx.drawImage(pictures.bg_title, 0, 0, VIEW_W, VIEW_H);
      ctx.fillStyle = 'rgba(4,0,16,0.72)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      drawText(ctx, 'SELECT STAGE', 112, 10, { color: '#2ff3ff' });
    },
  };
}
