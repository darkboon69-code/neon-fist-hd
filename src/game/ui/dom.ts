// 画面に重ねる DOM UI の部品
import { playSe } from '../../engine/audio/audio';

const uiRoot = document.getElementById('ui')!;
const bannerEl = document.getElementById('banner')!;

type Child = Node | string | null | undefined;
type Attrs = {
  style?: Record<string, string | number>;
  text?: string;
} & Record<string, unknown>;

/** 要素を作る。selector は 'button.mbtn.primary' の形。on〜 はイベント、text は文字列として入る */
export function h<K extends keyof HTMLElementTagNameMap>(
  selector: K | `${K}.${string}`,
  attrs: Attrs = {},
  children: Child | Child[] = [],
): HTMLElementTagNameMap[K] {
  const [tag, ...classes] = selector.split('.');
  const el = document.createElement(tag as K);
  if (classes.length) el.className = classes.join(' ');
  for (const [key, value] of Object.entries(attrs)) {
    if (key === 'style') Object.assign(el.style, value);
    else if (key === 'text') el.textContent = value as string;
    else if (key.startsWith('on')) el.addEventListener(key.slice(2), value as EventListener);
    else if (value !== false && value != null) el.setAttribute(key, value === true ? '' : String(value));
  }
  for (const child of [children].flat()) if (child != null) el.append(child);
  return el;
}

/** 論理座標（320×180）での長さ */
export const u = (n: number): string => `calc(var(--u) * ${n})`;
export const at = (x: number, y: number) => ({ left: u(x), top: u(y) });

export interface ButtonOptions {
  primary?: boolean;
  disabled?: boolean;
  sm?: boolean;
  on?: boolean;
}

export function button(text: string, onClick: () => void, opts: ButtonOptions = {}): HTMLButtonElement {
  const { primary = false, disabled = false, sm = false, on = false } = opts;
  const el = h('button.mbtn', {
    disabled,
    text,
    onclick: (e: Event) => {
      e.stopPropagation();
      if (disabled) return;
      playSe('ui');
      onClick();
    },
  });
  el.classList.toggle('primary', primary);
  el.classList.toggle('sm', sm);
  el.classList.toggle('on', on);
  return el;
}

export const clearUi = (): void => uiRoot.replaceChildren();
export const mount = (el: HTMLElement): void => uiRoot.append(el);

export const row = (label: string, value: string): HTMLElement =>
  h('div.row', {}, [h('span', { text: label }), h('b', { text: value })]);
export const note = (text: string, error = false): HTMLElement => h(error ? 'span.note.err' : 'span.note', { text });
/** 説明文と操作ボタンを並べた一覧の 1 行 */
export const listItem = (body: Child[], ...actions: Child[]): HTMLElement =>
  h('div.item', {}, [h('div.txt', {}, body), ...actions]);

let bannerFrames = 0;

export function showBanner(text: string, sub = '', frames = 90): void {
  bannerEl.replaceChildren(text);
  if (sub) bannerEl.append(h('small', { text: sub }));
  bannerEl.classList.remove('hidden');
  bannerFrames = frames;
}

export function hideBanner(): void {
  bannerFrames = 0;
  bannerEl.classList.add('hidden');
}

export function tickBanner(): void {
  if (bannerFrames > 0 && --bannerFrames === 0) bannerEl.classList.add('hidden');
}

/** スクロールできる全画面パネル。draw は再描画のたびに呼ばれる */
export function openModal(
  title: string,
  draw: (body: HTMLElement, redraw: () => void) => void,
  onClose?: () => void,
): void {
  const body = h('div.scroll');
  const modal = h('div.modal');
  const close = () => {
    modal.remove();
    onClose?.();
  };
  const redraw = () => {
    const top = body.scrollTop;
    body.replaceChildren();
    draw(body, redraw);
    body.scrollTop = top;
  };
  const head = h('div.head', {}, [h('h2', { text: title }), button('とじる', close, { sm: true })]);
  modal.append(h('div.panel', {}, [head, body]));
  mount(modal);
  redraw();
}

export function confirmDialog(message: string, okText: string, onOk: () => void): void {
  const modal = h('div.modal', { style: { zIndex: 4 } });
  const accept = () => {
    modal.remove();
    onOk();
  };
  modal.append(
    h('div.panel.small', {}, [
      h('div', { text: message, style: { lineHeight: 1.6 } }),
      h('div.bar', {}, [
        button('やめる', () => modal.remove(), { sm: true }),
        button(okText, accept, { sm: true, primary: true }),
      ]),
    ]),
  );
  mount(modal);
}

export const isModalOpen = (): boolean => !!uiRoot.querySelector('.modal');
