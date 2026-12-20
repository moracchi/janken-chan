/**
 * じゃんけんちゃん - 統計エンジン＆インタラクティブSVGチャート描画
 * 小学生向け「かんたん」モード〜中高生・大人向け「くわしく」モード対応
 */

import { HANDS, HAND_META } from './ai-engine.js';

/**
 * 履歴配列（古い順）から包括的な統計指標を計算する
 */
export function computeStatistics(history) {
  const total = history.length;
  let wins = 0;
  let losses = 0;
  let draws = 0;
  let maxStreak = 0;
  let currentStreak = 0;
  let totalMedalsWon = 0;
  let totalMedalsNet = 0;
  let bestSingleWin = 0;

  const playerCounts = { gu: 0, choki: 0, pa: 0 };
  const cpuCounts = { gu: 0, choki: 0, pa: 0 };

  // プレイヤーの手ごとの戦績
  const byPlayerHand = {
    gu: { total: 0, win: 0, draw: 0, lose: 0 },
    choki: { total: 0, win: 0, draw: 0, lose: 0 },
    pa: { total: 0, win: 0, draw: 0, lose: 0 }
  };

  // 条件付き遷移行列:
  // prevPlayerToCpu[prevPlayerHand][currCpuHand]
  const prevPlayerToCpu = {
    gu: { gu: 0, choki: 0, pa: 0, total: 0 },
    choki: { gu: 0, choki: 0, pa: 0, total: 0 },
    pa: { gu: 0, choki: 0, pa: 0, total: 0 }
  };

  // prevCpuToCpu[prevCpuHand][currCpuHand]
  const prevCpuToCpu = {
    gu: { gu: 0, choki: 0, pa: 0, total: 0 },
    choki: { gu: 0, choki: 0, pa: 0, total: 0 },
    pa: { gu: 0, choki: 0, pa: 0, total: 0 }
  };

  // 大数の法則：各試行ごとの累積勝率・CPU各手出現率
  const series = [];

  for (let i = 0; i < total; i++) {
    const r = history[i];
    playerCounts[r.playerHand]++;
    cpuCounts[r.cpuHand]++;
    byPlayerHand[r.playerHand].total++;
    byPlayerHand[r.playerHand][r.result]++;

    if (r.result === 'win') {
      wins++;
      currentStreak++;
      if (currentStreak > maxStreak) maxStreak = currentStreak;
    } else if (r.result === 'lose') {
      losses++;
      currentStreak = 0;
    } else {
      draws++;
    }

    const won = r.medalsWon || 0;
    const net = typeof r.netMedals === 'number' ? r.netMedals : (won - (r.bet || 1));
    totalMedalsWon += won;
    totalMedalsNet += net;
    if (won > bestSingleWin) bestSingleWin = won;

    if (i > 0) {
      const prev = history[i - 1];
      prevPlayerToCpu[prev.playerHand][r.cpuHand]++;
      prevPlayerToCpu[prev.playerHand].total++;
      prevCpuToCpu[prev.cpuHand][r.cpuHand]++;
      prevCpuToCpu[prev.cpuHand].total++;
    }

    const n = i + 1;
    series.push({
      n,
      winRate: (wins / n) * 100,
      cpuGuRate: (cpuCounts.gu / n) * 100,
      cpuChokiRate: (cpuCounts.choki / n) * 100,
      cpuPaRate: (cpuCounts.pa / n) * 100
    });
  }

  const decided = wins + losses;
  const winRateAll = total > 0 ? (wins / total) * 100 : 0;
  const drawRate = total > 0 ? (draws / total) * 100 : 0;
  const loseRate = total > 0 ? (losses / total) * 100 : 0;
  const winRateDecided = decided > 0 ? (wins / decided) * 100 : 0;

  // カイ二乗検定（CPUの手の分布が均等 1/3 からどれだけ偏っているか）
  // 自由度 df = 2: 臨界値 p<0.05 => 5.991, p<0.01 => 9.210
  let chiSquare = 0;
  let chiPApprox = 1;
  let biasLevel = 'insufficient'; // insufficient | fair | slight | strong
  if (total >= 6) {
    const expected = total / 3;
    chiSquare = HANDS.reduce((acc, h) => {
      const diff = cpuCounts[h] - expected;
      return acc + (diff * diff) / expected;
    }, 0);
    // df=2 のカイ二乗分布の上側確率は解析的に exp(-x/2)！非常に正確！
    chiPApprox = Math.exp(-chiSquare / 2);
    if (chiSquare >= 9.21) biasLevel = 'strong';
    else if (chiSquare >= 5.99) biasLevel = 'slight';
    else biasLevel = 'fair';
  }

  // 一番勝てている手 / 一番多いCPUの手
  let bestPlayerHand = null;
  let bestPlayerHandRate = -1;
  HANDS.forEach(h => {
    const d = byPlayerHand[h];
    if (d.total >= 1) {
      const rate = (d.win / d.total) * 100;
      if (rate > bestPlayerHandRate || (rate === bestPlayerHandRate && d.win > (bestPlayerHand ? byPlayerHand[bestPlayerHand].win : -1))) {
        bestPlayerHandRate = rate;
        bestPlayerHand = h;
      }
    }
  });

  let topCpuHand = null;
  let topCpuCount = -1;
  HANDS.forEach(h => {
    if (cpuCounts[h] > topCpuCount) {
      topCpuCount = cpuCounts[h];
      topCpuHand = h;
    }
  });

  // 条件付き確率のパターン検出（まねっこ/カウンター/ぐるぐるの手がかり）
  let copycatMatch = 0;
  let counterMatch = 0;
  let cycleMatch = 0;
  const transitionTotal = Math.max(0, total - 1);
  const nextCycle = { gu: 'choki', choki: 'pa', pa: 'gu' };
  for (let i = 1; i < total; i++) {
    const prev = history[i - 1];
    const curr = history[i];
    if (curr.cpuHand === prev.playerHand) copycatMatch++;
    if (curr.cpuHand === HAND_META[prev.playerHand].losesTo) counterMatch++;
    if (curr.cpuHand === nextCycle[prev.cpuHand]) cycleMatch++;
  }

  const transitionRates = {
    total: transitionTotal,
    copycat: transitionTotal > 0 ? (copycatMatch / transitionTotal) * 100 : 0,
    counter: transitionTotal > 0 ? (counterMatch / transitionTotal) * 100 : 0,
    cycle: transitionTotal > 0 ? (cycleMatch / transitionTotal) * 100 : 0
  };

  return {
    total,
    wins,
    losses,
    draws,
    decided,
    winRateAll,
    drawRate,
    loseRate,
    winRateDecided,
    maxStreak,
    totalMedalsWon,
    totalMedalsNet,
    bestSingleWin,
    playerCounts,
    cpuCounts,
    byPlayerHand,
    prevPlayerToCpu,
    prevCpuToCpu,
    series,
    chiSquare,
    chiPApprox,
    biasLevel,
    bestPlayerHand,
    bestPlayerHandRate,
    topCpuHand,
    transitionRates
  };
}

/**
 * ドーナツ円グラフ SVG（勝敗の割合）
 */
export function renderDonutChartSVG(wins, draws, losses, easyMode = true) {
  const total = wins + draws + losses;
  const r = 56;
  const cx = 80;
  const cy = 80;
  const circ = 2 * Math.PI * r;

  if (total === 0) {
    return `
      <svg viewBox="0 0 160 160" class="stat-svg-donut" aria-label="勝敗グラフ">
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="22"/>
        <text x="${cx}" y="${cy + 5}" text-anchor="middle" fill="#b8c4e0" font-size="13" font-weight="700">データなし</text>
      </svg>`;
  }

  const winLen = (wins / total) * circ;
  const drawLen = (draws / total) * circ;
  const loseLen = (losses / total) * circ;

  const winRate = ((wins / total) * 100).toFixed(1);

  return `
    <svg viewBox="0 0 160 160" class="stat-svg-donut" aria-label="勝敗の割合グラフ">
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="22"/>
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#ff5277" stroke-width="22"
        stroke-dasharray="${winLen} ${circ}" stroke-dashoffset="0" transform="rotate(-90 ${cx} ${cy})" />
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#ffd54f" stroke-width="22"
        stroke-dasharray="${drawLen} ${circ}" stroke-dashoffset="${-winLen}" transform="rotate(-90 ${cx} ${cy})" />
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#5c9dff" stroke-width="22"
        stroke-dasharray="${loseLen} ${circ}" stroke-dashoffset="${-(winLen + drawLen)}" transform="rotate(-90 ${cx} ${cy})" />
      <text x="${cx}" y="${cy - 4}" text-anchor="middle" fill="#ffffff" font-size="22" font-weight="900">${winRate}%</text>
      <text x="${cx}" y="${cy + 16}" text-anchor="middle" fill="#ffd54f" font-size="11" font-weight="700">${easyMode ? 'かったわりあい' : '総合勝率'}</text>
    </svg>`;
}

/**
 * 大数の法則：折れ線グラフ SVG（回数 vs 割合%）
 * @param {Array} series computeStatistics の series
 * @param {'win' | 'hands'} mode
 */
export function renderLawOfLargeNumbersSVG(series, mode = 'win') {
  const W = 520;
  const H = 210;
  const padL = 44;
  const padR = 16;
  const padT = 18;
  const padB = 30;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  if (!series || series.length === 0) {
    return `
      <svg viewBox="0 0 ${W} ${H}" class="stat-svg-line">
        <rect x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" rx="8" fill="rgba(10,16,36,0.65)" stroke="rgba(255,255,255,0.12)"/>
        <text x="${W / 2}" y="${H / 2 + 4}" text-anchor="middle" fill="#9fb0d8" font-size="14" font-weight="700">1回以上あそぶと グラフが描かれるよ！</text>
      </svg>`;
  }

  const maxN = Math.max(series.length, 5);
  const xOf = n => padL + ((n - 1) / Math.max(1, maxN - 1)) * plotW;
  const yOf = pct => padT + plotH - (Math.min(100, Math.max(0, pct)) / 100) * plotH;

  // グリッド線
  const yTicks = [0, 33.3, 50, 100];
  let gridHtml = '';
  yTicks.forEach(t => {
    const y = yOf(t);
    const isTheory = t === 33.3;
    gridHtml += `
      <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}"
        stroke="${isTheory ? '#00e5ff' : 'rgba(255,255,255,0.12)'}"
        stroke-width="${isTheory ? 1.8 : 1}"
        ${isTheory ? 'stroke-dasharray="6 4"' : ''} />
      <text x="${padL - 6}" y="${y + 4}" text-anchor="end"
        fill="${isTheory ? '#00e5ff' : '#8fa2cc'}" font-size="${isTheory ? 10 : 10}" font-weight="${isTheory ? 800 : 600}">
        ${isTheory ? '33.3%' : `${t}%`}
      </text>`;
  });

  // X軸目盛り
  const xStep = maxN <= 10 ? 1 : maxN <= 30 ? 5 : maxN <= 100 ? 20 : Math.ceil(maxN / 5);
  let xTickHtml = '';
  for (let n = 1; n <= maxN; n += xStep) {
    const x = xOf(n);
    xTickHtml += `<text x="${x}" y="${H - 8}" text-anchor="middle" fill="#8fa2cc" font-size="10">${n}回</text>`;
  }
  if (series.length > 1) {
    xTickHtml += `<text x="${xOf(series.length)}" y="${H - 8}" text-anchor="middle" fill="#ffd54f" font-size="10" font-weight="700">${series.length}回</text>`;
  }

  const buildPath = key =>
    series.map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${xOf(pt.n).toFixed(1)} ${yOf(pt[key]).toFixed(1)}`).join(' ');

  let linesHtml = '';
  if (mode === 'win') {
    const path = buildPath('winRate');
    const last = series[series.length - 1];
    linesHtml = `
      <path d="${path}" fill="none" stroke="#ff5277" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
      <circle cx="${xOf(last.n)}" cy="${yOf(last.winRate)}" r="5" fill="#ff5277" stroke="#fff" stroke-width="2" />
      <text x="${Math.min(xOf(last.n), W - 56)}" y="${Math.max(padT + 14, yOf(last.winRate) - 10)}" fill="#ff8fa7" font-size="11" font-weight="800">${last.winRate.toFixed(1)}%</text>`;
  } else {
    const pGu = buildPath('cpuGuRate');
    const pChoki = buildPath('cpuChokiRate');
    const pPa = buildPath('cpuPaRate');
    const last = series[series.length - 1];
    linesHtml = `
      <path d="${pGu}" fill="none" stroke="#ff4d6d" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
      <path d="${pChoki}" fill="none" stroke="#ffd54f" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
      <path d="${pPa}" fill="none" stroke="#38bdf8" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
      <circle cx="${xOf(last.n)}" cy="${yOf(last.cpuGuRate)}" r="4" fill="#ff4d6d" stroke="#fff" stroke-width="1.5" />
      <circle cx="${xOf(last.n)}" cy="${yOf(last.cpuChokiRate)}" r="4" fill="#ffd54f" stroke="#fff" stroke-width="1.5" />
      <circle cx="${xOf(last.n)}" cy="${yOf(last.cpuPaRate)}" r="4" fill="#38bdf8" stroke="#fff" stroke-width="1.5" />`;
  }

  return `
    <svg viewBox="0 0 ${W} ${H}" class="stat-svg-line" aria-label="大数の法則グラフ">
      <rect x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" rx="8" fill="rgba(8,14,34,0.75)" stroke="rgba(255,255,255,0.14)"/>
      ${gridHtml}
      ${xTickHtml}
      ${linesHtml}
    </svg>`;
}
