// Web Audio の初期化、BGM・SE・ボイスの再生。
// src/assets/{bgm,se,voice}/ に「bgm_stage.mp3」のような名前で音源を置くと、合成音の代わりに使われる。
import { settings } from '../settings';
import { SONGS, type SongId } from './songs';
import { renderSong, type RenderedSong } from './synth';

const FILES: Record<string, string> = {};
const modules = import.meta.glob<string>('../../assets/{bgm,se,voice}/*.{mp3,m4a,wav,ogg}', {
  eager: true,
  query: '?inline',
  import: 'default',
});
for (const [path, url] of Object.entries(modules)) FILES[path.replace(/^.*\/|\.\w+$/g, '')] = url;

export const hasVoiceFiles = Object.keys(FILES).some((k) => k.startsWith('voice_'));

let ctx: AudioContext | null = null;
let master: GainNode;
let seBus: GainNode;
let bgmBus: GainNode;
let voiceBus: GainNode;
let unlocked = false;
let ducked = false;

const isSong = (id: string): id is SongId => id in SONGS;
const isRunning = (c: AudioContext | null): c is AudioContext => c?.state === 'running';

function initContext(): AudioContext | null {
  if (ctx) return ctx;
  const Ctor =
    window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  const c = new Ctor();
  ctx = c;
  const limiter = c.createDynamicsCompressor();
  limiter.threshold.value = -10;
  limiter.ratio.value = 6;
  limiter.connect(c.destination);
  const bus = (to: AudioNode) => {
    const gain = c.createGain();
    gain.connect(to);
    return gain;
  };
  master = bus(limiter);
  seBus = bus(master);
  bgmBus = bus(master);
  voiceBus = bus(master);
  c.onstatechange = syncBgm;
  applyVolumes();
  // SE とボイスは最初の操作で先にデコードし、プレイ中の遅延をなくす
  for (const id of Object.keys(FILES)) if (!id.startsWith('bgm_')) void getBuffer(c, id);
  return c;
}

export function applyVolumes(): void {
  if (!ctx) return;
  master.gain.value = settings.muted ? 0 : 1;
  seBus.gain.value = settings.se;
  voiceBus.gain.value = settings.voice;
  bgmBus.gain.value = settings.bgm * (ducked ? 0.35 : 1);
}

/** ポーズ中に BGM を小さくする */
export function duckBgm(on: boolean): void {
  ducked = on;
  applyVolumes();
}

/** iOS はユーザー操作の中で resume と再生をしないと音が出ない */
function unlock(): void {
  const c = initContext();
  if (!c) return;
  if (c.state !== 'running') c.resume().then(syncBgm, () => {});
  if (!unlocked) {
    const src = c.createBufferSource();
    src.buffer = c.createBuffer(1, 1, 22050);
    src.connect(c.destination);
    src.start(0);
    unlocked = true;
  }
}

function resume(): void {
  if (ctx && ctx.state !== 'running' && !document.hidden) ctx.resume().then(syncBgm, () => {});
}

export function initAudio(): void {
  for (const type of ['touchend', 'click', 'keydown', 'pointerup']) {
    window.addEventListener(type, unlock, { capture: true, passive: true });
  }
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend().catch(() => {});
    else resume();
  });
  window.addEventListener('pageshow', resume);
  window.addEventListener('focus', resume);
  void prerenderSongs();
}

const rendered = new Map<SongId, Promise<RenderedSong | null>>();
const buffers = new Map<string, Promise<AudioBuffer | null>>();
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function renderInBackground(id: SongId, pauseMs: number): Promise<RenderedSong | null> {
  let job = rendered.get(id);
  if (!job) {
    job = (async () => {
      const steps = renderSong(SONGS[id]);
      let r = steps.next();
      while (!r.done) {
        await sleep(pauseMs);
        r = steps.next();
      }
      return r.value;
    })();
    rendered.set(id, job);
  }
  return job;
}

async function prerenderSongs(): Promise<void> {
  const order: SongId[] = ['bgm_title', 'bgm_stage', 'bgm_boss', 'jingle_clear', 'jingle_over', 'bgm_stage3'];
  for (const id of order) if (!FILES[id]) await renderInBackground(id, id === 'bgm_title' ? 0 : 24);
}

function decode(c: AudioContext, dataUri: string): Promise<AudioBuffer> {
  const bytes = Uint8Array.from(atob(dataUri.slice(dataUri.indexOf(',') + 1)), (ch) => ch.charCodeAt(0));
  // 古い Safari は Promise 版に対応していないためコールバックで受ける
  return new Promise((resolve, reject) => {
    void c.decodeAudioData(bytes.buffer, resolve, reject);
  });
}

function getBuffer(c: AudioContext, id: string): Promise<AudioBuffer | null> {
  let job = buffers.get(id);
  if (!job) {
    const synthesize = async () => {
      if (!isSong(id)) return null;
      const song = await renderInBackground(id, 0);
      if (!song) return null;
      const buffer = c.createBuffer(1, song.data.length, song.rate);
      buffer.getChannelData(0).set(song.data);
      rendered.set(id, Promise.resolve(null)); // 波形の二重保持を避ける
      return buffer;
    };
    job = FILES[id] ? decode(c, FILES[id]).catch(synthesize) : synthesize();
    buffers.set(id, job);
  }
  return job;
}

let wanted: SongId | null = null;
let nextSong: SongId | null = null;
let current: SongId | null = null;
let playing: { src: AudioBufferSourceNode; gain: GainNode } | null = null;

export function playBgm(id: SongId, opts: { then?: SongId } = {}): void {
  wanted = id;
  nextSong = opts.then ?? null;
  syncBgm();
}

/** 鳴っている曲を、鳴らしたい曲に合わせる */
function syncBgm(): void {
  const c = ctx;
  if (!isRunning(c) || current === wanted) return;
  if (playing) {
    const { src, gain } = playing;
    gain.gain.setValueAtTime(1, c.currentTime);
    gain.gain.linearRampToValueAtTime(0, c.currentTime + 0.35);
    src.onended = null;
    src.stop(c.currentTime + 0.4);
    playing = null;
  }
  current = wanted;
  const id = wanted;
  if (!id) return;
  getBuffer(c, id).then(
    (buffer) => {
      if (current !== id || playing || !buffer) return;
      const src = c.createBufferSource();
      const gain = c.createGain();
      src.buffer = buffer;
      src.loop = id.startsWith('bgm_');
      if (src.loop && FILES[id]) [src.loopStart, src.loopEnd] = trimSilence(buffer);
      src.connect(gain);
      gain.connect(bgmBus);
      src.onended = () => {
        if (playing?.src !== src) return;
        playing = null;
        if (nextSong) playBgm(nextSong);
      };
      src.start(c.currentTime + 0.02, src.loopStart || 0);
      playing = { src, gain };
    },
    () => {},
  );
}

/** MP3 の前後に入る無音を除いたループ範囲 */
function trimSilence(buffer: AudioBuffer): [number, number] {
  const data = buffer.getChannelData(0);
  let start = 0;
  let end = data.length - 1;
  while (start < end && Math.abs(data[start]) < 0.002) start++;
  while (end > start && Math.abs(data[end]) < 0.002) end--;
  return [start / buffer.sampleRate, (end + 1) / buffer.sampleRate];
}

/** 検証用の状態 */
export const audioStatus = () => ({
  state: ctx?.state,
  want: wanted,
  current,
  playing: !!playing,
  loop: playing?.src.loop,
  files: Object.keys(FILES),
  sec: playing?.src.buffer?.duration ?? 0,
  voice: speaking?.priority ?? 0,
  se: seLog.slice(),
});

function playFile(c: AudioContext, id: string, bus: GainNode): void {
  getBuffer(c, id).then(
    (buffer) => {
      if (!buffer) return;
      const src = c.createBufferSource();
      src.buffer = buffer;
      src.connect(bus);
      // MP3 の先頭に入る無音を飛ばして、動きとのずれをなくす
      src.start(0, trimSilence(buffer)[0]);
    },
    () => {},
  );
}

let noiseBuffer: AudioBuffer | null = null;
function noiseSource(c: AudioContext): AudioBufferSourceNode {
  if (!noiseBuffer) {
    noiseBuffer = c.createBuffer(1, c.sampleRate * 0.4, c.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const src = c.createBufferSource();
  src.buffer = noiseBuffer;
  return src;
}

function envelope(c: AudioContext, node: AudioNode, at: number, attack: number, decay: number, peak: number): void {
  const gain = c.createGain();
  gain.gain.setValueAtTime(1e-4, at);
  gain.gain.exponentialRampToValueAtTime(peak, at + attack);
  gain.gain.exponentialRampToValueAtTime(1e-4, at + attack + decay);
  node.connect(gain);
  gain.connect(seBus);
}

function tone(c: AudioContext, type: OscillatorType, from: number, to: number, sec: number, vol: number, delay = 0) {
  const at = c.currentTime + delay;
  const osc = c.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + sec);
  envelope(c, osc, at, 0.005, sec, vol);
  osc.start(at);
  osc.stop(at + sec + 0.05);
}

function burst(c: AudioContext, sec: number, vol: number, cutoff: number): void {
  const at = c.currentTime;
  const src = noiseSource(c);
  const filter = c.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  src.connect(filter);
  envelope(c, filter, at, 0.003, sec, vol);
  src.start(at);
  src.stop(at + sec + 0.05);
}

export type SeId =
  | 'hit'
  | 'hitHeavy'
  | 'special'
  | 'special_omni_rush'
  | 'awaken'
  | 'jump'
  | 'pickup'
  | 'break'
  | 'go'
  | 'hurt'
  | 'ko'
  | 'ui'
  | 'swing';
/** 音源があればそちらを、なければこの合成音を鳴らす（両方は鳴らさない） */
const SYNTH_SE: Record<SeId, (c: AudioContext) => void> = {
  hit(c: AudioContext) {
    burst(c, 0.08, 0.5, 2200);
    tone(c, 'square', 180, 60, 0.07, 0.2);
  },
  hitHeavy(c: AudioContext) {
    burst(c, 0.18, 0.7, 1400);
    tone(c, 'square', 120, 40, 0.16, 0.3);
  },
  special(c: AudioContext) {
    tone(c, 'sawtooth', 200, 900, 0.25, 0.25);
    burst(c, 0.3, 0.4, 3000);
  },
  special_omni_rush(c: AudioContext) {
    SYNTH_SE.special(c);
  },
  awaken(c: AudioContext) {
    SYNTH_SE.special(c);
  },
  jump(c: AudioContext) {
    tone(c, 'square', 300, 700, 0.1, 0.15);
  },
  pickup(c: AudioContext) {
    tone(c, 'square', 660, 660, 0.06, 0.18);
    tone(c, 'square', 990, 990, 0.08, 0.18, 0.06);
  },
  break(c: AudioContext) {
    burst(c, 0.25, 0.6, 900);
    tone(c, 'triangle', 90, 40, 0.2, 0.3);
  },
  go(c: AudioContext) {
    tone(c, 'square', 880, 880, 0.08, 0.2);
    tone(c, 'square', 880, 880, 0.08, 0.2, 0.14);
  },
  hurt(c: AudioContext) {
    tone(c, 'sawtooth', 220, 80, 0.15, 0.25);
    burst(c, 0.1, 0.4, 1800);
  },
  ko(c: AudioContext) {
    tone(c, 'triangle', 400, 60, 0.4, 0.3);
    burst(c, 0.3, 0.4, 700);
  },
  ui(c: AudioContext) {
    tone(c, 'square', 520, 780, 0.07, 0.15);
  },
  swing(c: AudioContext) {
    burst(c, 0.05, 0.12, 5000);
  },
};
/** 直近に鳴らした効果音（検証用） */
const seLog: string[] = [];
const lastPlayed: Partial<Record<SeId, number>> = {};

export function playSe(id: SeId): void {
  if (!isRunning(ctx) || settings.muted) return;
  if (ctx.currentTime - (lastPlayed[id] ?? -1) < 0.03) return;
  lastPlayed[id] = ctx.currentTime;
  const fromFile = !!FILES[`se_${id}`];
  seLog.push(fromFile ? `${id}:file` : id);
  if (seLog.length > 40) seLog.shift();
  if (fromFile) playFile(ctx, `se_${id}`, seBus);
  else SYNTH_SE[id](ctx);
}

interface VoiceDef {
  files: string[];
  priority: number;
  /** 続けて鳴っても単調にならないよう、速さをわずかに変える */
  vary?: boolean;
}
/** これ以上の優先度どうしは、後から鳴らしたほうに切り替える */
const URGENT = 4;
const VOICES = {
  attack: { files: ['voice_attack1', 'voice_attack2'], priority: 1, vary: true },
  kick: { files: ['voice_kick'], priority: 2, vary: true },
  ko: { files: ['voice_ko'], priority: 3 },
  rush: { files: ['voice_rush'], priority: 4 },
  finish: { files: ['voice_finish'], priority: 4 },
  awaken: { files: ['voice_awaken'], priority: 5 },
} satisfies Record<string, VoiceDef>;
export type VoiceId = keyof typeof VOICES;

const VOICE_COOLDOWN = 0.18;
let speaking: { src: AudioBufferSourceNode; gain: GainNode; priority: number } | null = null;
let lastVoiceAt = -1;
let voiceCount = 0;

/** 1 つずつ鳴らす。優先度の低い声は、鳴っている声をさえぎらない。音源がなければ何もしない */
export function playVoice(id: VoiceId): void {
  const c = ctx;
  if (!isRunning(c) || settings.muted) return;
  const def: VoiceDef = VOICES[id];
  const files = def.files.filter((f) => FILES[f]);
  if (!files.length) return;
  const blocked = () => {
    if (!speaking) return c.currentTime - lastVoiceAt < VOICE_COOLDOWN && def.priority < URGENT;
    return def.priority < speaking.priority || (def.priority === speaking.priority && def.priority < URGENT);
  };
  if (blocked()) return;
  void getBuffer(c, files[voiceCount++ % files.length]).then((buffer) => {
    if (!buffer || blocked()) return;
    if (speaking) {
      speaking.gain.gain.setTargetAtTime(0, c.currentTime, 0.02);
      speaking.src.stop(c.currentTime + 0.12);
    }
    const src = c.createBufferSource();
    const gain = c.createGain();
    src.buffer = buffer;
    if (def.vary) src.playbackRate.value = 0.95 + Math.random() * 0.1;
    src.connect(gain);
    gain.connect(voiceBus);
    const line = { src, gain, priority: def.priority };
    src.onended = () => {
      if (speaking === line) speaking = null;
    };
    speaking = line;
    lastVoiceAt = c.currentTime;
    // MP3 の先頭に入る無音を飛ばして、動きとのずれをなくす
    src.start(0, trimSilence(buffer)[0]);
  });
}
