// チップチューン BGM の波形合成。重いので小節ごとに yield し、呼び出し側が分割実行する。
import type { Song } from './songs';

const RATE = 22050;
const SEMITONES: Record<string, number> = {
  c: 0,
  'c#': 1,
  d: 2,
  'd#': 3,
  e: 4,
  f: 5,
  'f#': 6,
  g: 7,
  'g#': 8,
  a: 9,
  'a#': 10,
  b: 11,
};

export interface RenderedSong {
  data: Float32Array<ArrayBuffer>;
  rate: number;
}

const noteHz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

function parseNote(name: string): number {
  const m = /^([a-g]#?)(\d)$/.exec(name);
  if (!m) throw new Error(`音名エラー: ${name}`);
  return SEMITONES[m[1]] + (Number(m[2]) + 1) * 12;
}

function parseChord(name: string): [number, number, number] {
  const m = /^([A-G]#?)(m?)$/.exec(name);
  if (!m) throw new Error(`コードエラー: ${name}`);
  const root = SEMITONES[m[1].toLowerCase()];
  return [root, root + (m[2] ? 3 : 4), root + 7];
}

/** 矩形波・鋸波の角を丸めて折り返し雑音を抑える（PolyBLEP） */
function polyBlep(phase: number, step: number): number {
  if (phase < step) {
    const t = phase / step;
    return t + t - t * t - 1;
  }
  if (phase > 1 - step) {
    const t = (phase - 1) / step;
    return t * t + t + t + 1;
  }
  return 0;
}

interface Voice {
  wave: 'pulse' | 'saw' | 'tri';
  duty: number;
  vol: number;
  decay: number;
  vibrato: boolean;
}
const VOICES = {
  pulse: { wave: 'pulse', duty: 0.25, vol: 0.17, decay: 1.6, vibrato: true },
  soft: { wave: 'pulse', duty: 0.5, vol: 0.12, decay: 1.1, vibrato: true },
  saw: { wave: 'saw', duty: 0, vol: 0.17, decay: 1.4, vibrato: true },
  arp: { wave: 'pulse', duty: 0.125, vol: 0.08, decay: 9, vibrato: false },
  bass: { wave: 'tri', duty: 0, vol: 0.34, decay: 2.5, vibrato: false },
} satisfies Record<string, Voice>;

/** はみ出した分は、ループ曲なら先頭へ回し込む */
function mix(buf: Float32Array, at: number, value: number, loop: boolean): void {
  if (at < buf.length) buf[at] += value;
  else if (loop) buf[at % buf.length] += value;
}

function addNote(
  buf: Float32Array,
  at: number,
  sec: number,
  midi: number,
  v: Voice,
  gain: number,
  loop: boolean,
): void {
  const hz = noteHz(midi);
  const len = Math.floor(sec * RATE);
  const release = Math.min(len, 220);
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const t = i / RATE;
    const step = (v.vibrato && t > 0.18 ? hz * (1 + 0.006 * Math.sin((t - 0.18) * 36)) : hz) / RATE;
    phase += step;
    if (phase >= 1) phase -= 1;
    let s: number;
    if (v.wave === 'tri') s = 4 * Math.abs(phase - 0.5) - 1;
    else if (v.wave === 'saw') s = 2 * phase - 1 - polyBlep(phase, step);
    else {
      let fall = phase - v.duty;
      if (fall < 0) fall += 1;
      s = (phase < v.duty ? 1 : -1) + polyBlep(phase, step) - polyBlep(fall, step) + (1 - 2 * v.duty);
    }
    const env = Math.min(1, i / 60) * Math.exp(-t * v.decay) * (i > len - release ? (len - i) / release : 1);
    mix(buf, at + i, s * env * v.vol * gain, loop);
  }
}

// 毎回同じ音になるよう、ドラムの雑音は固定シードの乱数を使う
let seed = 1;
const noise = () => (seed = (seed * 16807) % 0x7fffffff) / 1073741823.5 - 1;

function addKick(buf: Float32Array, at: number, loop: boolean): void {
  let phase = 0;
  for (let i = 0; i < 3300; i++) {
    const t = i / RATE;
    phase += (45 + 130 * Math.exp(-t * 38)) / RATE;
    mix(buf, at + i, Math.sin(phase * 6.2832) * Math.exp(-t * 17) * 0.62, loop);
  }
}

function addSnare(buf: Float32Array, at: number, loop: boolean): void {
  for (let i = 0; i < 3000; i++) {
    const t = i / RATE;
    mix(buf, at + i, noise() * 0.3 * Math.exp(-t * 26) + Math.sin(t * 1180) * 0.16 * Math.exp(-t * 34), loop);
  }
}

function addHat(buf: Float32Array, at: number, loop: boolean, open: boolean): void {
  let prev = 0;
  const len = open ? 2600 : 900;
  for (let i = 0; i < len; i++) {
    const n = noise();
    mix(buf, at + i, (n - prev) * 0.07 * Math.exp((-i / RATE) * (open ? 28 : 75)), loop);
    prev = n;
  }
}

/** 16 分音符ごとのドラム譜 [通常, 4 小節目のフィル] */
const DRUMS: Record<Song['drums'], [string, string] | null> = {
  slow: ['k . . . h . . . s . . . h . k .', 'k . . . h . . . s . . . h . o .'],
  drive: ['k . h . s . h k k . h . s . h .', 'k . h . s . h k k . k . s . s s'],
  boss: ['k h k h s h k h k h k h s h h h', 'k h k h s h k h k k k h s s s s'],
  none: null,
};

/** 8 分音符ごとのベース [コードの構成音, オクターブ] */
const BASS: Record<Song['bass'], ([number, number] | null)[]> = {
  walk: [[0, 0], null, null, [0, 0], [2, 0], null, [0, 1], null],
  octave: [
    [0, 0],
    [0, 0],
    [0, 1],
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 1],
    [2, 0],
  ],
  gallop: [
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 1],
    [0, 0],
    [0, 0],
    [2, 0],
    [0, 1],
  ],
};

export function* renderSong(song: Song): Generator<undefined, RenderedSong> {
  seed = 12345;
  const bars: { chord: string; mel?: string; fill: boolean; intro: boolean }[] = [];
  for (const key of song.order) {
    const section = song[key as 'I' | 'A' | 'B']!;
    section.ch.split(' ').forEach((chord, i) => {
      bars.push({ chord, mel: section.mel?.[i], fill: i % 4 === 3, intro: !section.mel });
    });
  }

  const loop = !song.once;
  const step = Math.round((60 / song.bpm / 4) * RATE);
  const out = new Float32Array(bars.length * 16 * step + (loop ? 0 : 11025));
  const lead = new Float32Array(out.length);

  for (const [index, bar] of bars.entries()) {
    const at = index * 16 * step;
    const chord = parseChord(bar.chord);
    if (bar.mel) {
      const notes = bar.mel.split(' ');
      for (let i = 0; i < 8; i++) {
        if (notes[i] === '-' || notes[i] === '.') continue;
        let len = 1;
        while (notes[i + len] === '-') len++;
        addNote(
          lead,
          at + i * 2 * step,
          (len * 2 * step * 0.94) / RATE,
          parseNote(notes[i]),
          VOICES[song.lead],
          1,
          loop,
        );
      }
    }
    for (let i = 0; i < 16; i++) {
      const tone = [0, 1, 2, 1][i % 4];
      const midi = 60 + chord[tone] + (i % 8 > 3 ? 12 : 0);
      addNote(out, at + i * step, (step * 0.95) / RATE, midi, VOICES.arp, song.arp * (bar.intro ? 2.6 : 2), loop);
    }
    BASS[song.bass].forEach((note, i) => {
      if (!note) return;
      addNote(out, at + i * 2 * step, (step * 1.8) / RATE, 48 + chord[note[0]] + note[1] * 12, VOICES.bass, 1, loop);
    });
    DRUMS[song.drums]?.[bar.fill ? 1 : 0].split(' ').forEach((hit, i) => {
      const t = at + i * step;
      if (hit === 'k') addKick(out, t, loop);
      else if (hit === 's') addSnare(out, t, loop);
      else if (hit === 'h' || hit === 'o') addHat(out, t, loop, hit === 'o');
    });
    yield;
  }

  // 主旋律に 2 段のエコーをかけ、全体を軽く歪ませて音圧をそろえる
  const delay = 3 * step;
  const total = out.length;
  const echo = (i: number, d: number) => (i >= d ? lead[i - d] : loop ? lead[total + i - d] : 0);
  for (let i = 0; i < total; i++) {
    out[i] = Math.tanh((out[i] + lead[i] + echo(i, delay) * 0.28 + echo(i, 2 * delay) * 0.12) * 1.15) * 0.8;
    if (i % 200000 === 0) yield;
  }
  return { data: out, rate: RATE };
}
