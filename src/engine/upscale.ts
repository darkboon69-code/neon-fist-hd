// ドット絵を HD 画面向けに拡大する。斜め線の段差をならして 2 倍にし、滑らかに
// 引き伸ばしてから、輪郭の透過と陰影を締め直す。
import { makeCanvas } from './canvas';

const SHARPEN = 0.55;
const REACH = 2;
/** この差までは同じ色とみなす */
const SAME_COLOR = 3000;

/** Scale2x。隣り合う 2 辺が同じ色の角だけを、その色で埋める */
function smoothDiagonals(img: HTMLImageElement): HTMLCanvasElement {
  const { width: w, height: h } = img;
  const source = makeCanvas(w, h);
  const sg = source.getContext('2d', { willReadFrequently: true })!;
  sg.drawImage(img, 0, 0);
  const d = sg.getImageData(0, 0, w, h).data;
  const src = new Uint32Array(d.buffer);
  const image = new ImageData(w * 2, h * 2);
  const out = new Uint32Array(image.data.buffer);
  const same = (p: number, q: number): boolean => {
    if (src[p] === src[q]) return true;
    const a = p * 4;
    const b = q * 4;
    if (d[a + 3] < 128 || d[b + 3] < 128) return d[a + 3] < 128 && d[b + 3] < 128;
    return 2 * (d[a] - d[b]) ** 2 + 4 * (d[a + 1] - d[b + 1]) ** 2 + 3 * (d[a + 2] - d[b + 2]) ** 2 < SAME_COLOR;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const up = y > 0 ? p - w : p;
      const down = y < h - 1 ? p + w : p;
      const left = x > 0 ? p - 1 : p;
      const right = x < w - 1 ? p + 1 : p;
      const lu = same(left, up);
      const ld = same(left, down);
      const ru = same(right, up);
      const rd = same(right, down);
      const o = y * w * 4 + x * 2;
      out[o] = lu && !ld && !ru ? src[up] : src[p];
      out[o + 1] = ru && !lu && !rd ? src[right] : src[p];
      out[o + w * 2] = ld && !rd && !lu ? src[left] : src[p];
      out[o + w * 2 + 1] = rd && !ru && !ld ? src[down] : src[p];
    }
  }
  const result = makeCanvas(w * 2, h * 2);
  result.getContext('2d')!.putImageData(image, 0, 0);
  return result;
}

export function upscale(img: HTMLImageElement, factor: number): HTMLCanvasElement {
  const canvas = makeCanvas(img.width * factor, img.height * factor);
  const { width: w, height: h } = canvas;
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(smoothDiagonals(img), 0, 0, w, h);
  const image = g.getImageData(0, 0, w, h);
  const out = image.data;
  const src = new Uint8ClampedArray(out);
  const offsets = [-4 * REACH, 4 * REACH, -4 * REACH * w, 4 * REACH * w];

  for (let i = 0; i < src.length; i += 4) {
    if (src[i + 3] === 0) continue;
    out[i + 3] = ((src[i + 3] / 255 - 0.3) / 0.4) * 255;
    // 周囲 4 点の平均との差を強める
    let r = 0;
    let gr = 0;
    let b = 0;
    let n = 0;
    for (const o of offsets) {
      const j = i + o;
      if (!(src[j + 3] > 200)) continue; // 画像の外（undefined）もここで除く
      r += src[j];
      gr += src[j + 1];
      b += src[j + 2];
      n++;
    }
    if (n === 0) continue;
    out[i] = src[i] + (src[i] - r / n) * SHARPEN;
    out[i + 1] = src[i + 1] + (src[i + 1] - gr / n) * SHARPEN;
    out[i + 2] = src[i + 2] + (src[i + 2] - b / n) * SHARPEN;
  }
  g.putImageData(image, 0, 0);
  return canvas;
}
