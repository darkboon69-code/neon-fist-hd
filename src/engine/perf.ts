// フレーム間隔を見て、処理が追いつかないときに演出の量を段階的に減らす
export const MAX_LEVEL = 3;
/** これより遅い状態が続いたら 1 段下げる（60fps は 16.7ms） */
const SLOW_MS = 21;
const WINDOW_FRAMES = 90;
/** 最後まで減らしてもこの割合より速くならなければ、負荷が原因ではないとみなす */
const IMPROVED = 0.85;

/** 3: すべて / 2: 画質「最高」を「高画質」に下げ、粒子を半減 / 1: 反射・残像・ズームも省く / 0: 解像度も下げる */
export const perf = { level: MAX_LEVEL, frameMs: 1000 / 60 };

let total = 0;
let count = 0;
/** 減らし始める前のフレーム間隔 */
let before = 0;
/** iPhone の低電力モードなど、端末側が 30fps に制限しているとき true */
let capped = false;

/** ステージ開始時に呼ぶ。下げた段階は、次のステージで改めて判断する */
export function resetPerf(): void {
  perf.level = MAX_LEVEL;
  total = count = before = 0;
}

export function samplePerf(ms: number): void {
  if (ms <= 0 || ms > 200) return; // 復帰直後などの飛びは数えない
  total += ms;
  if (++count < WINDOW_FRAMES) return;
  perf.frameMs = total / count;
  total = count = 0;
  if (capped || perf.frameMs <= SLOW_MS) return;
  if (perf.level === MAX_LEVEL) before = perf.frameMs;
  if (perf.level > 0) perf.level--;
  else if (perf.frameMs > before * IMPROVED) {
    capped = true;
    perf.level = MAX_LEVEL;
  }
}
