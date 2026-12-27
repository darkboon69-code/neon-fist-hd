import { playBgm } from '../../engine/audio/audio';
import { drawNeonLogo, drawText } from '../../engine/text';
import { pictures } from '../../engine/sprites';
import { VIEW_H, VIEW_W } from '../config';
import type { Game, Scene } from '../game';
import { newProgress } from '../progress';
import { AUTO_KEY, loadableSaves, readSave } from '../save';
import { at, button, clearUi, confirmDialog, h, isModalOpen, mount, u } from '../ui/dom';
import { openSaveMenu } from '../ui/saveMenu';
import { openSettingsMenu } from '../ui/settingsMenu';

export function createTitleScene(game: Game): Scene {
  let t = 0;
  const newGame = () => {
    game.progress = newProgress();
    game.goto('garage');
  };
  const confirmNewGame = () => {
    if (!readSave(AUTO_KEY)?.data) newGame();
    else {
      confirmDialog(
        '最初から始めますか？ 次のステージクリアでオートセーブが上書きされます（手動スロットは残ります）。',
        '始める',
        newGame,
      );
    }
  };

  return {
    enter() {
      t = 0;
      playBgm('bgm_title');
      clearUi();
      const saves = loadableSaves();
      const hasSave = saves.length > 0;
      const survivor = [game.progress, ...saves].find((p) => p.flags.flag_survival_unlock);
      const startSurvival = () => {
        if (!survivor) return;
        game.progress = survivor;
        game.goto('stage', { id: 'survival' });
      };
      mount(
        h('div.menu', { style: { ...at(16, 98), width: u(158) } }, [
          h('div.grid2', {}, [
            button('はじめから', confirmNewGame, { sm: true, primary: !hasSave }),
            button('つづきから', () => openSaveMenu(game, false), { sm: true, primary: hasSave, disabled: !hasSave }),
            button(survivor ? 'サバイバル' : '🔒 ???', startSurvival, { sm: true, disabled: !survivor }),
            button('データ管理', () => openSaveMenu(game, false), { sm: true }),
            button('設定', openSettingsMenu, { sm: true }),
          ]),
        ]),
      );
    },
    update(presses) {
      t++;
      if (isModalOpen() || !(presses.start || presses.atk)) return;
      if (loadableSaves().length > 0) openSaveMenu(game, false);
      else newGame();
    },
    render(ctx) {
      ctx.drawImage(pictures.bg_title, 0, 0, VIEW_W, VIEW_H);
      const shade = ctx.createLinearGradient(0, 0, 180, 0);
      shade.addColorStop(0, 'rgba(5,0,20,0.85)');
      shade.addColorStop(1, 'rgba(5,0,20,0)');
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, 180, VIEW_H);
      // 切れかけのネオン管のように、ときどきちらつく
      const flicker = t % 210 < 26 && (t >> 1) % 3 === 0 ? 0.25 : 1;
      drawNeonLogo(ctx, 'NEON', 21, 18, 27, '#ff2fa8', flicker);
      drawNeonLogo(ctx, 'FIST', 21, 51, 27, '#2ff3ff');
      drawText(ctx, '紅蓮街 HD', 19, 84, { color: '#ffe23a', scale: 1.3 });
      drawText(ctx, '(C) 2026', 316, 172, { color: '#888', align: 'right' });
    },
  };
}
