import { playBgm } from '../../engine/audio/audio';
import { pictures } from '../../engine/sprites';
import { VIEW_H, VIEW_W } from '../config';
import type { StageNo } from '../data/stages';
import type { Game, ResultParams, Scene } from '../game';
import { at, button, clearUi, h, mount, row, u } from '../ui/dom';

export function createResultScene(game: Game): Scene<ResultParams> {
  function actions({ result, ending }: ResultParams): HTMLElement[] {
    const { stageId, hard } = result;
    const add = (label: string, onClick: () => void, primary = false) =>
      list.push(button(label, onClick, { sm: true, primary }));
    const list: HTMLElement[] = [];
    if (ending) {
      add('エンディングへ', () => game.goto('ending', ending), true);
      return list;
    }
    if (stageId === 'survival') add('もう一度', () => game.goto('stage', { id: 'survival' }), true);
    else if (result.cleared)
      add('次のステージへ', () => game.goto('stage', { id: (stageId + 1) as StageNo, hard }), true);
    else if (!result.retired) {
      const retry = () => {
        game.progress.runContinues++;
        game.progress.stats.continues++;
        game.goto('stage', { id: stageId, hard, startWave: result.waveIdx, cont: true });
      };
      add('コンティニュー', retry, true);
    }
    add('拠点へ', () => game.goto('garage'));
    add('タイトルへ', () => game.goto('title'));
    return list;
  }

  return {
    enter(params) {
      const { result, ev, achievements, saved } = params;
      clearUi();
      if (result.retired) playBgm('bgm_title');
      const survival = result.stageId === 'survival';
      const time = `${Math.floor(ev.sec / 60)}:${String(Math.floor(ev.sec % 60)).padStart(2, '0')}`;
      let title = 'GAME OVER';
      if (survival) title = 'SURVIVAL RESULT';
      else if (result.cleared) title = `STAGE ${result.stageId} CLEAR!`;
      else if (result.retired) title = 'RETIRE';
      const bonus = ev.clearBonus ? `（報酬 ${ev.clearBonus}）` : '';

      mount(
        h('div.panel', { style: { ...at(36, 12), width: u(248) } }, [
          h('h2', { text: title }),
          h('div', { style: { display: 'flex', gap: u(10), alignItems: 'center' } }, [
            h('div', { style: { textAlign: 'center' } }, [
              h('div.note', { text: survival ? 'WAVE' : 'RANK' }),
              h('div.rank', { text: survival ? String(result.survivalWave) : ev.rank }),
            ]),
            h('div', { style: { flex: 1 } }, [
              row('スコア', String(result.score)),
              row('タイム', time),
              row('撃破数 / 最大コンボ', `${result.kills} / ${result.maxCombo}`),
              survival
                ? row('最高ウェーブ', String(game.progress.survival.bestWave))
                : row('残HP', `${Math.round(result.hpRatio * 100)}%`),
              row('獲得クレジット', `+${ev.credits} CR${bonus}`),
            ]),
          ]),
          achievements.length
            ? h('div', {
                text: `★ 実績解除: ${achievements.map((a) => a.name).join('、')}`,
                style: { color: 'var(--neon-yellow)' },
              })
            : null,
          !result.cleared && !survival && !result.retired
            ? h('div.note', {
                text: 'コンティニュー: スコア0で倒されたウェーブから再開。クレジットは持ち帰り済み',
              })
            : null,
          h('div.note', {
            text: saved
              ? 'オートセーブしました'
              : 'オートセーブできませんでした。拠点の「セーブ」から書き出して控えてください',
          }),
          h('div.bar', { style: { marginTop: u(4) } }, actions(params)),
        ]),
      );
    },
    render(ctx) {
      ctx.drawImage(pictures.bg_title, 0, 0, VIEW_W, VIEW_H);
      ctx.fillStyle = 'rgba(4,0,16,0.6)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    },
  };
}
