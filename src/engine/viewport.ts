// 320×180 の画面をビューポートに合わせて拡大し、縦持ちを検出する
const app = document.getElementById('app')!;
const screenEl = document.getElementById('screen')!;
const rotate = document.getElementById('rotate')!;

const BASE_W = 320;
const BASE_H = 180;

export const viewport = { scale: 2, portrait: false, rect: { x: 0, y: 0, w: 640, h: 360 } };

type Listener = (view: typeof viewport, orientationChanged: boolean) => void;
const listeners: Listener[] = [];
export const onViewportChange = (fn: Listener): void => void listeners.push(fn);

function layout(): void {
  const bounds = app.getBoundingClientRect();
  const w = bounds.width || window.innerWidth;
  const h = bounds.height || window.innerHeight;
  const portrait = h > w;

  // 整数倍を優先し、余白が大きくなりすぎるときだけ端数倍にする
  const fit = Math.min(w / BASE_W, h / BASE_H);
  let scale = Math.floor(fit);
  if (scale < 1 || ((scale * BASE_W) / w < 0.8 && (scale * BASE_H) / h < 0.8)) scale = fit;

  const sw = Math.round(BASE_W * scale);
  const sh = Math.round(BASE_H * scale);
  const x = Math.round((w - sw) / 2);
  const y = Math.round((h - sh) / 2);
  Object.assign(screenEl.style, { width: `${sw}px`, height: `${sh}px`, left: `${x}px`, top: `${y}px` });
  document.documentElement.style.setProperty('--u', `${scale}px`);
  viewport.scale = scale;
  viewport.rect = { x, y, w: sw, h: sh };

  const changed = portrait !== viewport.portrait;
  viewport.portrait = portrait;
  rotate.classList.toggle('hidden', !portrait);
  for (const fn of listeners) fn(viewport, changed);
}

export function initViewport(): void {
  // iOS は回転直後のサイズが不正確なので、少し待って測り直す
  const relayout = () => {
    layout();
    setTimeout(layout, 120);
    setTimeout(layout, 400);
  };
  window.addEventListener('resize', relayout);
  window.addEventListener('orientationchange', relayout);
  window.visualViewport?.addEventListener('resize', relayout);

  // ピンチズーム・スクロール・長押しメニューを止める
  const block = (e: Event) => e.preventDefault();
  for (const type of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick']) {
    document.addEventListener(type, block, { passive: false });
  }
  document.addEventListener(
    'touchmove',
    (e) => {
      if (e.touches.length > 1 || !(e.target as Element).closest('.scroll, input, textarea')) e.preventDefault();
    },
    { passive: false },
  );
  document.addEventListener('contextmenu', (e) => {
    if (!(e.target as Element).closest('textarea')) e.preventDefault();
  });
  layout();
}
