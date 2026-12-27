// 3×5 ドットのビットマップフォント（HUD・タイトル用）
const GLYPHS: Record<string, string> = {
  A: '010101111101101',
  B: '110101110101110',
  C: '011100100100011',
  D: '110101101101110',
  E: '111100110100111',
  F: '111100110100100',
  G: '011100101101011',
  H: '101101111101101',
  I: '111010010010111',
  J: '001001001101010',
  K: '101101110101101',
  L: '100100100100111',
  M: '101111111101101',
  N: '110101101101101',
  O: '010101101101010',
  P: '110101110100100',
  Q: '010101101110011',
  R: '110101110101101',
  S: '011100010001110',
  T: '111010010010010',
  U: '101101101101111',
  V: '101101101101010',
  W: '101101111111101',
  X: '101101010101101',
  Y: '101101010010010',
  Z: '111001010100111',
  0: '111101101101111',
  1: '010110010010111',
  2: '110001010100111',
  3: '110001010001110',
  4: '101101111001001',
  5: '111100110001110',
  6: '011100111101111',
  7: '111001010010010',
  8: '111101111101111',
  9: '111101111001110',
  ' ': '000000000000000',
  '.': '000000000000010',
  ',': '000000000010100',
  ':': '000010000010000',
  '!': '010010010000010',
  '?': '110001010000010',
  '-': '000000111000000',
  '+': '000010111010000',
  '/': '001001010100100',
  '%': '101001010100101',
  '>': '100010001010100',
  '<': '001010100010001',
  '*': '000101010101000',
  '#': '101111101111101',
  "'": '010010000000000',
  '=': '000111000111000',
  '(': '010100100100010',
  ')': '010001001001010',
  x: '000101010101000',
};

const CHARS = Object.keys(GLYPHS);
const CHAR_INDEX: Record<string, number> = Object.fromEntries(CHARS.map((ch, i) => [ch, i]));

/** 色ごとに全文字を描いた canvas */
const sheets = new Map<string, HTMLCanvasElement>();

function fontSheet(color: string): HTMLCanvasElement {
  const cached = sheets.get(color);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = CHARS.length * 4;
  canvas.height = 5;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = color;
  CHARS.forEach((ch, i) => {
    for (let p = 0; p < 15; p++) {
      if (GLYPHS[ch][p] === '1') ctx.fillRect(i * 4 + (p % 3), Math.floor(p / 3), 1, 1);
    }
  });
  sheets.set(color, canvas);
  return canvas;
}

function drawGlyphs(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, scale: number) {
  const sheet = fontSheet(color);
  for (let i = 0; i < text.length; i++) {
    const index = CHAR_INDEX[text[i]] ?? CHAR_INDEX['?'];
    ctx.drawImage(sheet, index * 4, 0, 3, 5, x + i * 4 * scale, y, 3 * scale, 5 * scale);
  }
}

interface TextOptions {
  color?: string;
  scale?: number;
  align?: 'left' | 'center' | 'right';
}

/** 影つきの英数字を描く。小文字は大文字として扱う */
export function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  { color = '#fff', scale = 1, align = 'left' }: TextOptions = {},
): void {
  const upper = text.toUpperCase();
  const width = upper.length * 4 * scale - scale;
  const left = Math.round(align === 'center' ? x - width / 2 : align === 'right' ? x - width : x);
  const top = Math.round(y);
  drawGlyphs(ctx, upper, left + scale, top + scale, '#000', scale);
  drawGlyphs(ctx, upper, left, top, color, scale);
}
