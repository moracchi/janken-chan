/**
 * じゃんけんちゃん - 昭和レトロ名セリフ × 元気な相棒セリフ集
 * 履歴や連勝数・出し手の傾向に応じた統計ツッコミ機能付き！
 */

import { HAND_META } from './ai-engine.js';

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function getStartLine(isFever, luckyMul, streak) {
  if (isFever) {
    return pick([
      'フィーバータイム中だよ！じゃーん、けーん、ぽん！',
      'キラキラ2倍チャンス！いくよー、じゃーん、けーん、ぽん！'
    ]);
  }
  if (luckyMul >= 2) {
    return `ラッキー${luckyMul}ばいチャンス！じゃーん、けーん、ぽん！`;
  }
  if (streak >= 3) {
    return `${streak}れんしょう中！まだまだいける？じゃーん、けーん、ぽん！`;
  }
  return pick([
    'じゃーん、けーん、ぽん！',
    'いくよー！じゃーん、けーん、ぽん！',
    'さあ勝負だ！じゃーん、けーん、ぽん！',
    'なにを出すかなー？じゃーん、けーん、ぽん！'
  ]);
}

export function getWinLine(streak, isDoubleUp) {
  if (isDoubleUp) {
    return pick([
      'ヤッピー！！ダブルアップせいこう！すごーい！！',
      'ヤッター！！2ばいゲット！ドキドキ止まらないね！',
      'おみごとー！ヤッピー！！まだまだ倍にしちゃう！？'
    ]);
  }
  if (streak >= 5) {
    return `ヤッピー！！${streak}れんしょう！神がかってきたよー！ルーレットスタート！`;
  }
  if (streak >= 3) {
    return `やったねー！${streak}れんしょう！コンボばいりつアップ！ルーレットまわるよ！`;
  }
  return pick([
    'ヤッピー！！キミのかちー！ルーレットスタート！',
    'やったね！おみごとー！数字ルーレットいくよー！',
    'うわーっ、やられたー！ヤッピー！ルーレットまわるよ！'
  ]);
}

export function getDrawLine(drawStreak) {
  if (drawStreak >= 3) {
    return `うそっ！？${drawStreak}回れんぞくあいこ！つぎ勝ったらボーナスだよ！あーい、こーで、しょーっ！`;
  }
  if (drawStreak === 2) {
    return 'おっ！2回れんぞくあいこ！息ぴったりだね！あーい、こーで、しょーっ！';
  }
  return pick([
    'あーい、こーで、しょーっ！',
    'おなじ手だー！あーい、こーで、しょーっ！',
    'もういっかい！あーい、こーで、しょーっ！'
  ]);
}

export function getLoseLine(isDoubleUp, history = [], aiMode = 'fair') {
  if (isDoubleUp) {
    return pick([
      'ズコーッ！あちゃー、ダブルアップしっぱい！でもナイスチャレンジ！',
      'ズコーッ！よくばりすぎたかな〜？またつぎリベンジしよう！'
    ]);
  }
  // たまに統計ツッコミを入れる！
  const comment = getStatsTeaseComment(history, aiMode);
  if (comment && Math.random() < 0.42) {
    return `ズコーッ！${comment}`;
  }
  return pick([
    'ズコーッ！わたしの勝ちー！どんまいどんまい！',
    'ズコーッ！あちゃー、ざんねん！もう1回勝負だー！',
    'ズコーッ！えっへん、よみきったよー！つぎは負けないでね！',
    'ズコーッ！ジャックポットがまた貯まったよ！つぎこそヤッピーだ！'
  ]);
}

export function getRouletteResultLine(baseVal, totalWon, isJackpot, isBig, isReversed) {
  if (isJackpot) {
    return `ジャックポットー！！ヤッピー！！なんと${totalWon}まい大当たりー！！伝説たんじょうだよー！！`;
  }
  if (isReversed) {
    return `うそぴょーん！逆かいてん大当たり！ヤッピー！${totalWon}まいゲットー！`;
  }
  if (isBig) {
    return `フィーバー！！ヤッピー！！すごい数字が出たよ！${totalWon}まいゲット！`;
  }
  return pick([
    `ヤッピー！${totalWon}まいゲット！ダブルアップで2ばいに挑戦する？`,
    `${totalWon}まい当たり！そのままもらう？それとも倍々チャレンジ？`
  ]);
}

export function getPayoutLine(amount, history = [], aiMode = 'fair') {
  const comment = getStatsTeaseComment(history, aiMode);
  if (amount >= 40) {
    return `ジャラジャラ〜！${amount}まいはらいだし！ヤッピー！！大金持ちだね！`;
  }
  if (comment && Math.random() < 0.35) {
    return `${amount}まいゲット！${comment}`;
  }
  return pick([
    `チャリンチャリーン！${amount}まいお受け取り〜！ヤッピー！`,
    `${amount}まいゲット！つぎの勝負もいくよー！`
  ]);
}

/**
 * プレイ履歴を観察して、じゃんけんちゃんらしい楽しい統計ツッコミを返す
 */
export function getStatsTeaseComment(history, aiMode) {
  const n = history.length;
  if (n < 5) return null;

  if (n === 10 || n === 20 || n === 30) {
    return `ちょうど${n}回しょうぶしたよ！履歴ボタンでグラフ見てみない？`;
  }

  // 直近5回で同じ手が3回以上続いているかチェック
  const recent = history.slice(-5);
  const counts = { gu: 0, choki: 0, pa: 0 };
  recent.forEach(r => counts[r.playerHand]++);
  for (const h of ['gu', 'choki', 'pa']) {
    if (counts[h] >= 4) {
      return `あれっ？さいきん「${HAND_META[h].label}」ばっかり出してない？バレてるよー！`;
    }
  }

  if (aiMode !== 'fair' && n >= 8 && Math.random() < 0.5) {
    return 'ねえねえ、わたしの出し方のクセ、履歴グラフから見ぬけるかな〜？';
  }

  return null;
}
