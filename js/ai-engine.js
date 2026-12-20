/**
 * じゃんけんちゃん - AI出し手エンジン & クセありモード管理
 * 統計学習用：「公平ランダム」と「クセありモード（データから見抜ける！）」を切り替え可能
 */

export const HANDS = ['gu', 'choki', 'pa'];

export const HAND_META = {
  gu: { id: 'gu', label: 'グー', emoji: '✊', color: '#ff3b5c', beats: 'choki', losesTo: 'pa' },
  choki: { id: 'choki', label: 'チョキ', emoji: '✌️', color: '#ffcc00', beats: 'pa', losesTo: 'gu' },
  pa: { id: 'pa', label: 'パー', emoji: '🖐️', color: '#29b6f6', beats: 'gu', losesTo: 'choki' }
};

/**
 * 勝敗判定: プレイヤー目線 ('win' | 'lose' | 'draw')
 */
export function judgeJanken(playerHand, cpuHand) {
  if (playerHand === cpuHand) return 'draw';
  if (HAND_META[playerHand].beats === cpuHand) return 'win';
  return 'lose';
}

/**
 * モード定義
 */
export const AI_MODES = {
  fair: {
    id: 'fair',
    name: '公平ランダム',
    easyName: 'ふつう（ばっちり公平）',
    badge: '1/3 均等',
    shortDesc: 'グー・チョキ・パーが ちょうど 1/3 (33.3%) ずつ！',
    detailDesc: '完全な一様乱数。たくさん遊ぶほど勝率や出現率が 33.3% に近づく「大数の法則」を学べます。',
    hint: 'クセなし！大数の法則を観察してみよう。'
  },
  gu_lover: {
    id: 'gu_lover',
    name: 'グーだいすき',
    easyName: 'グーだいすきちゃん',
    badge: '偏りクセ',
    shortDesc: 'なんだか「グー」を いっぱい出しちゃうクセがあるよ！',
    detailDesc: 'グー 55%、チョキ 22.5%、パー 22.5% の偏り分布。棒グラフやカイ二乗検定で偏りを見抜こう！',
    hint: '棒グラフで「じゃんけんちゃんが出した手」の割合をチェック！'
  },
  choki_lover: {
    id: 'choki_lover',
    name: 'チョキだいすき',
    easyName: 'チョキだいすきちゃん',
    badge: '偏りクセ',
    shortDesc: 'ピースが大好き！「チョキ」が多めに出ちゃうよ！',
    detailDesc: 'チョキ 55%、グー 22.5%、パー 22.5% の偏り分布。データが集まると攻略法が見えてくる！',
    hint: '一番多い手を見つけて、それに勝つ手を出してみよう！'
  },
  copycat: {
    id: 'copycat',
    name: 'まねっこちゃん',
    easyName: 'まねっこちゃん',
    badge: '連続クセ',
    shortDesc: '前の勝負で キミが出した手を つぎにマネしやすいよ！',
    detailDesc: '条件付き確率モデル：前回のプレイヤーの手を 65% の確率で次に出す。全体比率は1/3に近いので遷移表で発見！',
    hint: '全体の棒グラフだけだと見抜けない！？「前の手→つぎの手」表を見よう！'
  },
  counter: {
    id: 'counter',
    name: 'カウンターちゃん',
    easyName: 'よみきりちゃん',
    badge: '連続クセ',
    shortDesc: '前にキミが出した手に「勝つ手」を つぎに出しやすいよ！',
    detailDesc: '条件付き確率モデル：前回のプレイヤーの手に勝つ手を 65% の確率で出す。さらにその裏をかけば高勝率！',
    hint: '「前の手→つぎの手」の表を見ると、法則がくっきり浮かび上がるよ！'
  },
  cycle: {
    id: 'cycle',
    name: 'ぐるぐるループ',
    easyName: 'ぐるぐるちゃん',
    badge: '順番クセ',
    shortDesc: 'グー→チョキ→パー のじゅんばんで 出したがるクセ！',
    detailDesc: 'マルコフ連鎖モデル：自分の直前の手から 70% の確率で「グー→チョキ→パー→グー」と循環する。',
    hint: 'じゃんけんちゃんの「前の手→つぎの手」の並び方を観察してみよう！'
  },
  mystery: {
    id: 'mystery',
    name: 'なぞのクセ（クイズ）',
    easyName: 'なぞのクセに挑戦！',
    badge: '統計クイズ',
    shortDesc: 'どのクセが隠れているか ヒミツ！統計グラフから見破ろう！',
    detailDesc: '上記5種のうちランダムな1つが秘密裏にセットされます。履歴＆統計を分析して正体を当てるとボーナス50枚！',
    hint: '10〜20回遊んでから「履歴・とうけい」画面でクセ当てクイズに挑戦しよう！'
  }
};

export const MYSTERY_CANDIDATES = ['gu_lover', 'choki_lover', 'copycat', 'counter', 'cycle'];

export class JankenAI {
  constructor() {
    this.mode = 'fair';
    this.mysteryActualMode = this._pickMysteryMode();
    this.mysterySolved = false;
  }

  _pickMysteryMode() {
    return MYSTERY_CANDIDATES[Math.floor(Math.random() * MYSTERY_CANDIDATES.length)];
  }

  setMode(modeId) {
    if (!AI_MODES[modeId]) return;
    this.mode = modeId;
    if (modeId === 'mystery') {
      this.mysteryActualMode = this._pickMysteryMode();
      this.mysterySolved = false;
    }
  }

  rerollMystery() {
    this.mysteryActualMode = this._pickMysteryMode();
    this.mysterySolved = false;
  }

  getEffectiveMode() {
    return this.mode === 'mystery' ? this.mysteryActualMode : this.mode;
  }

  /**
   * 現在のモードと過去履歴からCPUの手を決定する
   * @param {Array} history 直近の履歴配列 (新しい順 or 古い順→ここでは古い順配列の末尾が最新)
   */
  chooseHand(history = []) {
    const active = this.getEffectiveMode();
    const last = history.length > 0 ? history[history.length - 1] : null;
    const r = Math.random();

    switch (active) {
      case 'fair':
        return HANDS[Math.floor(r * 3)];

      case 'gu_lover':
        if (r < 0.55) return 'gu';
        if (r < 0.775) return 'choki';
        return 'pa';

      case 'choki_lover':
        if (r < 0.55) return 'choki';
        if (r < 0.775) return 'gu';
        return 'pa';

      case 'copycat':
        if (last && r < 0.65) {
          return last.playerHand;
        }
        return HANDS[Math.floor(Math.random() * 3)];

      case 'counter':
        if (last && r < 0.65) {
          // プレイヤーの前回手に勝つ手
          return HAND_META[last.playerHand].losesTo;
        }
        return HANDS[Math.floor(Math.random() * 3)];

      case 'cycle':
        if (last && r < 0.70) {
          const nextMap = { gu: 'choki', choki: 'pa', pa: 'gu' };
          return nextMap[last.cpuHand];
        }
        return HANDS[Math.floor(Math.random() * 3)];

      default:
        return HANDS[Math.floor(r * 3)];
    }
  }
}
