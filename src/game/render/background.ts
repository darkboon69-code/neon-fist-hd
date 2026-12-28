// 多層パララックス背景。層の画像を用意し、カメラ位置に合わせて並べる。
import { hdBackground, LAYERS, type LayerId, type ThemeId } from '../../assets/manifest';
import { makeLayer, qualityScale } from '../../engine/canvas';
import { perf } from '../../engine/perf';
import { loadImage } from '../../engine/sprites';
import { VIEW_H, VIEW_W } from '../config';
import { BLEED, HORIZON } from './paint';
import { bakeReflection, THEMES } from './themes';

type Ctx = CanvasRenderingContext2D;

const PARALLAX: Record<LayerId, number> = { far: 0.2, mid: 0.5, ground: 1 };

interface Tile {
  img: CanvasImageSource;
  w: number;
  y: number;
  h: number;
  /** 1 枚絵を左右反転しながら並べ、継ぎ目を目立たなくする */
  mirror: boolean;
}
interface Baked {
  key: string;
  layers: Record<LayerId, Tile>;
  reflection: Tile;
}

const hdImages = new Map<string, HTMLImageElement>();

/** 用意されている HD 背景を読み込んでおく */
export async function loadBackgrounds(): Promise<void> {
  const jobs = (Object.keys(THEMES) as ThemeId[]).flatMap((theme) =>
    LAYERS.map(async (layer) => {
      const url = hdBackground(theme, layer);
      if (!url) return;
      try {
        hdImages.set(`${theme}_${layer}`, await loadImage(url));
      } catch {
        console.warn(`HD 背景を読み込めないためコードで描きます: ${theme}_${layer}`);
      }
    }),
  );
  await Promise.all(jobs);
}

let baked: Baked | null = null;

function bakeTile(id: ThemeId, layer: LayerId, scale: number): Tile {
  const theme = THEMES[id];
  const w = theme.tileW[layer];
  const fullH = VIEW_H + BLEED * 2;
  const [img, g] = makeLayer(w, layer === 'ground' ? fullH : HORIZON + BLEED, scale);
  g.translate(0, BLEED);
  theme[layer](g, w);
  return { img, w, y: -BLEED, h: img.height / scale, mirror: false };
}

/** メモリを抑えるため、保持するのは最後に使った 1 ステージ分だけ */
export function prepareBackground(id: ThemeId): Baked {
  const scale = qualityScale();
  const key = `${id}:${scale}`;
  if (baked?.key === key) return baked;
  baked = null;
  const tile = (layer: LayerId): Tile => {
    const hd = hdImages.get(`${id}_${layer}`);
    return hd ? { img: hd, w: VIEW_W, y: -2, h: VIEW_H + 4, mirror: true } : bakeTile(id, layer, scale);
  };
  const layers = { far: tile('far'), mid: tile('mid'), ground: tile('ground') };
  // 映り込みは、HD 背景のときも論理座標に描き直した中景から作る
  let source = layers.mid;
  if (source.mirror) {
    const [img, g] = makeLayer(VIEW_W, HORIZON + BLEED, scale);
    g.translate(0, BLEED);
    g.drawImage(source.img, 0, 0, VIEW_W, VIEW_H);
    source = { ...source, img };
  }
  const reflection: Tile = {
    img: bakeReflection(source.img, source.w, scale),
    w: source.w,
    y: HORIZON,
    h: VIEW_H + BLEED - HORIZON,
    mirror: source.mirror,
  };
  baked = { key, layers, reflection };
  return baked;
}

function drawTiles(g: Ctx, t: Tile, camX: number): void {
  for (let i = Math.floor(camX / t.w); i * t.w < camX + VIEW_W; i++) {
    const x = i * t.w - camX;
    if (t.mirror && i % 2) {
      g.save();
      g.translate(x + t.w, 0);
      g.scale(-1, 1);
      g.drawImage(t.img, 0, t.y, t.w, t.h);
      g.restore();
    } else g.drawImage(t.img, x, t.y, t.w, t.h);
  }
}

export function drawBackground(g: Ctx, id: ThemeId, camX: number, offY: number, time: number): void {
  const { layers, reflection } = prepareBackground(id);
  g.save();
  g.translate(0, offY);
  drawTiles(g, layers.far, camX * (THEMES[id].farSpeed ?? PARALLAX.far));
  drawTiles(g, layers.mid, camX * PARALLAX.mid);
  // HD 背景に差し替えた中景は、水面の位置が合うとは限らないので動かさない
  if (perf.level >= 2 && !layers.mid.mirror) THEMES[id].live?.(g, camX * PARALLAX.mid, time);
  drawTiles(g, layers.ground, camX * PARALLAX.ground);
  // ネオンのちらつきに合わせて映り込みも揺らぐ
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = THEMES[id].wet * (0.94 + 0.06 * Math.sin(time * 0.09) * Math.sin(time * 0.031));
  drawTiles(g, reflection, camX * PARALLAX.mid);
  g.restore();
}
