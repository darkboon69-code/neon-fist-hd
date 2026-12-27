// 敵の出現とウェーブの進行を管理する
import { playBgm, playSe } from '../engine/audio/audio';
import { VIEW_W } from './config';
import { isBossId } from './data/enemies';
import type { AnyStage, Spawn, SurvivalDef, Wave } from './data/stages';
import { Boss } from './entities/boss';
import { Enemy } from './entities/enemy';
import { Item } from './entities/objects';
import type { World } from './world';

/** scroll: 移動中 / locked: 戦闘中で画面固定 / clear: 終了 / rest: 次のウェーブ待ち */
type Phase = 'scroll' | 'locked' | 'clear' | 'rest';

export class StageDirector {
  phase: Phase = 'scroll';
  /** GO 表示中 */
  go = false;
  private groupIdx = 0;
  private groupDelay = 0;
  private pendingReinforce: Spawn[] | null = null;

  constructor(
    protected readonly world: World,
    protected readonly stage: AnyStage,
    public waveIdx = 0,
  ) {}

  get wave(): Wave | undefined {
    return this.stage.waves[this.waveIdx];
  }

  /** SURVIVAL の到達ウェーブ */
  get survivalWave(): number {
    return 0;
  }

  camLimit(): number {
    return this.wave ? this.wave.at! : this.stage.length - VIEW_W;
  }

  update(): void {
    if (this.phase === 'scroll') {
      if (this.wave && this.world.camX >= this.wave.at! - 0.01) this.startWave();
      return;
    }
    if (this.phase !== 'locked') return;
    if (this.pendingReinforce) {
      this.spawnGroup(this.pendingReinforce);
      this.pendingReinforce = null;
    }
    if (this.world.enemies().length > 0) {
      this.groupDelay = 30;
      return;
    }
    if (this.groupDelay > 0) {
      this.groupDelay--;
      return;
    }
    const { groups } = this.wave!;
    if (this.groupIdx + 1 < groups.length) this.spawnGroup(groups[++this.groupIdx]);
    else this.endWave();
  }

  protected startWave(): void {
    this.phase = 'locked';
    this.go = false;
    this.groupIdx = 0;
    const { boss, groups } = this.wave!;
    const leader = groups[0][0].type;
    if (boss && isBossId(leader)) this.world.onBossIntro(leader);
    this.spawnGroup(groups[0]);
  }

  protected endWave(): void {
    const wasBoss = this.wave!.boss;
    this.waveIdx++;
    if (wasBoss || !this.wave) {
      this.phase = 'clear';
      this.world.onStageClear();
    } else {
      this.phase = 'scroll';
      this.go = true;
      playSe('go');
    }
  }

  private spawnGroup(group: Spawn[]): void {
    const { world } = this;
    group.forEach((spawn, i) => {
      const z = 116 + ((i * 23 + Math.random() * 20) % 48);
      const x = spawn.side === 'L' ? world.camX - 24 - i * 18 : world.camX + VIEW_W + 24 + i * 18;
      const foe = isBossId(spawn.type) ? new Boss(spawn.type, x, z) : new Enemy(spawn.type, x, z, spawn);
      world.addEnemy(foe, this.wave?.scale || 1);
    });
  }

  spawnReinforcement(): void {
    if (this.wave?.reinforcement) this.pendingReinforce = this.wave.reinforcement;
  }
}

export class SurvivalDirector extends StageDirector {
  private n = 1;
  private current: Wave;
  private wait = 90;

  constructor(
    world: World,
    private readonly survival: SurvivalDef,
  ) {
    super(world, survival);
    this.current = survival.wave(1);
    this.phase = 'rest';
  }

  override get wave(): Wave {
    return this.current;
  }

  override get survivalWave(): number {
    return this.n;
  }

  override camLimit(): number {
    return 0;
  }

  override update(): void {
    if (this.phase !== 'rest') {
      super.update();
      return;
    }
    if (--this.wait > 0) return;
    if (!this.current.boss) this.world.hooks.banner(`WAVE ${this.n}`, '', 60);
    this.startWave();
  }

  protected override endWave(): void {
    const { world, n } = this;
    if (this.current.boss) playBgm(this.survival.bgm);
    world.addScore(500 + 100 * n);
    world.creditsEarned += 10 + n * 2;
    if (n % 3 === 0) world.items.push(new Item(n % 6 === 0 ? 'ramen' : 'nikuman', 160, 140));
    if (n % 4 === 0) world.items.push(new Item(n % 8 === 0 ? 'bokken' : 'pipe', 120, 132));
    this.n++;
    this.current = this.survival.wave(this.n);
    this.wait = 110;
    this.phase = 'rest';
    playSe('go');
  }
}
