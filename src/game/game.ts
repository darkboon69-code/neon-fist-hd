// 進行データと場面の切り替え
import { resetInput, type Presses } from '../engine/input';
import type { AnyStage } from './data/stages';
import { newProgress, type Achievement, type EndingId, type Evaluation, type Progress } from './progress';
import type { StageResult } from './world';

export interface StageParams {
  id: AnyStage['id'];
  hard?: boolean;
  startWave?: number;
  /** コンティニューによる再開 */
  cont?: boolean;
}
export interface ResultParams {
  result: StageResult;
  ev: Evaluation;
  ending: EndingId | null;
  achievements: Achievement[];
  saved: boolean;
}
export interface SceneParams {
  title: void;
  garage: void;
  stage: StageParams;
  result: ResultParams;
  ending: EndingId;
}
export type SceneId = keyof SceneParams;

export interface Scene<P = void> {
  enter(params: P): void;
  exit?(): void;
  update?(presses: Presses): void;
  render(ctx: CanvasRenderingContext2D): void;
  /** 絵を開いている間 true。main.ts がゲームを進めずに待つ */
  readonly busy?: boolean;
  /** 画面が隠れた・縦持ちになったとき */
  autoPause?(): void;
}
export type SceneMap = { [K in SceneId]: Scene<SceneParams[K]> };

export class Game {
  progress: Progress = newProgress();
  sceneName: SceneId = 'title';
  scene: Omit<Scene, 'enter'> | null = null;
  scenes!: SceneMap;
  /** 技を現行版と同じにする。scripts/verify-parity.mjs がステージ・敵・セーブの照合に使う */
  classicRules = false;

  goto<K extends SceneId>(name: K, ...params: SceneParams[K] extends void ? [] : [SceneParams[K]]): void {
    this.scene?.exit?.();
    resetInput();
    const next: Scene<SceneParams[K]> = this.scenes[name];
    this.sceneName = name;
    this.scene = next;
    next.enter(params[0] as SceneParams[K]);
  }
}
