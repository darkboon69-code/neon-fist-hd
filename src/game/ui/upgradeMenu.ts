import { playSe } from '../../engine/audio/audio';
import { SKILLS, SPECIAL_NAMES, UPGRADES, type SkillId, type UpgradeId } from '../config';
import { CODEX } from '../data/enemies';
import type { Game } from '../game';
import { ACHIEVEMENTS, buySkill, buyUpgrade, type Progress } from '../progress';
import { autoSave } from '../save';
import { button, h, listItem, note, openModal, row } from './dom';

const TABS = [
  ['up', '強化'],
  ['skill', '技'],
  ['codex', '敵図鑑'],
  ['ach', '実績'],
] as const;

const BASIC_MOVES = [
  ['4段コンボ', 'ATK 連打（3段目はハイキック、4段目は後ろ回し蹴り）'],
  ['覚醒の炎コンボ', '覚醒中、素手で ATK 連打（パンチ→ハイキック→後ろ回し蹴り→昇竜拳）。昇竜拳は周りの敵をまとめて打ち上げる'],
  ['竜巻旋風脚', '空中で ATK。回りながら進み、前後の敵に多段ヒット'],
  [
    '覚醒',
    '攻撃力・全行動の速さ・ジャンプ力が上がる。闘気ゲージが満タンのとき「覚醒」ボタン（キーは E、止まって Shift）',
  ],
  ['ダッシュ攻撃', 'ダッシュ中に ATK'],
  ['掴み', '敵へ歩いて密着'],
  ['膝蹴り', '掴み中に方向を入れず ATK（2発まで）'],
  ['投げ', '掴み中に方向＋ATK。周りの敵も巻き込む'],
  [SPECIAL_NAMES.rush, 'SP。全方位に当たる。無敵・HP12%消費・被弾中も出せる'],
  [SPECIAL_NAMES.ultimate, '覚醒中に SP。画面全体を吹き飛ばす。HP は減らず、覚醒時間を5秒使う'],
];

/** 強化・技・図鑑・実績をまとめたメニュー */
export function openUpgradeMenu(game: Game, onClose: () => void): void {
  let tab: (typeof TABS)[number][0] = 'up';
  const { progress } = game;

  const draw = (body: HTMLElement, redraw: () => void) => {
    const purchase = (ok: boolean) => {
      if (ok) {
        autoSave(progress);
        playSe('pickup');
      }
      redraw();
    };
    const tabs = TABS.map(([id, label]) => {
      const select = () => {
        tab = id;
        body.scrollTop = 0;
        redraw();
      };
      return button(label, select, { sm: true, on: tab === id });
    });
    body.append(h('div.bar', {}, tabs));

    switch (tab) {
      case 'up':
        drawUpgrades(body, progress, purchase);
        break;
      case 'skill':
        drawSkills(body, progress, purchase);
        break;
      case 'codex':
        drawCodex(body, progress);
        break;
      case 'ach':
        for (const a of ACHIEVEMENTS) {
          body.append(
            listItem([h('b', { text: `${progress.achievements[a.id] ? '★' : '☆'} ${a.name}` }), note(a.desc)]),
          );
        }
        break;
    }
  };
  openModal('強化 / 図鑑', draw, onClose);
}

function drawUpgrades(body: HTMLElement, p: Progress, purchase: (ok: boolean) => void): void {
  body.append(row('所持クレジット', `${p.credits} CR`));
  for (const id of Object.keys(UPGRADES) as UpgradeId[]) {
    const def = UPGRADES[id];
    const level = p.upgrades[id];
    const cost: number | undefined = def.costs[level];
    const maxed = cost === undefined;
    const buy = button(maxed ? 'MAX' : `${cost} CR`, () => purchase(buyUpgrade(p, id)), {
      sm: true,
      primary: true,
      disabled: maxed || p.credits < cost,
    });
    const next = maxed ? '最大まで強化済み' : `次のレベルで ${def.unit}`;
    body.append(listItem([h('b', { text: `${def.name}　Lv${level + 1}` }), note(next)], buy));
  }
  body.append(note('購入するとオートセーブされます'));
}

function drawSkills(body: HTMLElement, p: Progress, purchase: (ok: boolean) => void): void {
  body.append(row('所持クレジット', `${p.credits} CR`));
  for (const id of Object.keys(SKILLS) as SkillId[]) {
    const def = SKILLS[id];
    const owned = p.skills[id];
    const buy = button(owned ? '習得済み' : `${def.cost} CR`, () => purchase(buySkill(p, id)), {
      sm: true,
      primary: true,
      disabled: owned || p.credits < def.cost,
    });
    body.append(
      listItem([h('b', { text: owned ? def.name : '🔒 ???' }), note(owned ? def.how : '習得すると詳細が分かる')], buy),
    );
  }
  for (const [name, how] of BASIC_MOVES) body.append(listItem([h('b', { text: name }), note(how)]));
}

function drawCodex(body: HTMLElement, p: Progress): void {
  for (const foe of CODEX) {
    const record = p.codex[foe.id];
    let name = '🔒 ???';
    let detail = record?.seen ? '遭遇済み。倒すと詳細が分かる' : '未遭遇';
    if (record && record.kills > 0) {
      name = `${foe.boss ? '【ボス】' : ''}${foe.jp}`;
      const hp = `${foe.hp}${foe.hp2 ? `+${foe.hp2}` : ''}`;
      detail = `${foe.desc}　HP ${hp} / 攻 ${foe.atk} / 防 ${foe.def} / 撃破 ${record.kills}`;
    }
    body.append(listItem([h('b', { text: name }), note(detail)]));
  }
}
