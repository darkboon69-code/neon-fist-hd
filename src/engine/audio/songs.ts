// 楽曲データ。order は区間の並び、ch は小節ごとのコード、mel は 8 分音符ごとの音名（- は伸ばし、. は休符）。
export interface Section {
  ch: string;
  mel?: string[];
}
export interface Song {
  bpm: number;
  order: string;
  /** ループしないジングル */
  once?: boolean;
  lead: 'pulse' | 'soft' | 'saw';
  arp: number;
  drums: 'slow' | 'drive' | 'boss' | 'none';
  bass: 'walk' | 'octave' | 'gallop';
  I?: Section;
  A: Section;
  B?: Section;
}
export type SongId = 'bgm_title' | 'bgm_stage' | 'bgm_stage3' | 'bgm_boss' | 'jingle_clear' | 'jingle_over';

export const SONGS: Record<SongId, Song> = {
  bgm_title: {
    bpm: 96,
    order: 'IABA',
    lead: 'soft',
    arp: 0.5,
    drums: 'slow',
    bass: 'walk',
    I: { ch: 'Am Am F E' },
    A: {
      ch: 'Am F G Em Am F Dm E',
      mel: [
        'e5 - - d5 c5 - a4 -',
        'c5 - - d5 c5 - a4 -',
        'd5 - - b4 g4 - b4 -',
        'b4 - - - g4 - a4 b4',
        'c5 - - b4 a4 - e5 -',
        'f5 - e5 - c5 - a4 -',
        'd5 - - e5 f5 - d5 -',
        'e5 - - - g#4 - b4 -',
      ],
    },
    B: {
      ch: 'F G Am C Dm F E E',
      mel: [
        'a4 - c5 - f5 - - e5',
        'd5 - b4 - g4 - - b4',
        'c5 - e5 - a5 - - g5',
        'e5 - - d5 c5 - g4 -',
        'f5 - - e5 d5 - a4 -',
        'c5 - a4 - f4 - a4 c5',
        'b4 - - - e5 - - -',
        'g#4 - b4 - e5 - . .',
      ],
    },
  },
  bgm_stage: {
    bpm: 152,
    order: 'IAABAB',
    lead: 'pulse',
    arp: 0.35,
    drums: 'drive',
    bass: 'octave',
    I: { ch: 'Em Em D D' },
    A: {
      ch: 'Em Em C D Em G C B',
      mel: [
        'e5 . e5 g5 - e5 b4 -',
        'd5 . d5 e5 - b4 g4 -',
        'c5 . c5 e5 - g5 e5 -',
        'f#5 - d5 - a4 - d5 -',
        'e5 . e5 g5 - b5 a5 -',
        'g5 - d5 - b4 - g4 -',
        'c5 - e5 - g5 - a5 -',
        'b5 - - - f#5 - d#5 -',
      ],
    },
    B: {
      ch: 'C D Bm Em Am D G B',
      mel: [
        'g5 - - e5 c5 - e5 -',
        'a5 - - f#5 d5 - f#5 -',
        'f#5 - - d5 b4 - d5 -',
        'g5 - f#5 - e5 - - -',
        'c5 - e5 - a5 - g5 -',
        'f#5 - d5 - a4 - d5 -',
        'b4 - d5 - g5 - b5 -',
        'a5 - f#5 - d#5 - b4 -',
      ],
    },
  },
  bgm_stage3: {
    bpm: 138,
    order: 'IABAB',
    lead: 'pulse',
    arp: 0.45,
    drums: 'drive',
    bass: 'gallop',
    I: { ch: 'Bm G Em F#' },
    A: {
      ch: 'Bm G A F#m Bm G Em F#',
      mel: [
        'b4 - - c#5 d5 - f#5 -',
        'g5 - - f#5 d5 - b4 -',
        'c#5 - - d5 e5 - a5 -',
        'f#5 - - - c#5 - a4 -',
        'b4 - d5 - f#5 - b5 -',
        'a5 - g5 - d5 - g5 -',
        'e5 - g5 - b5 - a5 g5',
        'f#5 - - - a#4 - c#5 -',
      ],
    },
    B: {
      ch: 'G A Bm D Em G F# F#',
      mel: [
        'd5 - b4 - g4 - d5 -',
        'e5 - c#5 - a4 - e5 -',
        'f#5 - d5 - b4 - f#5 -',
        'a5 - - f#5 d5 - a4 -',
        'g5 - e5 - b4 - e5 -',
        'd5 - - b4 g5 - - d5',
        'c#5 - - - f#5 - - -',
        'a#4 - c#5 - e5 - f#5 -',
      ],
    },
  },
  bgm_boss: {
    bpm: 168,
    order: 'IAABAB',
    lead: 'saw',
    arp: 0.3,
    drums: 'boss',
    bass: 'gallop',
    I: { ch: 'Dm Dm A# A' },
    A: {
      ch: 'Dm Dm A# C Dm F Gm A',
      mel: [
        'd5 d5 . f5 . d5 a5 -',
        'g5 f5 . d5 . c5 a4 -',
        'a#4 a#4 . d5 . f5 a#5 -',
        'c5 c5 . e5 . g5 c6 -',
        'a5 - f5 - d5 - f5 a5',
        'c6 - a5 - f5 - c5 -',
        'a#5 - g5 - d5 - g5 -',
        'a5 - - e5 c#5 - a4 -',
      ],
    },
    B: {
      ch: 'Gm A A# Dm Gm A# A A',
      mel: [
        'g5 - - a5 a#5 - g5 -',
        'a5 - - g5 e5 - c#5 -',
        'd5 - f5 - a#5 - a5 -',
        'f5 - - e5 d5 - a4 -',
        'g4 - a#4 - d5 - g5 -',
        'f5 - d5 - a#4 - f5 -',
        'e5 - g5 - a5 - c#6 -',
        'a5 - e5 - c#5 - e5 -',
      ],
    },
  },
  jingle_clear: {
    bpm: 150,
    order: 'A',
    once: true,
    lead: 'pulse',
    arp: 0.4,
    drums: 'none',
    bass: 'walk',
    A: { ch: 'C D E', mel: ['c5 e5 g5 - c5 e5 g5 -', 'd5 f#5 a5 - d5 f#5 a5 -', 'b5 - - - - - . .'] },
  },
  jingle_over: {
    bpm: 90,
    order: 'A',
    once: true,
    lead: 'soft',
    arp: 0.2,
    drums: 'none',
    bass: 'walk',
    A: { ch: 'Am F E', mel: ['e5 - c5 - a4 - e4 -', 'f4 - a4 - c5 - a4 -', 'g#4 - - - - - . .'] },
  },
};
