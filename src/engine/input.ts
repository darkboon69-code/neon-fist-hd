// キーボード・タッチ・マウスの入力をまとめる。移動は 8 方向、ボタンは押下回数と押しっぱなしの両方を持つ。
import { settings } from './settings';

const BUTTONS = ['atk', 'jmp', 'sp', 'dash', 'awake'] as const;
export type Button = (typeof BUTTONS)[number];
type Direction = 'left' | 'right' | 'up' | 'down';
type Press = Button | 'pause' | 'start';
/** 1 フレーム内に押された回数 */
export type Presses = Record<Press, number>;

const KEYMAP: Record<string, Direction | Press> = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  KeyZ: 'atk',
  KeyJ: 'atk',
  KeyX: 'jmp',
  KeyK: 'jmp',
  Space: 'jmp',
  KeyC: 'sp',
  KeyL: 'sp',
  KeyE: 'awake',
  ShiftLeft: 'dash',
  ShiftRight: 'dash',
  Escape: 'pause',
  KeyP: 'pause',
  Enter: 'start',
};

const KNOB_RANGE = 48;
const DEAD_ZONE = 12;
const DIRECTIONS = [
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1],
];

export interface InputState {
  dx: number;
  dz: number;
  held: Record<Button, boolean>;
  enabled: boolean;
}
export const input: InputState = {
  dx: 0,
  dz: 0,
  held: { atk: false, jmp: false, sp: false, dash: false, awake: false },
  enabled: false,
};

type PointerId = number | string;
interface Stick {
  id: PointerId;
  cx: number;
  cy: number;
  x: number;
  y: number;
}

const presses: Presses = { atk: 0, jmp: 0, sp: 0, dash: 0, awake: 0, pause: 0, start: 0 };
const keys = new Set<Direction | Press>();
/** 指ごとの担当 */
const pointers = new Map<PointerId, Button | 'pad'>();
const touching = Object.fromEntries(BUTTONS.map((b) => [b, new Set()])) as Record<Button, Set<PointerId>>;
let stick: Stick | null = null;
let stickDir = { dx: 0, dz: 0 };

const byId = (id: string) => document.getElementById(id)!;
const padBase = byId('pad-base');
const padKnob = byId('pad-knob');
const buttonEls = Object.fromEntries(BUTTONS.map((b) => [b, byId(`btn-${b}`)])) as Record<Button, HTMLElement>;

const isButton = (v: string): v is Button => (BUTTONS as readonly string[]).includes(v);

/** 溜まった押下回数を取り出して 0 に戻す */
export function takePresses(): Presses {
  const taken = { ...presses };
  for (const key in presses) presses[key as Press] = 0;
  return taken;
}

export function resetInput(): void {
  pointers.clear();
  stick = null;
  stickDir = { dx: 0, dz: 0 };
  for (const b of BUTTONS) touching[b].clear();
  keys.clear();
  takePresses();
  refresh();
  drawStick();
}

/** 覚醒できるときだけタッチ用のボタンを出す */
export function showAwakeButton(ready: boolean): void {
  buttonEls.awake.classList.toggle('hidden', !ready);
}

function refresh(): void {
  input.dx = Number(keys.has('right')) - Number(keys.has('left')) || stickDir.dx;
  input.dz = Number(keys.has('down')) - Number(keys.has('up')) || stickDir.dz;
  for (const b of BUTTONS) {
    const on = touching[b].size > 0 || keys.has(b);
    input.held[b] = on;
    buttonEls[b].classList.toggle('on', on);
  }
}

function pressTouch(id: PointerId, button: Button): void {
  if (!touching[button].has(id) && touching[button].size === 0 && !keys.has(button)) presses[button]++;
  touching[button].add(id);
}

function releaseTouch(id: PointerId): void {
  for (const b of BUTTONS) touching[b].delete(id);
}

function buttonAt(x: number, y: number): Button | null {
  let nearest: Button | null = null;
  let best = Infinity;
  for (const b of BUTTONS) {
    const r = buttonEls[b].getBoundingClientRect();
    const dist = Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2));
    // 見た目より 25% 広く反応させる
    if (dist < (r.width / 2) * 1.25 && dist < best) {
      nearest = b;
      best = dist;
    }
  }
  return nearest;
}

function moveStick(s: Stick, x: number, y: number): void {
  s.x = x;
  s.y = y;
  const dx = x - s.cx;
  const dy = y - s.cy;
  if (Math.hypot(dx, dy) < DEAD_ZONE) stickDir = { dx: 0, dz: 0 };
  else {
    const [ux, uz] = DIRECTIONS[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8];
    stickDir = { dx: ux, dz: uz };
  }
  drawStick();
}

function drawStick(): void {
  if (!stick) {
    padBase.style.left = padBase.style.top = padKnob.style.transform = '';
    return;
  }
  if (settings.padMode === 'floating') {
    padBase.style.left = `${stick.cx}px`;
    padBase.style.top = `${stick.cy}px`;
  }
  let x = stick.x - stick.cx;
  let y = stick.y - stick.cy;
  const len = Math.hypot(x, y);
  if (len > KNOB_RANGE) {
    x *= KNOB_RANGE / len;
    y *= KNOB_RANGE / len;
  }
  padKnob.style.transform = `translate(${x}px, ${y}px)`;
}

const inPadArea = (x: number, y: number) => x < window.innerWidth * 0.45 && y > window.innerHeight * 0.25;

function pointerStart(id: PointerId, x: number, y: number): void {
  if (!input.enabled) return;
  const button = buttonAt(x, y);
  if (button) {
    pointers.set(id, button);
    pressTouch(id, button);
  } else if (!stick && inPadArea(x, y)) {
    pointers.set(id, 'pad');
    if (settings.padMode === 'fixed') {
      const r = padBase.getBoundingClientRect();
      stick = { id, cx: r.left + r.width / 2, cy: r.top + r.height / 2, x, y };
    } else stick = { id, cx: x, cy: y, x, y };
    moveStick(stick, x, y);
  }
}

function pointerMove(id: PointerId, x: number, y: number): void {
  const role = pointers.get(id);
  if (role === 'pad') {
    if (stick?.id === id) moveStick(stick, x, y);
  } else if (role) {
    // 指を滑らせて隣のボタンへ移れるようにする
    const button = buttonAt(x, y);
    if (button && button !== role) {
      releaseTouch(id);
      pointers.set(id, button);
      pressTouch(id, button);
    }
  }
}

function pointerEnd(id: PointerId): void {
  const role = pointers.get(id);
  if (role === 'pad') {
    if (stick?.id === id) {
      stick = null;
      stickDir = { dx: 0, dz: 0 };
      drawStick();
    }
  } else if (role) releaseTouch(id);
  pointers.delete(id);
}

export function initInput(): void {
  const controls = byId('controls');
  const onTouch = (handle: (id: PointerId, x: number, y: number) => void) => (e: TouchEvent) => {
    e.preventDefault();
    for (const t of e.changedTouches) handle(t.identifier, t.clientX, t.clientY);
    refresh();
  };
  controls.addEventListener('touchstart', onTouch(pointerStart), { passive: false });
  controls.addEventListener('touchmove', onTouch(pointerMove), { passive: false });
  controls.addEventListener('touchend', onTouch(pointerEnd), { passive: false });
  controls.addEventListener('touchcancel', onTouch(pointerEnd), { passive: false });

  const onMouse = (handle: (id: PointerId, x: number, y: number) => void) => (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    handle(`m${e.pointerId}`, e.clientX, e.clientY);
    refresh();
  };
  controls.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') controls.setPointerCapture(e.pointerId);
  });
  controls.addEventListener('pointerdown', onMouse(pointerStart));
  controls.addEventListener('pointermove', (e) => {
    if (e.buttons) onMouse(pointerMove)(e);
  });
  controls.addEventListener('pointerup', onMouse(pointerEnd));
  controls.addEventListener('pointercancel', onMouse(pointerEnd));

  window.addEventListener('keydown', (e) => {
    if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target as Element).tagName || '')) return;
    const action = KEYMAP[e.code];
    if (!action) return;
    e.preventDefault();
    const heldByTouch = isButton(action) && touching[action].size > 0;
    if (!keys.has(action) && !e.repeat && action in presses && !heldByTouch) presses[action as Press]++;
    // Shift は移動しながらならダッシュ、止まっていれば覚醒
    if (action === 'dash' && !e.repeat && !input.dx && !input.dz) presses.awake++;
    keys.add(action);
    refresh();
  });
  window.addEventListener('keyup', (e) => {
    const action = KEYMAP[e.code];
    if (!action) return;
    keys.delete(action);
    refresh();
  });
  window.addEventListener('blur', resetInput);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) resetInput();
  });
}
