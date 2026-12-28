export interface Box {
  ox: number;
  oy: number;
  w: number;
  h: number;
}

/** 当たったときの効果 */
export interface HitSpec {
  /** 攻撃力にかける倍率 */
  mult: number;
  /** 横方向の吹き飛ばし */
  kb: number;
  /** 打ち上げ速度 */
  launch?: number;
  /** 当たるとダウンする */
  down?: boolean;
  /** 重いヒット演出にする */
  finisher?: boolean;
  /** 画面の揺れ [強さ, フレーム数] */
  shake?: [number, number];
  /** ヒットストップの長さ（省略時は重さで決まる） */
  stop?: number;
  /** 闘気ゲージの増え方（省略時は AURA.hit） */
  aura?: number;
}

/** 発生・持続・硬直と攻撃判定を持つ技 */
export interface Move extends HitSpec {
  startup: number;
  active: number;
  recovery: number;
  box: Box;
  frame: number;
  /** PS2 素材で使うクリップの名前（render/clips.ts） */
  clip?: string;
  /** 踏み込みの速度 */
  lunge?: number;
  /** 飛びかかりの速度 [前方, 上方] */
  leap?: [number, number];
  spin?: boolean;
  /** この間隔（フレーム）で同じ相手にもう一度当たる */
  every?: number;
  /** 奥行きの当たる範囲（省略時は HIT_DEPTH） */
  depth?: number;
  /** 地を走る衝撃波を出す */
  wave?: boolean;
}

/** ワールド座標の矩形。y は地面からの高さ */
export interface WorldBox {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z: number;
}

export interface DamageInfo {
  dmg: number;
  dir: number;
  kb: number;
  launch: number;
  down: boolean;
}

export type HitResult = 'hit' | 'guard' | 'down';
