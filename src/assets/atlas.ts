// スプライトシートの切り出し情報。ax/ay は足元の基準点。
export interface FrameRect {
  w: number;
  h: number;
  ax: number;
  ay: number;
  x: number;
  y: number;
}
export type SheetId = 'player' | 'grunt' | 'knife' | 'heavy' | 'speed' | 'boss' | 'boss2' | 'boss3' | 'props';
export type PictureId = 'bg_stage1' | 'bg_stage2' | 'bg_stage3' | 'bg_title' | 'char_player_stand';
export interface SheetDef {
  image: string;
  frames: FrameRect[];
  /** 専用絵が未制作で、他の敵の色替えを使っている */
  placeholder: boolean;
}
export interface PictureDef {
  image: string;
  w: number;
  h: number;
}

export const ATLAS: { sheets: Record<SheetId, SheetDef>; pictures: Record<PictureId, PictureDef> } = {
  sheets: {
    player: {
      image: 'player.png',
      frames: [
        { w: 44, h: 74, ax: 20, ay: 74, x: 41, y: 0 },
        { w: 41, h: 73, ax: 19, ay: 73, x: 86, y: 0 },
        { w: 39, h: 73, ax: 18, ay: 73, x: 128, y: 0 },
        { w: 59, h: 64, ax: 22, ay: 64, x: 0, y: 76 },
        { w: 55, h: 72, ax: 20, ay: 72, x: 168, y: 0 },
        { w: 63, h: 68, ax: 23, ay: 68, x: 354, y: 0 },
        { w: 40, h: 75, ax: 19, ay: 75, x: 0, y: 0 },
        { w: 65, h: 59, ax: 25, ay: 59, x: 60, y: 76 },
        { w: 74, h: 71, ax: 36, ay: 71, x: 224, y: 0 },
        { w: 55, h: 68, ax: 20, ay: 68, x: 418, y: 0 },
        { w: 54, h: 69, ax: 30, ay: 69, x: 299, y: 0 },
        { w: 72, h: 28, ax: 30, ay: 28, x: 126, y: 76 },
      ],
      placeholder: false,
    },
    grunt: {
      image: 'grunt.png',
      frames: [
        { w: 39, h: 67, ax: 18, ay: 67, x: 121, y: 0 },
        { w: 37, h: 68, ax: 17, ay: 68, x: 0, y: 0 },
        { w: 36, h: 68, ax: 17, ay: 68, x: 38, y: 0 },
        { w: 42, h: 62, ax: 20, ay: 62, x: 454, y: 0 },
        { w: 58, h: 65, ax: 21, ay: 65, x: 244, y: 0 },
        { w: 58, h: 64, ax: 21, ay: 64, x: 364, y: 0 },
        { w: 60, h: 65, ax: 23, ay: 65, x: 303, y: 0 },
        { w: 44, h: 66, ax: 21, ay: 66, x: 161, y: 0 },
        { w: 37, h: 66, ax: 18, ay: 66, x: 206, y: 0 },
        { w: 30, h: 64, ax: 13, ay: 64, x: 423, y: 0 },
        { w: 45, h: 68, ax: 25, ay: 68, x: 75, y: 0 },
        { w: 72, h: 23, ax: 39, ay: 23, x: 0, y: 69 },
      ],
      placeholder: false,
    },
    boss: {
      image: 'boss.png',
      frames: [
        { w: 60, h: 86, ax: 29, ay: 86, x: 133, y: 0 },
        { w: 54, h: 84, ax: 27, ay: 84, x: 194, y: 0 },
        { w: 53, h: 84, ax: 26, ay: 84, x: 249, y: 0 },
        { w: 72, h: 72, ax: 27, ay: 72, x: 152, y: 90 },
        { w: 66, h: 89, ax: 37, ay: 89, x: 0, y: 0 },
        { w: 87, h: 78, ax: 33, ay: 78, x: 0, y: 90 },
        { w: 81, h: 67, ax: 41, ay: 67, x: 225, y: 90 },
        { w: 84, h: 81, ax: 35, ay: 81, x: 303, y: 0 },
        { w: 65, h: 89, ax: 33, ay: 89, x: 67, y: 0 },
        { w: 63, h: 78, ax: 29, ay: 78, x: 88, y: 90 },
        { w: 76, h: 81, ax: 42, ay: 81, x: 388, y: 0 },
        { w: 88, h: 37, ax: 49, ay: 37, x: 307, y: 90 },
      ],
      placeholder: false,
    },
    knife: {
      image: 'knife.png',
      frames: [
        { w: 39, h: 67, ax: 18, ay: 67, x: 121, y: 0 },
        { w: 37, h: 68, ax: 17, ay: 68, x: 0, y: 0 },
        { w: 36, h: 68, ax: 17, ay: 68, x: 38, y: 0 },
        { w: 42, h: 62, ax: 20, ay: 62, x: 454, y: 0 },
        { w: 58, h: 65, ax: 21, ay: 65, x: 244, y: 0 },
        { w: 58, h: 64, ax: 21, ay: 64, x: 364, y: 0 },
        { w: 60, h: 65, ax: 23, ay: 65, x: 303, y: 0 },
        { w: 44, h: 66, ax: 21, ay: 66, x: 161, y: 0 },
        { w: 37, h: 66, ax: 18, ay: 66, x: 206, y: 0 },
        { w: 30, h: 64, ax: 13, ay: 64, x: 423, y: 0 },
        { w: 45, h: 68, ax: 25, ay: 68, x: 75, y: 0 },
        { w: 72, h: 23, ax: 39, ay: 23, x: 0, y: 69 },
      ],
      placeholder: true,
    },
    heavy: {
      image: 'heavy.png',
      frames: [
        { w: 56, h: 80, ax: 26, ay: 80, x: 173, y: 0 },
        { w: 53, h: 82, ax: 25, ay: 82, x: 0, y: 0 },
        { w: 52, h: 82, ax: 25, ay: 82, x: 54, y: 0 },
        { w: 60, h: 74, ax: 28, ay: 74, x: 215, y: 83 },
        { w: 83, h: 78, ax: 30, ay: 78, x: 350, y: 0 },
        { w: 83, h: 77, ax: 30, ay: 77, x: 87, y: 83 },
        { w: 86, h: 78, ax: 34, ay: 78, x: 0, y: 83 },
        { w: 64, h: 80, ax: 30, ay: 80, x: 230, y: 0 },
        { w: 54, h: 79, ax: 26, ay: 79, x: 295, y: 0 },
        { w: 43, h: 77, ax: 19, ay: 77, x: 171, y: 83 },
        { w: 65, h: 82, ax: 36, ay: 82, x: 107, y: 0 },
        { w: 104, h: 28, ax: 56, ay: 28, x: 276, y: 83 },
      ],
      placeholder: true,
    },
    speed: {
      image: 'speed.png',
      frames: [
        { w: 36, h: 61, ax: 16, ay: 61, x: 112, y: 0 },
        { w: 34, h: 63, ax: 16, ay: 63, x: 0, y: 0 },
        { w: 33, h: 63, ax: 16, ay: 63, x: 35, y: 0 },
        { w: 38, h: 57, ax: 18, ay: 57, x: 419, y: 0 },
        { w: 53, h: 60, ax: 19, ay: 60, x: 226, y: 0 },
        { w: 53, h: 59, ax: 19, ay: 59, x: 336, y: 0 },
        { w: 55, h: 60, ax: 22, ay: 60, x: 280, y: 0 },
        { w: 41, h: 61, ax: 19, ay: 61, x: 149, y: 0 },
        { w: 34, h: 61, ax: 16, ay: 61, x: 191, y: 0 },
        { w: 28, h: 59, ax: 12, ay: 59, x: 390, y: 0 },
        { w: 42, h: 63, ax: 23, ay: 63, x: 69, y: 0 },
        { w: 67, h: 21, ax: 36, ay: 21, x: 0, y: 64 },
      ],
      placeholder: true,
    },
    boss2: {
      image: 'boss2.png',
      frames: [
        { w: 60, h: 86, ax: 29, ay: 86, x: 133, y: 0 },
        { w: 54, h: 84, ax: 27, ay: 84, x: 194, y: 0 },
        { w: 53, h: 84, ax: 26, ay: 84, x: 249, y: 0 },
        { w: 72, h: 72, ax: 27, ay: 72, x: 152, y: 90 },
        { w: 66, h: 89, ax: 37, ay: 89, x: 0, y: 0 },
        { w: 87, h: 78, ax: 33, ay: 78, x: 0, y: 90 },
        { w: 81, h: 67, ax: 41, ay: 67, x: 225, y: 90 },
        { w: 84, h: 81, ax: 35, ay: 81, x: 303, y: 0 },
        { w: 65, h: 89, ax: 33, ay: 89, x: 67, y: 0 },
        { w: 63, h: 78, ax: 29, ay: 78, x: 88, y: 90 },
        { w: 76, h: 81, ax: 42, ay: 81, x: 388, y: 0 },
        { w: 88, h: 37, ax: 49, ay: 37, x: 307, y: 90 },
      ],
      placeholder: true,
    },
    boss3: {
      image: 'boss3.png',
      frames: [
        { w: 62, h: 87, ax: 30, ay: 87, x: 135, y: 0 },
        { w: 55, h: 85, ax: 27, ay: 85, x: 198, y: 0 },
        { w: 54, h: 85, ax: 27, ay: 85, x: 254, y: 0 },
        { w: 74, h: 73, ax: 27, ay: 73, x: 155, y: 92 },
        { w: 67, h: 91, ax: 38, ay: 91, x: 0, y: 0 },
        { w: 89, h: 80, ax: 34, ay: 80, x: 0, y: 92 },
        { w: 83, h: 68, ax: 41, ay: 68, x: 230, y: 92 },
        { w: 86, h: 82, ax: 36, ay: 82, x: 309, y: 0 },
        { w: 66, h: 91, ax: 33, ay: 91, x: 68, y: 0 },
        { w: 64, h: 80, ax: 30, ay: 80, x: 90, y: 92 },
        { w: 77, h: 82, ax: 42, ay: 82, x: 396, y: 0 },
        { w: 89, h: 37, ax: 50, ay: 37, x: 314, y: 92 },
      ],
      placeholder: true,
    },
    props: {
      image: 'props.png',
      frames: [
        { w: 24, h: 37, ax: 12, ay: 37, x: 42, y: 0 },
        { w: 40, h: 37, ax: 19, ay: 37, x: 67, y: 0 },
        { w: 35, h: 37, ax: 18, ay: 37, x: 108, y: 0 },
        { w: 41, h: 38, ax: 20, ay: 38, x: 0, y: 0 },
        { w: 24, h: 21, ax: 12, ay: 21, x: 286, y: 0 },
        { w: 23, h: 19, ax: 12, ay: 19, x: 348, y: 0 },
        { w: 24, h: 22, ax: 12, ay: 22, x: 231, y: 0 },
        { w: 22, h: 23, ax: 11, ay: 23, x: 208, y: 0 },
        { w: 15, h: 15, ax: 8, ay: 15, x: 390, y: 0 },
        { w: 14, h: 15, ax: 7, ay: 15, x: 406, y: 0 },
        { w: 18, h: 14, ax: 9, ay: 14, x: 421, y: 0 },
        { w: 17, h: 16, ax: 8, ay: 17, x: 372, y: 0 },
        { w: 29, h: 30, ax: 14, ay: 31, x: 178, y: 0 },
        { w: 33, h: 33, ax: 16, ay: 34, x: 144, y: 0 },
        { w: 36, h: 20, ax: 18, ay: 20, x: 311, y: 0 },
        { w: 29, h: 22, ax: 15, ay: 23, x: 256, y: 0 },
      ],
      placeholder: false,
    },
  },
  pictures: {
    bg_stage1: { image: 'bg_stage1.png', w: 320, h: 180 },
    bg_stage2: { image: 'bg_stage2.png', w: 640, h: 180 },
    bg_stage3: { image: 'bg_stage3.png', w: 640, h: 180 },
    bg_title: { image: 'bg_title.png', w: 320, h: 180 },
    char_player_stand: { image: 'char_player_stand.png', w: 72, h: 120 },
  },
};
