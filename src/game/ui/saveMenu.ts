import type { Game } from '../game';
import type { Progress } from '../progress';
import { AUTO_KEY, exportSave, importSave, readSave, slotKey, writeSave } from '../save';
import { button, confirmDialog, h, listItem, note, openModal, u } from './dom';

function summarize(p: Progress): string {
  const d = new Date(p.savedAt);
  const when = p.savedAt
    ? `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`
    : '日時不明';
  const cleared = ([3, 2, 1] as const).find((n) => p.best[n]);
  const { hp, atk, sp } = p.upgrades;
  const where = cleared ? `Stage ${cleared} クリア` : 'Stage 1 挑戦中';
  return `${when}　${where}　${p.credits} CR　HP${hp + 1}/攻${atk + 1}/必${sp + 1}`;
}

/** canSave が false のとき（タイトル画面）はロードと読み込みだけを出す */
export function openSaveMenu(game: Game, canSave: boolean): void {
  let message = '';
  let isError = false;
  let json = '';
  const start = (progress: Progress) => {
    game.progress = progress;
    game.goto('garage');
  };

  openModal(canSave ? 'セーブ / ロード' : 'つづきから / データ管理', (body, redraw) => {
    const say = (text: string, error = false) => {
      message = text;
      isError = error;
      redraw();
    };
    if (message) body.append(note(message, isError));

    const slots = [
      { key: AUTO_KEY, label: 'オート', manual: false },
      { key: slotKey(1), label: 'スロット1', manual: true },
      { key: slotKey(2), label: 'スロット2', manual: true },
      { key: slotKey(3), label: 'スロット3', manual: true },
    ];
    for (const { key, label, manual } of slots) {
      const saved = readSave(key);
      const data = saved?.data;
      const actions: HTMLElement[] = [];
      if (canSave && manual) {
        const save = () => {
          if (writeSave(key, game.progress)) say(`${label}にセーブしました`);
          else {
            say(
              '保存できませんでした。ブラウザの設定（プライベートモード等）を確認するか、下の「書き出す」で控えてください',
              true,
            );
          }
        };
        const onSave = () => (saved ? confirmDialog(`${label}に上書きしますか？`, '上書き', save) : save());
        actions.push(button('セーブ', onSave, { sm: true }));
      }
      const onLoad = () => {
        if (!data) return;
        if (!canSave) start(data);
        else {
          const text = `${label}をロードしますか？ 今の進行のうち未保存の分は失われます。`;
          confirmDialog(text, 'ロード', () => start(data));
        }
      };
      actions.push(button('ロード', onLoad, { sm: true, primary: true, disabled: !data }));
      const status = saved?.error ? note(saved.error, true) : note(data ? summarize(data) : '（空）');
      body.append(listItem([h('b', { text: label }), status], ...actions));
    }

    body.append(h('h2', { text: 'バックアップ（JSON）', style: { marginTop: u(6) } }));
    const area = h('textarea', {
      id: 'save-json',
      placeholder: 'ここにセーブデータを貼り付けて「読み込む」',
      spellcheck: 'false',
      oninput: () => (json = area.value),
    });
    area.value = json;
    const file = h('input', {
      type: 'file',
      accept: '.json,application/json',
      style: { display: 'none' },
      onchange: async () => {
        if (!file.files?.[0]) return;
        json = await file.files[0].text();
        say('ファイルを読みました。「読み込む」で反映します');
      },
    });

    const copyOut = () => {
      json = area.value = exportSave(game.progress);
      const copied = () => say('コピーしました。メモなどに貼って保管してください');
      const manual = () => {
        say('下の欄に書き出しました。全選択してコピーしてください');
        (document.getElementById('save-json') as HTMLTextAreaElement | null)?.select();
      };
      if (navigator.clipboard) navigator.clipboard.writeText(json).then(copied, manual);
      else manual();
    };
    const download = () => {
      const url = URL.createObjectURL(new Blob([exportSave(game.progress)], { type: 'application/json' }));
      h('a', { href: url, download: 'neon_fist_save.json' }).click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      say('ダウンロードを開始しました。始まらない環境では「書き出す」を使ってください');
    };
    const load = () => {
      let data: Progress;
      try {
        data = importSave(json);
      } catch (e) {
        say((e as Error).message, true);
        return;
      }
      confirmDialog(`このデータで始めますか？（${summarize(data)}）`, '始める', () => start(data));
    };
    const bar = h('div.bar', {}, [
      canSave ? button('書き出す', copyOut, { sm: true }) : null,
      canSave ? button('.json 保存', download, { sm: true }) : null,
      button('ファイル選択', () => file.click(), { sm: true }),
      button('読み込む', load, { sm: true, primary: true }),
    ]);
    body.append(area, file, bar);
  });
}
