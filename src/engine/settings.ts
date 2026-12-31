// 端末ごとの設定（音量・操作配置）。セーブデータとは別のキーに保存する。
import { mergeDefaults } from './merge';

const STORAGE_KEY = 'neon_fist_meta';

const DEFAULTS = {
  schemaVersion: 2,
  bgm: 0.6,
  se: 0.8,
  voice: 0.8,
  muted: false,
  padMode: 'floating',
  padX: 96,
  padY: 84,
  btnX: 0,
  btnY: 0,
  alpha: 0.55,
  /** standard: 960×540 / high: 1280×720 / max: 1920×1080 */
  quality: 'max',
};

export type RangeSetting = 'bgm' | 'se' | 'voice' | 'padX' | 'padY' | 'btnX' | 'btnY' | 'alpha';

const RANGES: Record<RangeSetting, [number, number]> = {
  bgm: [0, 1],
  se: [0, 1],
  voice: [0, 1],
  padX: [64, 220],
  padY: [64, 180],
  btnX: [0, 120],
  btnY: [0, 80],
  alpha: [0.15, 1],
};

export const settings = { ...DEFAULTS };

export function loadSettings(): void {
  let stored: unknown = null;
  try {
    stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
  } catch {
    // 読めないときは既定値で続行する
  }
  Object.assign(settings, mergeDefaults(DEFAULTS, stored));
  // 「最高」ができる前の設定は、一度だけ「最高」に上げる。その後に選んだ画質はそのまま使う
  if (settings.schemaVersion < DEFAULTS.schemaVersion) {
    settings.schemaVersion = DEFAULTS.schemaVersion;
    settings.quality = DEFAULTS.quality;
  }
  for (const [key, [min, max]] of Object.entries(RANGES) as [RangeSetting, [number, number]][]) {
    settings[key] = Math.min(max, Math.max(min, settings[key]));
  }
  if (settings.padMode !== 'fixed') settings.padMode = 'floating';
  if (!['standard', 'high'].includes(settings.quality)) settings.quality = 'max';
}

export function saveSettings(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // プライベートモードなどで保存できなくても遊べるようにする
  }
}

/** 操作ボタンの配置と濃さを CSS 変数に反映する */
export function applyControlStyle(): void {
  const style = document.documentElement.style;
  style.setProperty('--ctl-alpha', String(settings.alpha));
  for (const key of ['padX', 'padY', 'btnX', 'btnY'] as const) style.setProperty(`--${key}`, `${settings[key]}px`);
}
