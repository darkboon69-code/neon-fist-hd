import { playBgm } from '../../engine/audio/audio';
import { VIEW_H, VIEW_W } from '../config';
import type { Game, Scene } from '../game';
import type { EndingId } from '../progress';
import { drawBackground } from '../render/background';
import { at, button, clearUi, h, mount, u } from '../ui/dom';

const STORY: Record<EndingId, string[]> = {
  normal: [
    '総帥が膝をつき、屋上に朝の風が抜けた。',
    '紅蓮街のネオンが、ひとつずつ消えていく。',
    '男は拳をほどき、何も言わずに階段を降りた。',
    'だが、街の奥ではまだ誰かが笑っている――。',
  ],
  secret: [
    '倒れた総帥の懐から、一枚の古い写真が落ちた。',
    '若い日の総帥と、肩を組んで笑う自分。',
    '「……お前が止めに来るのを、待っていた」',
    '男は写真を拾い、総帥に手を差し出した。',
    '紅蓮街に、本当の夜明けが来る。',
  ],
};
/** 1 行ずつ現れる間隔 */
const LINE_FRAMES = 80;

export function createEndingScene(game: Game): Scene<EndingId> {
  let t = 0;
  let lines: HTMLElement[] = [];
  return {
    enter(id) {
      playBgm('bgm_title');
      t = 0;
      clearUi();
      lines = STORY[id].map((text) => h('div', { text, style: { opacity: 0, transition: 'opacity 0.8s' } }));
      const storyStyle = {
        position: 'absolute',
        ...at(20, 22),
        width: u(280),
        lineHeight: 2.1,
        fontWeight: 700,
        fontSize: '1.15em',
        textShadow: '0 1px 3px #000',
      };
      mount(h('div', { style: storyStyle }, lines));
      const hint = id === 'secret' ? '' : ' ヒント: ノーコンティニュー、または2ステージ以上で S ランクを取ると……';
      mount(
        h('div.panel', { style: { ...at(20, 118), width: u(280) } }, [
          h('h2', { text: id === 'secret' ? 'SECRET END — 真の決着' : 'NORMAL END' }),
          h('div.note', { text: `サバイバルモードと HARD 難易度が解放されました。${hint}` }),
          h('div.bar', { style: { marginTop: u(3) } }, [
            button('拠点へ', () => game.goto('garage'), { sm: true, primary: true }),
            button('タイトルへ', () => game.goto('title'), { sm: true }),
          ]),
        ]),
      );
    },
    update() {
      const line = lines[Math.floor(t / LINE_FRAMES)];
      if (line && t % LINE_FRAMES === 20) line.style.opacity = '1';
      t++;
    },
    render(ctx) {
      drawBackground(ctx, 'rooftop', 300 + t * 0.15, 0, t);
      ctx.fillStyle = 'rgba(10,0,20,0.55)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      // 夜明けの光が少しずつ差す
      ctx.fillStyle = `rgba(255,150,90,${Math.min(0.28, t / 1600)})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    },
  };
}
