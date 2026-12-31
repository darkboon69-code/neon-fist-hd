import { applyVolumes, hasVoiceFiles, playSe } from '../../engine/audio/audio';
import { applyControlStyle, saveSettings, settings, type RangeSetting } from '../../engine/settings';
import { button, h, note, openModal } from './dom';

const QUALITIES = [
  ['standard', '標準'],
  ['high', '高画質'],
  ['max', '最高'],
] as const;

function commit(): void {
  applyVolumes();
  applyControlStyle();
  saveSettings();
}

function slider(
  label: string,
  key: RangeSetting,
  min: number,
  max: number,
  step: number,
  onChange?: () => void,
): HTMLElement {
  const range = h('input', {
    type: 'range',
    id: `set-${key}`,
    min,
    max,
    step,
    value: settings[key],
    'aria-label': label,
    oninput: () => {
      settings[key] = Number(range.value);
      commit();
    },
    onchange: onChange ?? (() => {}),
  });
  return h('label.slider', {}, [h('span', { text: label }), range]);
}

export function openSettingsMenu(): void {
  openModal('設定', (body, redraw) => {
    const toggleSound = () => {
      settings.muted = !settings.muted;
      commit();
      redraw();
    };
    const togglePad = () => {
      settings.padMode = settings.padMode === 'fixed' ? 'floating' : 'fixed';
      commit();
      redraw();
    };
    const quality = QUALITIES.findIndex(([id]) => id === settings.quality);
    const toggleQuality = () => {
      settings.quality = QUALITIES[(quality + 1) % QUALITIES.length][0];
      commit();
      redraw();
    };
    body.append(
      h('div.bar', {}, [
        button(`サウンド: ${settings.muted ? 'OFF' : 'ON'}`, toggleSound, { sm: true }),
        button(`パッド: ${settings.padMode === 'fixed' ? '固定' : 'フローティング'}`, togglePad, { sm: true }),
        button(`画質: ${QUALITIES[quality][1]}`, toggleQuality, { sm: true }),
      ]),
      slider('SE 音量', 'se', 0, 1, 0.05, () => playSe('hit')),
      slider('BGM 音量', 'bgm', 0, 1, 0.05),
      slider(hasVoiceFiles ? 'ボイス音量' : 'ボイス音量（音源なし）', 'voice', 0, 1, 0.05),
      note('音が出ないときは、iPhone の消音モード（マナーモード）と音量を確認してください'),
      slider('操作の濃さ', 'alpha', 0.15, 1, 0.05),
      slider('パッド 左右', 'padX', 64, 220, 2),
      slider('パッド 高さ', 'padY', 64, 180, 2),
      slider('ボタン 左右', 'btnX', 0, 120, 2),
      slider('ボタン 高さ', 'btnY', 0, 80, 2),
      note('位置はステージ中の表示に反映されます。右のボタン類は画面端から内側へ動きます'),
    );
  });
}
