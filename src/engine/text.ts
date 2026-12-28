// HUD 用の文字描画と、ネオン管風のロゴ
type Ctx = CanvasRenderingContext2D;

const FAMILY =
  '"HelveticaNeue-CondensedBlack", "Avenir Next Condensed", "Roboto Condensed", "Arial Narrow", "Helvetica Neue", Arial, sans-serif';

interface TextOptions {
  color?: string;
  /** 1 で大文字の高さが約 5（論理座標） */
  scale?: number;
  align?: 'left' | 'center' | 'right';
}

/** 縁取りつきの英数字。y は文字の上端 */
export function drawText(
  g: Ctx,
  text: string,
  x: number,
  y: number,
  { color = '#fff', scale = 1, align = 'left' }: TextOptions = {},
): void {
  g.font = `italic 900 ${7 * scale}px ${FAMILY}`;
  g.textAlign = align;
  g.textBaseline = 'alphabetic';
  g.lineJoin = 'round';
  g.lineWidth = 1.1 + scale * 0.5;
  g.strokeStyle = 'rgba(6,0,18,0.9)';
  const base = y + 5 * scale;
  g.strokeText(text, x, base);
  g.fillStyle = color;
  g.fillText(text, x, base);
}

/** 幅 6 × 高さ 10 の枠に収めた、ネオン管の折れ線 */
const TUBES: Record<string, [number, number][][]> = {
  N: [
    [
      [0, 10],
      [0, 0],
      [6, 10],
      [6, 0],
    ],
  ],
  E: [
    [
      [6, 0],
      [0, 0],
      [0, 10],
      [6, 10],
    ],
    [
      [0, 5],
      [4.6, 5],
    ],
  ],
  O: [
    [
      [1.4, 0],
      [4.6, 0],
      [6, 1.6],
      [6, 8.4],
      [4.6, 10],
      [1.4, 10],
      [0, 8.4],
      [0, 1.6],
      [1.4, 0],
      [2, 0],
    ],
  ],
  F: [
    [
      [6, 0],
      [0, 0],
      [0, 10],
    ],
    [
      [0, 5],
      [4.6, 5],
    ],
  ],
  I: [
    [
      [3, 0],
      [3, 10],
    ],
  ],
  S: [
    [
      [6, 1.2],
      [4.8, 0],
      [1.2, 0],
      [0, 1.4],
      [0, 3.6],
      [1.2, 5],
      [4.8, 5],
      [6, 6.4],
      [6, 8.6],
      [4.8, 10],
      [1.2, 10],
      [0, 8.8],
    ],
  ],
  T: [
    [
      [0, 0],
      [6, 0],
    ],
    [
      [3, 0],
      [3, 10],
    ],
  ],
};

export function drawNeonLogo(g: Ctx, text: string, x: number, y: number, size: number, color: string, lit = 1): void {
  const k = size / 10;
  g.save();
  g.translate(x, y);
  g.transform(k, 0, -0.14 * k, k, 0, 0);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  [...text].forEach((ch, i) => {
    for (const line of TUBES[ch] ?? []) line.forEach(([px, py], n) => g[n ? 'lineTo' : 'moveTo'](px + i * 8.6, py));
  });
  const stroke = (style: string, width: number, alpha: number) => {
    g.strokeStyle = style;
    g.lineWidth = width;
    g.globalAlpha = alpha;
    g.stroke();
  };
  stroke('#07020f', 3.2, 0.85);
  g.globalCompositeOperation = 'lighter';
  for (const [width, alpha] of [
    [5.4, 0.1],
    [4, 0.14],
    [2.8, 0.22],
  ])
    stroke(color, width, alpha * lit);
  g.globalCompositeOperation = 'source-over';
  stroke(color, 1.7, 0.35 + 0.65 * lit);
  stroke('#fff', 0.6, 0.15 + 0.8 * lit);
  g.restore();
}
