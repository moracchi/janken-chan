/**
 * じゃんけんちゃん - 履歴＆統計学習スタジオモーダル
 * 「かんたん（小学生）」／「くわしく（中高生・大人）」切替対応
 */

import { HANDS, HAND_META, AI_MODES, MYSTERY_CANDIDATES, judgeJanken } from './ai-engine.js';
import {
  computeStatistics,
  renderDonutChartSVG,
  renderLawOfLargeNumbersSVG
} from './stats-engine.js';

export class StatsModalController {
  constructor({ getHistory, getAi, onResetHistory, onMysterySolvedBonus }) {
    this.getHistory = getHistory;
    this.getAi = getAi;
    this.onResetHistory = onResetHistory;
    this.onMysterySolvedBonus = onMysterySolvedBonus;

    this.easyMode = true; // true: かんたん / false: くわしく
    this.activeTab = 'overview'; // overview | law | lab | history
    this.lawChartMode = 'win'; // win | hands
    this.matrixType = 'playerToCpu'; // playerToCpu | cpuToCpu
    this.historyFilter = 'all'; // all | win | draw | lose | gu | choki | pa
    this.quizFeedback = '';

    // 大数の法則ミニ実験用（プレイ履歴を汚さない独立データ）
    this.simHistory = [];

    this.modalEl = document.getElementById('modal-stats');
    this.bodyEl = document.getElementById('stats-modal-body');
    this.easyBtn = document.getElementById('level-btn-easy');
    this.detailBtn = document.getElementById('level-btn-detail');
    this.tabBtns = Array.from(document.querySelectorAll('.stats-tab'));

    this._bindStaticControls();
  }

  _bindStaticControls() {
    this.easyBtn.addEventListener('click', () => {
      this.easyMode = true;
      this.easyBtn.classList.add('active');
      this.detailBtn.classList.remove('active');
      this.render();
    });

    this.detailBtn.addEventListener('click', () => {
      this.easyMode = false;
      this.detailBtn.classList.add('active');
      this.easyBtn.classList.remove('active');
      this.render();
    });

    this.tabBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        this.activeTab = btn.dataset.statsTab;
        this.tabBtns.forEach(b => b.classList.toggle('active', b === btn));
        this.render();
      });
    });
  }

  open(tab = null) {
    if (tab) {
      this.activeTab = tab;
      this.tabBtns.forEach(b => b.classList.toggle('active', b.dataset.statsTab === tab));
    }
    this.quizFeedback = '';
    this.render();
    this.modalEl.classList.remove('hidden');
  }

  render() {
    const history = this.getHistory();
    const stats = computeStatistics(history);

    switch (this.activeTab) {
      case 'overview':
        this.bodyEl.innerHTML = this._renderOverview(stats);
        break;
      case 'law':
        this.bodyEl.innerHTML = this._renderLawTab(stats);
        this._bindLawTabEvents();
        break;
      case 'lab':
        this.bodyEl.innerHTML = this._renderLabTab(stats);
        this._bindLabTabEvents();
        break;
      case 'history':
        this.bodyEl.innerHTML = this._renderHistoryTab(history);
        this._bindHistoryTabEvents(history);
        break;
    }
  }

  /* =========================================================================
     タブ1：📊 グラフ＆勝率
  ========================================================================= */
  _renderOverview(s) {
    const easy = this.easyMode;
    const discoveryText = this._buildDiscoveryTip(s, easy);

    const kpiHtml = `
      <div class="stat-kpi-row">
        <div class="stat-kpi">
          <div class="stat-kpi-label">${easy ? 'あそんだ回数' : '総試行数 (N)'}</div>
          <div class="stat-kpi-num">${s.total}回</div>
        </div>
        <div class="stat-kpi">
          <div class="stat-kpi-label">${easy ? 'かったわりあい' : '勝率 (あいこ除)'}</div>
          <div class="stat-kpi-num">${easy ? s.winRateAll.toFixed(1) : s.winRateDecided.toFixed(1)}%</div>
        </div>
        <div class="stat-kpi">
          <div class="stat-kpi-label">${easy ? 'さいこう連勝' : '最大連勝記録'}</div>
          <div class="stat-kpi-num">${s.maxStreak}連</div>
        </div>
        <div class="stat-kpi">
          <div class="stat-kpi-label">${easy ? '1回さいこうメダル' : '最大獲得枚数'}</div>
          <div class="stat-kpi-num">${s.bestSingleWin}枚</div>
        </div>
      </div>
    `;

    // 勝敗ドーナツ
    const donutCard = `
      <div class="stat-card">
        <h3>${easy ? '🍩 かち・あいこ・まけ の わりあい' : '🍩 勝敗分布（理論値：各 33.3%）'}</h3>
        <div class="donut-wrap">
          ${renderDonutChartSVG(s.wins, s.draws, s.losses, easy)}
          <div class="donut-legend">
            <div class="legend-item">
              <span class="legend-swatch" style="background:#ff5277;"></span>
              <span>かち：${s.wins}回（${s.winRateAll.toFixed(1)}%）</span>
            </div>
            <div class="legend-item">
              <span class="legend-swatch" style="background:#ffd54f;"></span>
              <span>あいこ：${s.draws}回（${s.drawRate.toFixed(1)}%）</span>
            </div>
            <div class="legend-item">
              <span class="legend-swatch" style="background:#5c9dff;"></span>
              <span>まけ：${s.losses}回（${s.loseRate.toFixed(1)}%）</span>
            </div>
            ${
              !easy
                ? `<div style="font-size:0.78rem; color:#93c5fd; margin-top:4px;">
                     ※あいこを除いた実質勝率：<strong>${s.winRateDecided.toFixed(1)}%</strong>（理論値 50.0%）
                   </div>`
                : ''
            }
          </div>
        </div>
      </div>
    `;

    // 手ごとの勝率（「何を出して勝ったか」が一目瞭然！）
    const handWinRows = HANDS.map(h => {
      const m = HAND_META[h];
      const d = s.byPlayerHand[h];
      const rate = d.total > 0 ? (d.win / d.total) * 100 : 0;
      const decided = d.win + d.lose;
      const decidedRate = decided > 0 ? (d.win / decided) * 100 : 0;
      const detailSub = easy
        ? `${d.win}勝 / ${d.total}回（勝率 ${rate.toFixed(0)}%）`
        : `${d.win}勝 ${d.draw}分 ${d.lose}敗（総合 ${rate.toFixed(1)}% / 実質 ${decidedRate.toFixed(1)}%）`;

      return `
        <div class="bar-row">
          <div class="bar-row-head">
            <span>${m.emoji} ${m.label} を出したとき</span>
            <span style="color:#ffe066;">${detailSub}</span>
          </div>
          <div class="bar-track">
            <div class="bar-fill" style="width:${rate.toFixed(1)}%; background:${m.color};"></div>
            <div class="bar-theory-marker" title="理論値 33.3%"></div>
          </div>
        </div>
      `;
    }).join('');

    const handWinCard = `
      <div class="stat-card">
        <h3>
          <span>${easy ? '🏆 どの手で いっぱい勝った？' : '🏆 自分の手別 勝率分析'}</span>
          <span style="font-size:0.74rem; color:#00e5ff;">│ 水色線＝33.3%</span>
        </h3>
        ${handWinRows}
      </div>
    `;

    // 自分 vs じゃんけんちゃん の出し手分布比較
    const buildDistBars = (counts, title) => {
      const rows = HANDS.map(h => {
        const m = HAND_META[h];
        const c = counts[h];
        const pct = s.total > 0 ? (c / s.total) * 100 : 0;
        const diff = pct - 33.33;
        const diffTxt = !easy && s.total > 0 ? ` (${diff >= 0 ? '+' : ''}${diff.toFixed(1)}pt)` : '';
        return `
          <div class="bar-row">
            <div class="bar-row-head">
              <span>${m.emoji} ${m.label}</span>
              <span>${c}回（${pct.toFixed(1)}%${diffTxt}）</span>
            </div>
            <div class="bar-track">
              <div class="bar-fill" style="width:${pct.toFixed(1)}%; background:${m.color};"></div>
              <div class="bar-theory-marker" title="理論値 33.3%"></div>
            </div>
          </div>
        `;
      }).join('');
      return `
        <div class="stat-card">
          <h3>${title}</h3>
          ${rows}
        </div>
      `;
    };

    return `
      ${kpiHtml}
      <div class="stat-tip-box">💡 <strong>${easy ? 'データからの発見！' : '統計サマリー：'}</strong> ${discoveryText}</div>
      <div class="stat-grid-2">
        ${donutCard}
        ${handWinCard}
      </div>
      <div class="stat-grid-2">
        ${buildDistBars(s.playerCounts, easy ? '✋ キミが出した手の回数' : '✋ プレイヤー出し手分布')}
        ${buildDistBars(s.cpuCounts, easy ? '🤖 じゃんけんちゃんが出した手' : '🤖 相手（CPU）出し手分布')}
      </div>
    `;
  }

  _buildDiscoveryTip(s, easy) {
    if (s.total === 0) {
      return easy
        ? 'まだしょうぶしていないよ！まずは5回くらい じゃんけんして グラフを見てみよう！'
        : 'まだデータがありません。まずは10回ほど対戦すると、割合や偏りの分析が始まります。';
    }
    const msgs = [];
    if (s.bestPlayerHand) {
      const m = HAND_META[s.bestPlayerHand];
      msgs.push(
        easy
          ? `いま一番勝てているキミの手は「${m.emoji}${m.label}」（${s.byPlayerHand[s.bestPlayerHand].win}勝・${s.bestPlayerHandRate.toFixed(0)}%）だよ！`
          : `最も勝率が高い手は「${m.emoji}${m.label}」（${s.bestPlayerHandRate.toFixed(1)}%）です。`
      );
    }
    if (s.total >= 6 && s.topCpuHand) {
      const topPct = (s.cpuCounts[s.topCpuHand] / s.total) * 100;
      const m = HAND_META[s.topCpuHand];
      const counterM = HAND_META[m.losesTo];
      if (topPct >= 44) {
        msgs.push(
          easy
            ? `おっ！？じゃんけんちゃんは「${m.emoji}${m.label}」を ${topPct.toFixed(0)}% も出してるよ！「${counterM.emoji}${counterM.label}」を出すと勝ちやすいかも！？`
            : `相手は「${m.label}」が ${topPct.toFixed(1)}% と高め（χ²=${s.chiSquare.toFixed(2)}）。次は「${counterM.label}」の期待値が上がっている可能性があります。`
        );
      } else {
        msgs.push(
          easy
            ? 'いまのところ グー・チョキ・パーは バランスよく出ているよ！'
            : `相手の手の全体分布は比較的均等です（χ²=${s.chiSquare.toFixed(2)}, p=${s.chiPApprox.toFixed(2)}）。連続パターンは「クセ発見ラボ」でチェック！`
        );
      }
    }
    return msgs.join(' ');
  }

  /* =========================================================================
     タブ2：📈 だいすうの法則
  ========================================================================= */
  _renderLawTab(s) {
    const easy = this.easyMode;
    const simStats = computeStatistics(this.simHistory);

    const explain = easy
      ? 'じゃんけんは、グー・チョキ・パーの3つがあるから、ほんとうは <strong>33.3%（3回に1回）</strong> ずつ出るはずだよ。少ない回数だとバラバラだけど、<strong>たくさん回数をかさねるほど 33.3% の水色ラインに ピタッと近づく</strong>ふしぎなルールを「<strong>大数（たいすう）の法則</strong>」っていうよ！'
      : '独立同分布（公平ランダム）な試行では、試行回数 N が大きくなるほど標本比率（経験確率）が理論確率 1/3 ≈ 33.3% に収束します（<strong>大数の法則：Law of Large Numbers</strong>）。下の自分のグラフや、高速シミュレーション実験で収束のスピードを観察してみましょう。';

    return `
      <div class="stat-tip-box">📚 ${explain}</div>

      <div class="stat-card">
        <h3>
          <span>${easy ? '📈 キミのこれまでのグラフ' : '📈 実プレイ履歴の累積推移'}（${s.total}回）</span>
          <div style="display:flex; gap:6px;">
            <button type="button" class="pill-action-btn ${this.lawChartMode === 'win' ? 'active' : ''}" data-law-mode="win">勝率</button>
            <button type="button" class="pill-action-btn ${this.lawChartMode === 'hands' ? 'active' : ''}" data-law-mode="hands">相手の手(3色)</button>
          </div>
        </h3>
        ${renderLawOfLargeNumbersSVG(s.series, this.lawChartMode)}
        <div style="margin-top:6px; font-size:0.78rem; color:#b6c2e2; display:flex; flex-wrap:wrap; gap:12px;">
          ${
            this.lawChartMode === 'win'
              ? '<span><strong style="color:#ff5277;">━━</strong> キミの勝率</span><span><strong style="color:#00e5ff;">┄┄</strong> 理論値 33.3%</span>'
              : '<span><strong style="color:#ff4d6d;">━━</strong> グー</span><span><strong style="color:#ffd54f;">━━</strong> チョキ</span><span><strong style="color:#38bdf8;">━━</strong> パー</span><span><strong style="color:#00e5ff;">┄┄</strong> 理論値 33.3%</span>'
          }
        </div>
      </div>

      <div class="stat-card">
        <h3>
          <span>⚡ ${easy ? 'ミニ実験：もし100回・500回やったらどうなる？' : 'モンテカルロ実験：公平ランダムの収束テスト'}</span>
          <span style="font-size:0.82rem; color:#ffe066;">実験回数：${simStats.total}回</span>
        </h3>
        <p style="margin:0 0 8px; font-size:0.84rem; color:#cbd5f5;">
          ${easy ? '※キミのゲーム履歴は変わらないよ！ボタンを連打してグラフがどう変わるか見てみよう！' : '※プレイ履歴とは独立した純粋ランダム試行です。Nが増えるほど分散が小さくなり33.3%へ収束します。'}
        </p>
        <div class="sim-controls">
          <button type="button" class="pill-action-btn primary" data-sim-add="10">+10回 実験</button>
          <button type="button" class="pill-action-btn primary" data-sim-add="50">+50回 実験</button>
          <button type="button" class="pill-action-btn gold" data-sim-add="200">+200回 実験！</button>
          <button type="button" class="pill-action-btn" data-sim-reset="1">リセット</button>
        </div>
        ${renderLawOfLargeNumbersSVG(simStats.series, 'hands')}
        ${
          simStats.total > 0
            ? `<div style="margin-top:8px; font-size:0.84rem; color:#e0f2fe; display:flex; flex-wrap:wrap; gap:12px;">
                 <span>✊ グー: <strong>${((simStats.cpuCounts.gu / simStats.total) * 100).toFixed(1)}%</strong></span>
                 <span>✌️ チョキ: <strong>${((simStats.cpuCounts.choki / simStats.total) * 100).toFixed(1)}%</strong></span>
                 <span>🖐️ パー: <strong>${((simStats.cpuCounts.pa / simStats.total) * 100).toFixed(1)}%</strong></span>
                 <span>🏆 勝率: <strong>${simStats.winRateAll.toFixed(1)}%</strong></span>
               </div>`
            : ''
        }
      </div>
    `;
  }

  _bindLawTabEvents() {
    this.bodyEl.querySelectorAll('[data-law-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.lawChartMode = btn.dataset.lawMode;
        this.render();
      });
    });

    this.bodyEl.querySelectorAll('[data-sim-add]').forEach(btn => {
      btn.addEventListener('click', () => {
        const count = Number(btn.dataset.simAdd) || 10;
        for (let i = 0; i < count; i++) {
          const p = HANDS[Math.floor(Math.random() * 3)];
          const c = HANDS[Math.floor(Math.random() * 3)];
          this.simHistory.push({
            playerHand: p,
            cpuHand: c,
            result: judgeJanken(p, c),
            medalsWon: 0,
            bet: 1
          });
        }
        if (this.simHistory.length > 1000) {
          this.simHistory = this.simHistory.slice(-1000);
        }
        this.render();
      });
    });

    this.bodyEl.querySelector('[data-sim-reset]')?.addEventListener('click', () => {
      this.simHistory = [];
      this.render();
    });
  }

  /* =========================================================================
     タブ3：🔍 クセ発見ラボ（条件付き確率・カイ二乗検定・期待値・クイズ）
  ========================================================================= */
  _renderLabTab(s) {
    const easy = this.easyMode;
    const ai = this.getAi();

    // 偏り判定（カイ二乗検定）
    let biasLabel = '';
    let biasColor = '#7dd3fc';
    if (s.biasLevel === 'insufficient') {
      biasLabel = easy ? 'あと少し遊んでね（6回〜判定！）' : 'サンプル不足（N ≧ 6 で検定開始）';
    } else if (s.biasLevel === 'fair') {
      biasLabel = easy ? '◎ ばっちり公平っぽい！（偏りなし）' : '帰無仮説を棄却できず（均等と矛盾なし）';
      biasColor = '#4ade80';
    } else if (s.biasLevel === 'slight') {
      biasLabel = easy ? '⚠️ ちょっとクセがあるかも！？' : '有意な偏りあり（p < 0.05）';
      biasColor = '#ffd54f';
    } else {
      biasLabel = easy ? '🚨 かなり強いクセを発見！！' : '強い有意差あり（p < 0.01・ほぼ確実に偏りあり）';
      biasColor = '#ff5277';
    }

    // 3×3 遷移行列テーブル
    const mat = this.matrixType === 'playerToCpu' ? s.prevPlayerToCpu : s.prevCpuToCpu;
    const rowTitle =
      this.matrixType === 'playerToCpu'
        ? easy ? 'まえのキミの手' : '前回プレイヤー'
        : easy ? 'まえのちゃんの手' : '前回CPU';

    const matrixRows = HANDS.map(prevH => {
      const row = mat[prevH];
      const cells = HANDS.map(nextH => {
        const cnt = row[nextH];
        const pct = row.total > 0 ? (cnt / row.total) * 100 : 0;
        const isHot = row.total >= 3 && pct >= 48;
        return `<td class="${isHot ? 'matrix-cell-hot' : ''}">${cnt}回<br><small>${pct.toFixed(0)}%</small></td>`;
      }).join('');
      return `
        <tr>
          <th>${HAND_META[prevH].emoji} ${HAND_META[prevH].label}</th>
          ${cells}
        </tr>
      `;
    }).join('');

    // 連続パターン手がかりサマリー
    const tr = s.transitionRates;
    const patternSummary =
      tr.total >= 4
        ? `<div style="margin-top:10px; font-size:0.84rem; display:grid; grid-template-columns:repeat(3,1fr); gap:8px;">
             <div class="stat-kpi"><div class="stat-kpi-label">まねっこ率</div><div class="stat-kpi-num" style="font-size:1.15rem; color:${tr.copycat >= 48 ? '#ff5277' : '#ffe066'}">${tr.copycat.toFixed(0)}%</div></div>
             <div class="stat-kpi"><div class="stat-kpi-label">カウンター率</div><div class="stat-kpi-num" style="font-size:1.15rem; color:${tr.counter >= 48 ? '#ff5277' : '#ffe066'}">${tr.counter.toFixed(0)}%</div></div>
             <div class="stat-kpi"><div class="stat-kpi-label">ぐるぐる率</div><div class="stat-kpi-num" style="font-size:1.15rem; color:${tr.cycle >= 48 ? '#ff5277' : '#ffe066'}">${tr.cycle.toFixed(0)}%</div></div>
           </div>`
        : `<p style="font-size:0.82rem; color:#9fb0d8; margin:8px 0 0;">5回以上あそぶと、連続パターンのパーセントが出るよ！</p>`;

    // ダブルアップ期待値ミニ授業（実測勝率連動！）
    const pWin = s.decided >= 4 ? s.winRateDecided / 100 : 0.5;
    const samplePot = 10;
    const expectedDoubleUp = samplePot * 2 * pWin;
    const evCard = `
      <div class="stat-card">
        <h3>${easy ? '🧮 かけざん＆期待値（きたいち）ミニきょうしつ' : '🧮 ダブルアップの期待値 E(X) 分析'}</h3>
        <p style="margin:0; font-size:0.88rem; line-height:1.55; color:#e2e8f0;">
          ${
            easy
              ? `もし今 <strong>10まい</strong> もっていて、2ばい（20まい）に挑戦すると…<br>
                 公平（勝つ確率 50%）なら <strong>20 × 0.5 ＝ 10まい</strong> で、もらっても挑戦しても平均はおなじ！<br>
                 いまのキミの実測勝率（あいこ抜き <strong>${(pWin * 100).toFixed(0)}%</strong>）で計算すると、期待値は <strong style="color:#ffe066; font-size:1.05rem;">${expectedDoubleUp.toFixed(1)}まい</strong>！${expectedDoubleUp > 10.5 ? ' クセを見ぬいているから挑戦するほどおトクだよ！' : ' 相手のクセを見ぬいて勝率を50%より高くすると、どんどんおトクになるよ！'}`
              : `あいこ再勝負のため、1回のダブルアップ成功確率は <code>p = 勝 / (勝+負)</code>。現在の標本勝率 <code>p = ${(pWin * 100).toFixed(1)}%</code> で 10枚を賭けた場合の期待値は：<br>
                 <code>E(X) = 20 × ${pWin.toFixed(3)} + 0 × ${(1 - pWin).toFixed(3)} = <strong style="color:#ffe066;">${expectedDoubleUp.toFixed(2)} 枚</strong></code>（理論公平時は 10.00 枚）。データ分析で <code>p &gt; 0.5</code> を作れれば期待値がプラスに転じます！`
          }
        </p>
      </div>
    `;

    // なぞのクセ当てクイズ（mysteryモード時）
    let mysteryCard = '';
    if (ai.mode === 'mystery') {
      const optionsHtml = MYSTERY_CANDIDATES.map(id => {
        const m = AI_MODES[id];
        return `<button type="button" class="pill-action-btn gold" data-quiz-guess="${id}">${m.easyName}</button>`;
      }).join('');
      mysteryCard = `
        <div class="stat-card" style="border-color:#ffd54f; background:rgba(70,22,100,0.55);">
          <h3>🕵️ なぞのクセ当てクイズ！（正解で +50メダル！）</h3>
          <p style="margin:0 0 8px; font-size:0.88rem; color:#fff8dc;">
            棒グラフと下の「前の手→つぎの手」表を分析して、いまのじゃんけんちゃんに隠れているクセを当てよう！
          </p>
          <div class="quiz-options-grid">${optionsHtml}</div>
          ${
            this.quizFeedback
              ? `<div style="margin-top:8px; font-weight:900; color:#ffe066;">${this.quizFeedback}</div>`
              : ''
          }
        </div>
      `;
    }

    return `
      ${mysteryCard}
      <div class="stat-card">
        <h3>${easy ? '⚖️ じゃんけんちゃんに クセはあるかな？' : '⚖️ 適合度検定（カイ二乗検定：df = 2）'}</h3>
        <div style="font-size:1.05rem; font-weight:900; color:${biasColor}; margin-bottom:6px;">${biasLabel}</div>
        ${
          !easy
            ? `<div style="font-size:0.84rem; color:#cbd5f5;">
                 χ² 統計量 = <strong>${s.chiSquare.toFixed(2)}</strong>（臨界値 5%: 5.99 / 1%: 9.21） ／ p値 ≈ <strong>${s.chiPApprox.toFixed(3)}</strong><br>
                 ※注意：「まねっこ」「カウンター」「ぐるぐる」のような<strong>連続パターンのクセ</strong>は全体比率が均等になりやすく、下の<strong>条件付き遷移表</strong>で発見できます！
               </div>`
            : `<div style="font-size:0.84rem; color:#cbd5f5;">
                 グー・チョキ・パーの数がどれくらい偏っているかチェックしているよ！「まねっこ」みたいな順番のクセは、下の表を見るとすぐ見つかるよ！
               </div>`
        }
      </div>

      <div class="stat-card">
        <h3>
          <span>${easy ? '🔎 まえの手 → つぎの手 の表' : '🔎 条件付き遷移マトリクス P(次のCPU | 前回)'}</span>
          <div style="display:flex; gap:6px;">
            <button type="button" class="pill-action-btn ${this.matrixType === 'playerToCpu' ? 'active' : ''}" data-mat-type="playerToCpu">キミの前→ちゃん</button>
            <button type="button" class="pill-action-btn ${this.matrixType === 'cpuToCpu' ? 'active' : ''}" data-mat-type="cpuToCpu">ちゃんの前→次</button>
          </div>
        </h3>
        <table class="matrix-table">
          <thead>
            <tr>
              <th>${rowTitle} ＼ つぎのちゃん</th>
              <th>✊ グー</th>
              <th>✌️ チョキ</th>
              <th>🖐️ パー</th>
            </tr>
          </thead>
          <tbody>
            ${matrixRows}
          </tbody>
        </table>
        ${patternSummary}
      </div>

      ${evCard}
    `;
  }

  _bindLabTabEvents() {
    this.bodyEl.querySelectorAll('[data-mat-type]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.matrixType = btn.dataset.matType;
        this.render();
      });
    });

    this.bodyEl.querySelectorAll('[data-quiz-guess]').forEach(btn => {
      btn.addEventListener('click', () => {
        const guess = btn.dataset.quizGuess;
        const ai = this.getAi();
        const actual = ai.mysteryActualMode;
        if (ai.mysterySolved) {
          this.quizFeedback = 'この問題はもうクリア済みだよ！あたらしいなぞのクセにチャレンジしよう！';
          this.render();
          return;
        }
        if (guess === actual) {
          ai.mysterySolved = true;
          this.quizFeedback = `🎉 大正解！！正体は「${AI_MODES[actual].easyName}」でした！名探偵ボーナス +50メダルGET！（次のなぞのクセをセットしたよ！）`;
          this.onMysterySolvedBonus(50);
          ai.rerollMystery();
        } else {
          this.quizFeedback = `おしい！「${AI_MODES[guess].easyName}」じゃないみたい…！グラフや表をもう少し観察して再チャレンジしよう！`;
        }
        this.render();
      });
    });
  }

  /* =========================================================================
     タブ4：📜 しょうぶ履歴一覧（フィルター＆CSV出力）
  ========================================================================= */
  _renderHistoryTab(history) {
    const filters = [
      { id: 'all', label: `ぜんぶ (${history.length})` },
      { id: 'win', label: '🏆 かち' },
      { id: 'draw', label: '🤝 あいこ' },
      { id: 'lose', label: '💧 まけ' },
      { id: 'gu', label: '✊ グー' },
      { id: 'choki', label: '✌️ チョキ' },
      { id: 'pa', label: '🖐️ パー' }
    ];

    const filtered = history
      .slice()
      .reverse()
      .filter(r => {
        if (this.historyFilter === 'all') return true;
        if (['win', 'draw', 'lose'].includes(this.historyFilter)) return r.result === this.historyFilter;
        return r.playerHand === this.historyFilter;
      });

    const filterBtns = filters
      .map(
        f =>
          `<button type="button" class="pill-action-btn ${this.historyFilter === f.id ? 'active' : ''}" data-hist-filter="${f.id}">${f.label}</button>`
      )
      .join('');

    const rowsHtml =
      filtered.length === 0
        ? `<div class="stat-card" style="text-align:center; color:#9fb0d8;">まだ履歴がありません。じゃんけんしてみよう！</div>`
        : filtered
            .slice(0, 150)
            .map(r => {
              const pm = HAND_META[r.playerHand];
              const cm = HAND_META[r.cpuHand];
              const resLabel = r.result === 'win' ? 'かち' : r.result === 'draw' ? 'あいこ' : 'まけ';
              const resClass = r.result === 'win' ? 'res-win' : r.result === 'draw' ? 'res-draw' : 'res-lose';
              const medalStr =
                r.medalsWon > 0
                  ? `<strong style="color:#4ade80;">+${r.medalsWon}枚</strong>`
                  : r.bet > 0
                  ? `<span style="color:#94a3b8;">-${r.bet}枚</span>`
                  : `<span style="color:#fde047;">±0</span>`;
              const modeName = AI_MODES[r.mode]?.name || r.mode;
              const tag = r.isDoubleUp
                ? '🔥2倍戦'
                : r.rouletteBase
                ? `🎰${r.rouletteBase}${r.multiplier > 1 ? `×${r.multiplier}` : ''}`
                : '';

              return `
                <div class="history-row">
                  <div class="history-num">#${r.id}</div>
                  <div>
                    <strong>${pm.emoji}${pm.label}</strong>
                    <span style="color:#94a3b8; margin:0 4px;">vs</span>
                    <span>${cm.emoji}${cm.label}</span>
                    ${tag ? `<span style="margin-left:6px; font-size:0.75rem; color:#ffe066;">${tag}</span>` : ''}
                  </div>
                  <div><span class="res-badge ${resClass}">${resLabel}</span></div>
                  <div class="history-mode-col" style="font-size:0.74rem; color:#93c5fd;">${modeName}</div>
                  <div style="text-align:right;">${medalStr}</div>
                </div>
              `;
            })
            .join('');

    return `
      <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px;">
        <div class="history-filters" style="margin:0;">${filterBtns}</div>
        <div style="display:flex; gap:8px;">
          <button type="button" class="pill-action-btn primary" id="btn-export-csv">📥 CSV保存</button>
          <button type="button" class="pill-action-btn danger" id="btn-reset-history">🗑️ リセット</button>
        </div>
      </div>
      <div class="history-list">${rowsHtml}</div>
    `;
  }

  _bindHistoryTabEvents(history) {
    this.bodyEl.querySelectorAll('[data-hist-filter]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.historyFilter = btn.dataset.histFilter;
        this.render();
      });
    });

    this.bodyEl.querySelector('#btn-export-csv')?.addEventListener('click', () => {
      if (history.length === 0) return;
      const header = ['回数', '日時', '自分の手', '相手の手', '勝敗', 'モード', 'ダブルアップ', 'ルーレット', '倍率', '獲得メダル'];
      const lines = [header.join(',')];
      history.forEach(r => {
        const dt = new Date(r.timestamp).toLocaleString('ja-JP');
        const res = r.result === 'win' ? '勝ち' : r.result === 'draw' ? 'あいこ' : '負け';
        lines.push([
          r.id,
          `"${dt}"`,
          HAND_META[r.playerHand].label,
          HAND_META[r.cpuHand].label,
          res,
          AI_MODES[r.mode]?.name || r.mode,
          r.isDoubleUp ? 'はい' : 'いいえ',
          r.rouletteBase ?? '',
          r.multiplier ?? 1,
          r.medalsWon ?? 0
        ].join(','));
      });
      const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `janken-chan-history-${Date.now()}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    });

    this.bodyEl.querySelector('#btn-reset-history')?.addEventListener('click', () => {
      if (confirm('これまでの勝負履歴をすべてリセットしますか？')) {
        this.onResetHistory();
        this.render();
      }
    });
  }
}
