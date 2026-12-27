// localStorage と JSON によるセーブ・ロード。キーと形式は現行版と互換。
import { mergeDefaults } from '../engine/merge';
import { CODEX } from './data/enemies';
import { isRank, newProgress, SCHEMA_VERSION, type Progress } from './progress';

export const AUTO_KEY = 'neon_fist_save_auto';
export const slotKey = (n: 1 | 2 | 3): string => `neon_fist_save_slot_${n}`;
const ALL_KEYS = [AUTO_KEY, slotKey(1), slotKey(2), slotKey(3)];
const MAX_UPGRADE = 4;

type Raw = Record<string, unknown>;
/** 旧バージョンから 1 つ上へ変換する関数。SCHEMA_VERSION を上げたらここに追加する */
const MIGRATIONS: Record<number, (data: Raw) => Raw> = {};

const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null;

/** 許可したキーの記録だけを取り込む */
function pickRecords<T extends object>(
  input: unknown,
  keys: readonly (string | number)[],
  defaults: T,
): Record<string, T> {
  const out: Record<string, T> = {};
  if (!isObject(input)) return out;
  for (const key of keys) if (isObject(input[key])) out[key] = mergeDefaults(defaults, input[key]);
  return out;
}

/** 外部から来たデータを検査し、安全な進行データにする */
function sanitize(input: unknown): Progress {
  if (!isObject(input) || !Number.isInteger(input.schemaVersion)) throw new Error('セーブデータの形式ではありません');
  let raw = input;
  if ((raw.schemaVersion as number) > SCHEMA_VERSION) {
    throw new Error('新しいバージョンのセーブデータです。ゲームを更新してください');
  }
  while ((raw.schemaVersion as number) < SCHEMA_VERSION) {
    const migrate = MIGRATIONS[raw.schemaVersion as number];
    if (!migrate) throw new Error('対応していないバージョンのセーブデータです');
    raw = migrate(raw);
  }

  const p = mergeDefaults(newProgress(), raw);
  p.credits = Math.floor(p.credits);
  for (const id of ['hp', 'atk', 'sp'] as const) p.upgrades[id] = Math.min(MAX_UPGRADE, Math.floor(p.upgrades[id]));
  p.best = pickRecords(raw.best, [1, 2, 3], { score: 0, rank: 'C' as const });
  for (const best of Object.values(p.best)) if (!isRank(best.rank)) best.rank = 'C';
  const codexIds = CODEX.map((e) => e.id);
  p.codex = pickRecords(raw.codex, codexIds, { seen: false, kills: 0 });
  p.achievements = {};
  for (const [id, done] of Object.entries(raw.achievements || {})) {
    if (done === true && /^[a-zA-Z]{1,12}$/.test(id)) p.achievements[id] = true;
  }
  return p;
}

export function writeSave(key: string, progress: Progress): boolean {
  try {
    localStorage.setItem(key, JSON.stringify({ ...progress, schemaVersion: SCHEMA_VERSION, savedAt: Date.now() }));
    return true;
  } catch {
    return false;
  }
}

export interface LoadedSave {
  data?: Progress;
  error?: string;
}

/** 空きスロットは null、壊れたデータは error を返す */
export function readSave(key: string): LoadedSave | null {
  let text: string | null;
  try {
    text = localStorage.getItem(key);
  } catch {
    return null;
  }
  if (!text) return null;
  try {
    return { data: sanitize(JSON.parse(text)) };
  } catch (e) {
    return { error: e instanceof SyntaxError ? 'データが壊れています' : (e as Error).message };
  }
}

export const autoSave = (progress: Progress): boolean => writeSave(AUTO_KEY, progress);

/** 読み込めるセーブを新しい順に返す */
export const loadableSaves = (): Progress[] =>
  ALL_KEYS.map((key) => readSave(key)?.data)
    .filter((p) => p !== undefined)
    .sort((a, b) => b.savedAt - a.savedAt);

export const exportSave = (progress: Progress): string => JSON.stringify({ ...progress, savedAt: Date.now() });

export function importSave(text: string): Progress {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('JSON として読み取れません');
  }
  return sanitize(raw);
}
