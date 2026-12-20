/**
 * じゃんけんちゃん - メインゲームコントローラ
 * レトロ筐体『ジャンケンマン』ベース × リッチ数字演出 × 統計学習アプリ
 */

import { SoundEngine } from './sound-engine.js';
import { JankenAI, AI_MODES, HAND_META, judgeJanken } from './ai-engine.js';
import { LedHandDisplay } from './led-display.js';
import { ParticleSystem } from './particles.js';
import {
  getStartLine,
  getWinLine,
  getDrawLine,
  getLoseLine,
  getRouletteResultLine,
  getPayoutLine
} from './dialogue.js';
import { StatsModalController } from './stats-modal.js';

const STORAGE_KEY = 'janken_chan_save_v1';

// 12灯 円形数字ルーレットの配列（時計回り、12時方向=0番がJP！）
const ROULETTE_SLOTS = [
  { id: 0, label: 'JP', value: 'JP', tier: 'tier-jp', weight: 4 },
  { id: 1, label: '1', value: 1, tier: 'tier-low', weight: 16 },
  { id: 2, label: '2', value: 2, tier: 'tier-low', weight: 14 },
  { id: 3, label: '4', value: 4, tier: 'tier-mid', weight: 11 },
  { id: 4, label: '1', value: 1, tier: 'tier-low', weight: 15 },
  { id: 5, label: '7', value: 7, tier: 'tier-high', weight: 9 },
  { id: 6, label: '2', value: 2, tier: 'tier-low', weight: 13 },
  { id: 7, label: '10', value: 10, tier: 'tier-high', weight: 7 },
  { id: 8, label: '1', value: 1, tier: 'tier-low', weight: 15 },
  { id: 9, label: '4', value: 4, tier: 'tier-mid', weight: 11 },
  { id: 10, label: '2', value: 2, tier: 'tier-low', weight: 13 },
  { id: 11, label: '20', value: 20, tier: 'tier-high', weight: 5 }
];

const MASCOT_IMAGES = {
  normal: './assets/images/janken-chan-normal.jpg',
  happy: './assets/images/janken-chan-happy.jpg',
  lose: './assets/images/janken-chan-lose.jpg',
  draw: './assets/images/janken-chan-draw.jpg',
  fever: './assets/images/janken-chan-fever.jpg'
};

const MAX_DOUBLEUP_STEPS = 5;

class JankenChanApp {
  constructor() {
    this.sound = new SoundEngine();
    this.ai = new JankenAI();
    this.led = new LedHandDisplay(document.getElementById('led-hand-display'));
    this.particles = new ParticleSystem(
      document.getElementById('particle-canvas'),
      './assets/images/janken-medal.jpg'
    );

    // ゲーム状態
    this.phase = 'idle'; // idle | playing | roulette | doubleup_choice | doubleup_ready | payout
    this.credit = 30;
    this.jackpot = 50;
    this.streak = 0;
    this.drawStreak = 0;
    this.feverGauge = 0; // 0..100
    this.feverTurnsLeft = 0; // >0 でスーパーフィーバー中！
    this.luckyMultiplier = 1; // 勝負前の予告倍率 (1, 2, 3)

    // ダブルアップ関連
    this.pendingWin = 0;
    this.doubleUpStep = 0;
    this.activeRoundRecord = null; // 獲得メダルを紐づける直近勝利レコード

    // プレイ履歴（古い順）
    this.history = [];

    // DOM参照キャッシュ
    this.els = {
      cabinet: document.getElementById('cabinet'),
      patrolLeft: document.getElementById('patrol-left'),
      patrolRight: document.getElementById('patrol-right'),
      modeLabel: document.getElementById('current-mode-label'),
      historyBadge: document.getElementById('history-count-badge'),
      creditVal: document.getElementById('credit-value'),
      jackpotVal: document.getElementById('jackpot-value'),
      streakVal: document.getElementById('streak-value'),
      streakMultChip: document.getElementById('streak-mult-chip'),
      feverTitle: document.getElementById('fever-title-text'),
      feverPct: document.getElementById('fever-pct-text'),
      feverFill: document.getElementById('fever-bar-fill'),
      chanceBanner: document.getElementById('chance-banner'),
      chanceBannerText: document.getElementById('chance-banner-text'),
      rouletteRing: document.getElementById('roulette-ring'),
      ledScreenLabel: document.getElementById('led-screen-label'),
      ledHandName: document.getElementById('led-hand-name'),
      mathOverlay: document.getElementById('math-overlay'),
      mathFormula: document.getElementById('math-formula'),
      mathTotal: document.getElementById('math-total'),
      lampWin: document.getElementById('lamp-win'),
      lampDraw: document.getElementById('lamp-draw'),
      lampLose: document.getElementById('lamp-lose'),
      mascotFrame: document.getElementById('mascot-frame'),
      mascotImg: document.getElementById('mascot-img'),
      mascotBadge: document.getElementById('mascot-mood-badge'),
      speechText: document.getElementById('speech-text'),
      lastPlayerHand: document.getElementById('last-player-hand'),
      lastCpuHand: document.getElementById('last-cpu-hand'),
      jankenPanel: document.getElementById('janken-buttons-panel'),
      deckGuide: document.getElementById('deck-guide-text'),
      doubleUpPanel: document.getElementById('doubleup-choice-panel'),
      potCurrent: document.getElementById('pot-current-num'),
      potNext: document.getElementById('pot-next-num'),
      doubleUpStepBadge: document.getElementById('doubleup-step-badge'),
      payoutBtnSub: document.getElementById('payout-btn-sub'),
      doubleUpBtnSub: document.getElementById('doubleup-btn-sub'),
      handButtons: Array.from(document.querySelectorAll('.arcade-btn[data-hand]')),
      btnVoice: document.getElementById('btn-toggle-voice'),
      voiceIcon: document.getElementById('voice-icon'),
      voiceLabel: document.getElementById('voice-label'),
      btnSfx: document.getElementById('btn-toggle-sfx'),
      sfxIcon: document.getElementById('sfx-icon'),
      sfxLabel: document.getElementById('sfx-label'),
      btnRefill: document.getElementById('btn-refill-coins'),
      btnOpenStats: document.getElementById('btn-open-stats'),
      btnOpenModes: document.getElementById('btn-open-modes'),
      modalModes: document.getElementById('modal-modes'),
      modeCardsGrid: document.getElementById('mode-cards-grid')
    };

    this.rouletteLampEls = [];
    this.statsModal = new StatsModalController({
      getHistory: () => this.history,
      getAi: () => this.ai,
      onResetHistory: () => this.resetHistory(),
      onMysterySolvedBonus: (bonus) => this.grantMysteryBonus(bonus)
    });

    this._preloadImages();
    this._loadState();
    this._buildRouletteRing();
    this._bindEvents();
    this._rollNextLuckyChance(false);
    this._syncAllUI();
  }

  _preloadImages() {
    Object.values(MASCOT_IMAGES).forEach(src => {
      const img = new Image();
      img.src = src;
    });
  }

  _loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (typeof saved.credit === 'number') this.credit = Math.max(0, saved.credit);
      if (typeof saved.jackpot === 'number') this.jackpot = Math.max(50, saved.jackpot);
      if (typeof saved.streak === 'number') this.streak = Math.max(0, saved.streak);
      if (typeof saved.feverGauge === 'number') this.feverGauge = Math.min(100, Math.max(0, saved.feverGauge));
      if (typeof saved.feverTurnsLeft === 'number') this.feverTurnsLeft = Math.max(0, saved.feverTurnsLeft);
      if (Array.isArray(saved.history)) this.history = saved.history.slice(-1000);
      if (saved.aiMode && AI_MODES[saved.aiMode]) {
        this.ai.setMode(saved.aiMode);
      }
    } catch (_) {
      // ignore corrupted storage
    }
  }

  _saveState() {
    try {
      const payload = {
        credit: this.credit,
        jackpot: this.jackpot,
        streak: this.streak,
        feverGauge: this.feverGauge,
        feverTurnsLeft: this.feverTurnsLeft,
        aiMode: this.ai.mode,
        history: this.history.slice(-1000)
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (_) {
      // ignore storage quota errors
    }
  }

  /**
   * 12個の数字ランプを円周上に正確に配置する
   */
  _buildRouletteRing() {
    const ring = this.els.rouletteRing;
    ring.innerHTML = '';
    this.rouletteLampEls = [];
    const radiusPct = 42.5; // 外周リングの中心位置(%)

    ROULETTE_SLOTS.forEach((slot, idx) => {
      const angleDeg = idx * 30 - 90; // 0番が真上（12時方向）
      const rad = (angleDeg * Math.PI) / 180;
      const x = 50 + radiusPct * Math.cos(rad);
      const y = 50 + radiusPct * Math.sin(rad);

      const el = document.createElement('div');
      el.className = `roulette-lamp ${slot.tier}`;
      el.style.left = `${x.toFixed(2)}%`;
      el.style.top = `${y.toFixed(2)}%`;
      el.dataset.slotId = String(idx);
      this._renderLampText(el, slot);
      ring.appendChild(el);
      this.rouletteLampEls.push(el);
    });
  }

  _renderLampText(el, slot) {
    const isFever = this.feverTurnsLeft > 0;
    if (slot.value === 'JP') {
      el.innerHTML = isFever
        ? `<span>JP</span><span class="lamp-sub">×2!</span>`
        : `<span>JP</span><span class="lamp-sub">★</span>`;
    } else {
      const shown = isFever ? slot.value * 2 : slot.value;
      el.innerHTML = isFever
        ? `<span>${shown}</span><span class="lamp-sub">2倍</span>`
        : `<span>${shown}</span>`;
    }
  }

  _refreshRouletteLabels() {
    ROULETTE_SLOTS.forEach((slot, idx) => {
      if (this.rouletteLampEls[idx]) {
        this._renderLampText(this.rouletteLampEls[idx], slot);
      }
    });
  }

  _bindEvents() {
    // 初回タッチでiPadのオーディオを確実にアンロック
    const unlockOnce = () => {
      this.sound.unlock();
      window.removeEventListener('pointerdown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce, { passive: true });

    // グー・チョキ・パーボタン
    this.els.handButtons.forEach((btn, idx) => {
      btn.addEventListener('click', () => {
        this.sound.unlock();
        const hand = btn.dataset.hand;
        this.handlePlayerHand(hand, idx);
      });
    });

    // ダブルアップ選択
    document.getElementById('btn-take-payout').addEventListener('click', () => {
      this.sound.unlock();
      if (this.phase === 'doubleup_choice') {
        this.executePayout();
      }
    });

    document.getElementById('btn-try-doubleup').addEventListener('click', () => {
      this.sound.unlock();
      if (this.phase === 'doubleup_choice') {
        this.enterDoubleUpBattle();
      }
    });

    // 音声ON/OFF
    this.els.btnVoice.addEventListener('click', () => {
      this.sound.unlock();
      const next = !this.sound.voiceEnabled;
      this.sound.setVoiceEnabled(next);
      this.els.btnVoice.classList.toggle('active', next);
      this.els.btnVoice.setAttribute('aria-pressed', String(next));
      this.els.voiceIcon.textContent = next ? '🗣️' : '🤐';
      this.els.voiceLabel.textContent = next ? 'セリフON' : 'セリフOFF';
      if (next) this.sound.speak('セリフ、オンになったよ！');
    });

    this.els.btnSfx.addEventListener('click', () => {
      this.sound.unlock();
      const next = !this.sound.sfxEnabled;
      this.sound.setSfxEnabled(next);
      this.els.btnSfx.classList.toggle('active', next);
      this.els.btnSfx.setAttribute('aria-pressed', String(next));
      this.els.sfxIcon.textContent = next ? '🔊' : '🔇';
      this.els.sfxLabel.textContent = next ? '音ON' : '音OFF';
      if (next) this.sound.playCoinInsert();
    });

    // コインおこづかい補充
    this.els.btnRefill.addEventListener('click', () => {
      this.sound.unlock();
      this.refillCoins(20);
    });

    // 履歴・とうけいモーダル
    this.els.btnOpenStats.addEventListener('click', () => {
      this.sound.unlock();
      this.sound.playButtonPress(2);
      this.statsModal.open();
    });

    // モード切替モーダル
    this.els.btnOpenModes.addEventListener('click', () => {
      this.sound.unlock();
      this.sound.playButtonPress(1);
      this._openModeModal();
    });

    // モーダル閉じるボタン＆背景クリック
    document.querySelectorAll('[data-close-modal]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-close-modal');
        document.getElementById(id)?.classList.add('hidden');
      });
    });

    document.querySelectorAll('.modal-backdrop').forEach(backdrop => {
      backdrop.addEventListener('click', e => {
        if (e.target === backdrop) {
          backdrop.classList.add('hidden');
        }
      });
    });
  }

  _openModeModal() {
    const grid = this.els.modeCardsGrid;
    grid.innerHTML = '';
    Object.values(AI_MODES).forEach(m => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `mode-card ${this.ai.mode === m.id ? 'selected' : ''}`;
      card.innerHTML = `
        <div class="mode-card-top">
          <span class="mode-card-title">${m.easyName}</span>
          <span class="mode-card-badge">${m.badge}</span>
        </div>
        <div class="mode-card-desc">${m.shortDesc}</div>
        <div style="margin-top:6px; font-size:0.76rem; color:#93c5fd;">💡 ${m.hint}</div>
      `;
      card.addEventListener('click', () => {
        this.ai.setMode(m.id);
        this.sound.playCoinInsert();
        this._syncModeBadge();
        this._saveState();
        this.els.modalModes.classList.add('hidden');
        this._setMascot('normal', 'モード変更');
        const msg =
          m.id === 'mystery'
            ? '「なぞのクセ」モードにしたよ！いっぱい遊んで、履歴グラフから正体を見やぶってね！'
            : `「${m.easyName}」モードに チェンジしたよ！さあ しょうぶだー！`;
        this._say(msg, true);
      });
      grid.appendChild(card);
    });
    this.els.modalModes.classList.remove('hidden');
  }

  _syncModeBadge() {
    const m = AI_MODES[this.ai.mode];
    this.els.modeLabel.textContent = m ? m.easyName : 'ふつう（ばっちり公平）';
  }

  getStreakMultiplier() {
    if (this.streak >= 7) return 5;
    if (this.streak >= 5) return 3;
    if (this.streak >= 3) return 2;
    if (this.streak === 2) return 1.5;
    return 1;
  }

  _syncAllUI() {
    this._syncModeBadge();
    this.els.historyBadge.textContent = String(this.history.length);
    this.els.creditVal.textContent = String(this.credit);
    this.els.jackpotVal.textContent = String(this.jackpot);
    this.els.streakVal.textContent = String(this.streak);
    const mult = this.getStreakMultiplier();
    this.els.streakMultChip.textContent = `×${mult}`;

    // フィーバー表示
    const isFever = this.feverTurnsLeft > 0;
    this.els.cabinet.classList.toggle('fever-active', isFever);
    this._setPatrol(isFever);
    if (isFever) {
      this.els.feverTitle.textContent = `🌈 FEVER のこり${this.feverTurnsLeft}回`;
      this.els.feverPct.textContent = '×2!';
      this.els.feverFill.style.width = '100%';
    } else {
      this.els.feverTitle.textContent = '⚡ FEVER';
      this.els.feverPct.textContent = `${this.feverGauge}%`;
      this.els.feverFill.style.width = `${this.feverGauge}%`;
    }
    this._refreshRouletteLabels();
    this._updateChanceBanner();
  }

  _setPatrol(active) {
    this.els.patrolLeft.classList.toggle('active', active);
    this.els.patrolRight.classList.toggle('active', active);
  }

  _setResultLamps(state) {
    this.els.lampWin.classList.toggle('lit', state === 'win');
    this.els.lampDraw.classList.toggle('lit', state === 'draw');
    this.els.lampLose.classList.toggle('lit', state === 'lose');
  }

  _setMascot(mood, badgeText = '') {
    const src = MASCOT_IMAGES[mood] || MASCOT_IMAGES.normal;
    if (this.els.mascotImg.getAttribute('src') !== src) {
      this.els.mascotImg.setAttribute('src', src);
    }
    if (badgeText) this.els.mascotBadge.textContent = badgeText;
    this.els.mascotFrame.classList.remove('bounce');
    void this.els.mascotFrame.offsetWidth;
    this.els.mascotFrame.classList.add('bounce');
  }

  _say(text, speakNow = true, speakOpts = {}) {
    this.els.speechText.textContent = text;
    if (speakNow) {
      this.sound.speak(text, speakOpts);
    }
  }

  _setButtonsEnabled(enabled) {
    this.els.handButtons.forEach(b => {
      b.disabled = !enabled;
    });
  }

  _animateCounter(el, fromVal, toVal, durationMs = 420) {
    if (fromVal === toVal) {
      el.textContent = String(toVal);
      return;
    }
    const start = performance.now();
    el.classList.add('pop-bump');
    const step = now => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = Math.round(fromVal + (toVal - fromVal) * eased);
      el.textContent = String(current);
      if (t < 1) {
        requestAnimationFrame(step);
      } else {
        el.textContent = String(toVal);
        setTimeout(() => el.classList.remove('pop-bump'), 120);
      }
    };
    requestAnimationFrame(step);
  }

  _rollNextLuckyChance(allowLucky = true) {
    if (!allowLucky || this.feverTurnsLeft > 0) {
      this.luckyMultiplier = 1;
      return;
    }
    const r = Math.random();
    if (r < 0.08) this.luckyMultiplier = 3;
    else if (r < 0.28) this.luckyMultiplier = 2;
    else this.luckyMultiplier = 1;
  }

  _updateChanceBanner() {
    const banner = this.els.chanceBanner;
    const textEl = this.els.chanceBannerText;
    if (this.phase === 'doubleup_ready' || this.phase === 'doubleup_choice') {
      banner.classList.add('is-hot');
      textEl.textContent = `🔥 ダブルアップ勝負！ 勝てば ${this.pendingWin * 2} まい ゲット！ 🔥`;
      return;
    }
    if (this.feverTurnsLeft > 0) {
      banner.classList.add('is-hot');
      textEl.textContent = `🌈 スーパーフィーバー中！ ルーレット数字ぜんぶ ×2ばい（のこり${this.feverTurnsLeft}回）🌈`;
      return;
    }
    if (this.drawStreak >= 2) {
      banner.classList.add('is-hot');
      textEl.textContent = `⚡ ${this.drawStreak}回れんぞく あいこ中！ つぎ勝つと +${this.drawStreak * 4}まい ボーナス！ ⚡`;
      return;
    }
    if (this.luckyMultiplier >= 2) {
      banner.classList.add('is-hot');
      textEl.textContent = `⚡ ラッキーチャンス発生！ つぎ勝つと ルーレット ×${this.luckyMultiplier}ばい！ ⚡`;
      return;
    }
    if (this.streak >= 2) {
      banner.classList.add('is-hot');
      textEl.textContent = `🔥 ${this.streak}れんしょう中！ コンボ倍率 ×${this.getStreakMultiplier()} 発動中！ 🔥`;
      return;
    }
    banner.classList.remove('is-hot');
    textEl.textContent = '✨ 1まい とうにゅう！ グー・チョキ・パーを タップしてね ✨';
  }

  refillCoins(amount = 20) {
    const prev = this.credit;
    this.credit += amount;
    this.sound.playCoinInsert();
    this._animateCounter(this.els.creditVal, prev, this.credit, 350);
    this.particles.spawnMedalShower(10);
    this.particles.spawnFloatingNumber(`+${amount} まい！`, '#ffe066');
    this._setMascot('happy', 'おこづかい補充');
    this._say(`おこづかいメダル ${amount}まい ほじゅうしたよ！たくさん遊んでね！`, true);
    this._saveState();
  }

  grantMysteryBonus(bonus = 50) {
    const prev = this.credit;
    this.credit += bonus;
    this.sound.playJackpotFanfare();
    this._animateCounter(this.els.creditVal, prev, this.credit, 650);
    this.particles.spawnConfettiBurst(80);
    this.particles.spawnMedalShower(28);
    this.particles.spawnFloatingNumber(`クイズ正解 +${bonus}!!`, '#00e5ff', null, null, 1.15);
    this._setMascot('fever', '名探偵！');
    this._say(`ヤッピー！！データからクセを見やぶったね！名探偵ボーナス ${bonus}まい プレゼント！`, true);
    this._saveState();
  }

  resetHistory() {
    this.history = [];
    this.streak = 0;
    this.drawStreak = 0;
    this.els.historyBadge.textContent = '0';
    this.els.streakVal.textContent = '0';
    this.els.streakMultChip.textContent = '×1';
    this.els.lastPlayerHand.textContent = '-';
    this.els.lastCpuHand.textContent = '-';
    this._saveState();
    this._say('履歴をスッキリ リセットしたよ！あたらしくデータ集めしよう！', true);
  }

  /**
   * メインのじゃんけんボタン押下ハンドラ（通常戦 & ダブルアップ戦 共通）
   */
  async handlePlayerHand(playerHand, handIdx) {
    if (this.phase !== 'idle' && this.phase !== 'doubleup_ready') return;

    const isDoubleUp = this.phase === 'doubleup_ready';

    // 通常戦の初手（あいこ再戦時はコイン不要！）のみ1枚消費
    let bet = 0;
    if (!isDoubleUp && this.drawStreak === 0) {
      if (this.credit <= 0) {
        this.refillCoins(20);
        return;
      }
      bet = 1;
      const prevCredit = this.credit;
      this.credit -= 1;
      this._animateCounter(this.els.creditVal, prevCredit, this.credit, 160);
    }

    this.phase = 'playing';
    this._setButtonsEnabled(false);
    this._setResultLamps(null);
    this.els.mathOverlay.classList.add('hidden');
    this._clearRouletteHighlights();

    this.sound.playButtonPress(handIdx);

    // かけ声とLEDシャッフル演出
    const startSpeech = isDoubleUp
      ? 'いくよー！2ばい勝負、じゃーん、けーん、ぽん！'
      : this.drawStreak > 0
      ? 'あーい、こーで、しょーっ！'
      : getStartLine(this.feverTurnsLeft > 0, this.luckyMultiplier, this.streak);

    this._setMascot(this.feverTurnsLeft > 0 ? 'fever' : 'normal', isDoubleUp ? '2倍勝負！' : '勝負中！');
    this._say(startSpeech, true, { rate: 1.24, pitch: 1.36 });
    this.els.ledScreenLabel.textContent = isDoubleUp ? 'DOUBLE UP!' : 'JAN-KEN...';
    this.els.ledHandName.textContent = '・・・';
    this.led.startShuffle(85);
    this.sound.playStartJingle();

    // 480msドキドキ待機してCPUの手を確定！
    await this._sleep(520);

    const cpuHand = this.ai.chooseHand(this.history);
    const result = judgeJanken(playerHand, cpuHand);

    // LEDドットマトリクスに相手の手をバシッと表示
    this.led.show(cpuHand, result === 'win' && this.feverTurnsLeft > 0);
    this.els.ledScreenLabel.textContent = 'ポン！！';
    this.els.ledHandName.textContent = `${HAND_META[cpuHand].emoji} ${HAND_META[cpuHand].label}`;
    this.els.lastPlayerHand.textContent = `${HAND_META[playerHand].emoji}${HAND_META[playerHand].label}`;
    this.els.lastCpuHand.textContent = `${HAND_META[cpuHand].emoji}${HAND_META[cpuHand].label}`;

    // 統計用の対戦レコードを作成して履歴に追加
    const record = {
      id: this.history.length + 1,
      timestamp: Date.now(),
      playerHand,
      cpuHand,
      result,
      mode: this.ai.mode,
      isDoubleUp,
      bet,
      rouletteBase: null,
      multiplier: 1,
      medalsWon: 0,
      netMedals: -bet
    };
    this.history.push(record);
    this.els.historyBadge.textContent = String(this.history.length);

    // ジャックポット積立＆フィーバーゲージ上昇
    const prevJp = this.jackpot;
    if (result === 'lose') this.jackpot += 5;
    else if (result === 'draw') this.jackpot += 3;
    else this.jackpot += 2;
    this._animateCounter(this.els.jackpotVal, prevJp, this.jackpot, 280);

    if (this.feverTurnsLeft === 0) {
      const gain = result === 'win' ? 22 : result === 'draw' ? 18 : 12;
      this.feverGauge = Math.min(100, this.feverGauge + gain);
    }

    // 結果分岐
    if (result === 'draw') {
      await this._handleDraw(isDoubleUp);
    } else if (result === 'lose') {
      await this._handleLose(isDoubleUp);
    } else {
      await this._handleWin(isDoubleUp, record);
    }

    this._saveState();
  }

  async _handleDraw(isDoubleUp) {
    this.drawStreak += 1;
    this._setResultLamps('draw');
    this.sound.playDrawSound(this.drawStreak);
    this._setMascot('draw', `あいこ ${this.drawStreak}回!`);
    this._say(getDrawLine(this.drawStreak), true, { pitch: 1.38, rate: 1.18 });
    this.particles.spawnFloatingNumber(
      this.drawStreak >= 2 ? `あいこ ${this.drawStreak}回目！` : 'あいこ！',
      '#fde047'
    );

    this._syncAllUI();
    await this._sleep(420);

    // あいこなのでそのままもう1回ボタンを押せる！
    this.phase = isDoubleUp ? 'doubleup_ready' : 'idle';
    this.els.deckGuide.textContent = isDoubleUp
      ? `🔥 あいこ！ もう1回 ${this.pendingWin * 2}まい をかけた勝負！`
      : `⚡ あいこで再勝負！（コイン不要・${this.drawStreak}回目）`;
    this._setButtonsEnabled(true);
  }

  async _handleLose(isDoubleUp) {
    this._setResultLamps('lose');
    this.sound.playLoseZuko();
    this._setMascot('lose', 'ズコーッ！');
    this.els.cabinet.classList.remove('shake-zuko');
    void this.els.cabinet.offsetWidth;
    this.els.cabinet.classList.add('shake-zuko');

    const lostPot = isDoubleUp ? this.pendingWin : 0;
    this.particles.spawnFloatingNumber(
      isDoubleUp ? `ズコーッ！(-${lostPot})` : 'ズコーッ！',
      '#60a5fa'
    );

    this.streak = 0;
    this.drawStreak = 0;
    this.pendingWin = 0;
    this.doubleUpStep = 0;
    this.activeRoundRecord = null;

    // フィーバーターンの消費または100%発動チェック
    this._advanceFeverAfterRound();

    this._say(getLoseLine(isDoubleUp, this.history, this.ai.mode), true, { pitch: 1.12, rate: 1.08 });

    await this._sleep(560);
    this._returnToIdle();
  }

  async _handleWin(isDoubleUp, record) {
    this._setResultLamps('win');

    if (isDoubleUp) {
      // ダブルアップ勝利！2倍だ！！
      this.doubleUpStep += 1;
      this.pendingWin *= 2;
      this.streak += 1;
      this.drawStreak = 0;

      if (this.activeRoundRecord) {
        this.activeRoundRecord.medalsWon = this.pendingWin;
        this.activeRoundRecord.netMedals = this.pendingWin - (this.activeRoundRecord.bet || 1);
      }

      this._setPatrol(true);
      this.sound.playRouletteHit(true);
      this.particles.spawnConfettiBurst(55);
      this.particles.spawnFloatingNumber(`×2 成功！ ${this.pendingWin}まい!!`, '#ffe066', null, null, 1.15);
      this._setMascot('fever', `${this.doubleUpStep}連続2倍！`);
      this._say(getWinLine(this.streak, true), true, { pitch: 1.44, rate: 1.18 });
      this._syncAllUI();

      await this._sleep(950);

      if (this.doubleUpStep >= MAX_DOUBLEUP_STEPS) {
        // 最大5連続達成！自動的に豪華払い出し！
        this.sound.playJackpotFanfare();
        this.particles.spawnConfettiBurst(100);
        this._say(`すごすぎる！！5れんぞくダブルアップ完全せいば！！${this.pendingWin}まい ぜんぶあげるよー！`, true);
        await this._sleep(1000);
        await this.executePayout();
      } else {
        this._showDoubleUpChoice();
      }
      return;
    }

    // 通常戦の勝利 → 12灯数字ルーレット演出へ！
    this.streak += 1;
    const savedDrawStreak = this.drawStreak;
    this.drawStreak = 0;
    this.activeRoundRecord = record;

    this._setPatrol(true);
    this.sound.playWinFanfare(this.streak);
    this._setMascot(this.feverTurnsLeft > 0 ? 'fever' : 'happy', 'ヤッピー！');
    this._say(getWinLine(this.streak, false), true, { pitch: 1.4, rate: 1.16 });
    this._syncAllUI();

    await this._sleep(680);
    await this._runRouletteSequence(savedDrawStreak, record);
  }

  /**
   * 12灯数字ルーレット高速回転→減速→（たまに逆回転リバース！）→掛け算ポップアップ演出
   */
  async _runRouletteSequence(savedDrawStreak, record) {
    this.phase = 'roulette';
    const isFever = this.feverTurnsLeft > 0;
    this.els.ledScreenLabel.textContent = 'ROULETTE!!';
    this.led.show('star', isFever);

    // 重み付きで当選スロットを選択（フィーバー中は高配当率アップ！）
    const weights = ROULETTE_SLOTS.map(s => {
      if (!isFever) return s.weight;
      return s.tier === 'tier-high' || s.tier === 'tier-jp' ? s.weight * 1.8 : s.weight;
    });
    const totalW = weights.reduce((a, b) => a + b, 0);
    let pickR = Math.random() * totalW;
    let targetIdx = 0;
    for (let i = 0; i < weights.length; i++) {
      pickR -= weights[i];
      if (pickR <= 0) {
        targetIdx = i;
        break;
      }
    }

    const targetSlot = ROULETTE_SLOTS[targetIdx];
    const isHighSlot = targetSlot.tier === 'tier-high' || targetSlot.tier === 'tier-jp';
    // 高配当マスのとき28%の確率で「1マス行き過ぎ→逆回転ピタリ！」の激アツ演出！
    const doReverseSurprise = isHighSlot && Math.random() < 0.28;
    const firstStopIdx = doReverseSurprise ? (targetIdx + 1) % 12 : targetIdx;

    const laps = 3; // 3周＋ターゲット
    const totalSteps = laps * 12 + firstStopIdx;

    let currentIdx = 0;
    for (let step = 0; step <= totalSteps; step++) {
      currentIdx = step % 12;
      this._highlightRouletteLamp(currentIdx, false);
      const slotNow = ROULETTE_SLOTS[currentIdx];
      this.sound.playRouletteTick(step, slotNow.tier === 'tier-jp' || slotNow.tier === 'tier-high');

      // 徐々に減速してドキドキ感を高めるイージング
      const progress = step / totalSteps;
      let delay = 48;
      if (progress > 0.65) delay = 85;
      if (progress > 0.80) delay = 140;
      if (progress > 0.90) delay = 225;
      if (progress > 0.96) delay = 320;
      await this._sleep(delay);
    }

    // 逆回転サプライズ演出！
    if (doReverseSurprise) {
      await this._sleep(460);
      this.sound.playReverseSurprise();
      this.els.chanceBannerText.textContent = '⚡ キュインッ！！ うそぴょ〜ん逆回転！！ ⚡';
      this.els.chanceBanner.classList.add('is-hot');
      await this._sleep(160);
      this._highlightRouletteLamp(targetIdx, true);
    } else {
      this._highlightRouletteLamp(targetIdx, true);
    }

    // 獲得メダル計算（掛け算のワクワクをそのまま数式で魅せる！）
    const isJackpot = targetSlot.value === 'JP';
    const baseNum = isJackpot ? this.jackpot : targetSlot.value;
    const feverMul = isFever ? 2 : 1;
    const streakMul = this.getStreakMultiplier();
    const luckyMul = this.luckyMultiplier;
    const drawBonus = savedDrawStreak >= 2 ? savedDrawStreak * 4 : 0;

    let totalMul = feverMul * streakMul * luckyMul;
    let totalWon = Math.ceil(baseNum * totalMul) + drawBonus;

    // 数式テキストを組み立て
    const parts = [isJackpot ? `JP ${baseNum}` : `${baseNum}`];
    if (feverMul > 1) parts.push(`×${feverMul}(FEVER)`);
    if (streakMul > 1) parts.push(`×${streakMul}(連勝)`);
    if (luckyMul > 1) parts.push(`×${luckyMul}(ラッキー)`);
    let formulaStr = parts.join(' ');
    if (drawBonus > 0) formulaStr += ` + ${drawBonus}(あいこ)`;
    formulaStr += ' ＝';

    // JP当選時はジャックポットをリセット
    if (isJackpot) {
      const oldJp = this.jackpot;
      this.jackpot = 50;
      this._animateCounter(this.els.jackpotVal, oldJp, 50, 500);
    }

    // レコード更新
    record.rouletteBase = isJackpot ? `JP(${baseNum})` : baseNum;
    record.multiplier = Number(totalMul.toFixed(1));
    record.medalsWon = totalWon;
    record.netMedals = totalWon - (record.bet || 1);

    // 派手なお祝いエフェクト＆掛け算ポップアップ
    const isBig = isJackpot || baseNum >= 7 || totalWon >= 15;
    this.els.mathFormula.textContent = formulaStr;
    this.els.mathTotal.textContent = `+${totalWon} まい!!`;
    this.els.mathOverlay.classList.remove('hidden');

    if (isJackpot) {
      this.sound.playJackpotFanfare();
      this.particles.spawnConfettiBurst(110);
      this.particles.spawnMedalShower(40);
      this._setMascot('fever', 'JACKPOT!!');
    } else if (isBig) {
      this.sound.playRouletteHit(true);
      this.particles.spawnConfettiBurst(60);
      this.particles.spawnMedalShower(18);
      this._setMascot('fever', '大当たり!!');
    } else {
      this.sound.playRouletteHit(false);
      this.particles.spawnFloatingNumber(`+${totalWon} まい！`, '#ffe066');
      this._setMascot('happy', 'ヤッピー！');
    }

    this._say(
      getRouletteResultLine(baseNum, totalWon, isJackpot, isBig, doReverseSurprise),
      true,
      { pitch: isBig ? 1.45 : 1.36, rate: 1.15 }
    );

    this.pendingWin = totalWon;
    this.doubleUpStep = 0;

    await this._sleep(1150);
    this._showDoubleUpChoice();
  }

  _highlightRouletteLamp(activeIdx, isWinner = false) {
    this.rouletteLampEls.forEach((el, idx) => {
      el.classList.toggle('is-lit', idx === activeIdx);
      el.classList.toggle('is-winner', isWinner && idx === activeIdx);
    });
  }

  _clearRouletteHighlights() {
    this.rouletteLampEls.forEach(el => {
      el.classList.remove('is-lit', 'is-winner');
    });
  }

  _showDoubleUpChoice() {
    this.phase = 'doubleup_choice';
    this.els.potCurrent.textContent = String(this.pendingWin);
    this.els.potNext.textContent = String(this.pendingWin * 2);
    this.els.doubleUpStepBadge.textContent = `ダブルアップ ${this.doubleUpStep + 1}回目（最大${MAX_DOUBLEUP_STEPS}回・勝てば2ばい！）`;
    this.els.payoutBtnSub.textContent = `+${this.pendingWin}まい かくとく`;
    this.els.doubleUpBtnSub.textContent = `勝てば ${this.pendingWin * 2}まいに！`;

    this.els.jankenPanel.classList.add('hidden');
    this.els.doubleUpPanel.classList.remove('hidden');
    this._updateChanceBanner();
  }

  enterDoubleUpBattle() {
    this.phase = 'doubleup_ready';
    this.sound.playDoubleUpReady();
    this.els.mathOverlay.classList.add('hidden');
    this.els.doubleUpPanel.classList.add('hidden');
    this.els.jankenPanel.classList.remove('hidden');
    this.els.deckGuide.classList.add('is-doubleup');
    this.els.deckGuide.textContent = `🔥 ${this.pendingWin}まい → 勝てば ${this.pendingWin * 2}まい！ 手をえらんでね！`;
    this._setButtonsEnabled(true);
    this._setMascot('draw', '2倍チャレンジ!');
    this._say(`うぉーっ！${this.pendingWin * 2}まいをかけた ダブルアップ勝負だ！なにを出す？`, true, { pitch: 1.4, rate: 1.18 });
    this._updateChanceBanner();
  }

  async executePayout() {
    this.phase = 'payout';
    const amount = this.pendingWin;
    this.pendingWin = 0;
    this.doubleUpStep = 0;

    this.els.doubleUpPanel.classList.add('hidden');
    this.els.jankenPanel.classList.remove('hidden');
    this._setButtonsEnabled(false);

    const prevCredit = this.credit;
    this.credit += amount;

    this.sound.playMedalPayout(amount);
    this._animateCounter(this.els.creditVal, prevCredit, this.credit, Math.min(1100, 320 + amount * 14));
    this.particles.spawnMedalShower(Math.min(48, Math.max(10, amount)));
    this.particles.spawnFloatingNumber(`+${amount} まい GET!`, '#4ade80', null, null, 1.1);

    this._setMascot('happy', `+${amount}まい!`);
    this._say(getPayoutLine(amount, this.history, this.ai.mode), true);

    // フィーバーターンの更新＆100%到達チェック
    this._advanceFeverAfterRound();
    this._saveState();

    await this._sleep(850);
    this._returnToIdle();
  }

  _advanceFeverAfterRound() {
    if (this.feverTurnsLeft > 0) {
      this.feverTurnsLeft -= 1;
      if (this.feverTurnsLeft === 0) {
        this.feverGauge = 0;
      }
    } else if (this.feverGauge >= 100) {
      // 100%到達 → スーパーフィーバー3ターン突入！
      this.feverTurnsLeft = 3;
      this.feverGauge = 100;
      this.sound.playFeverStart();
      this.particles.spawnConfettiBurst(85);
      this.particles.spawnFloatingNumber('🌈 SUPER FEVER!! ×2', '#00e5ff', null, null, 1.2);
      this._setMascot('fever', 'FEVER突入!!');
      this._say('フィーバーゲージ満タン！！スーパーフィーバータイム突入だよ！3回あいだルーレットぜんぶ2ばい！！', true, {
        pitch: 1.45,
        rate: 1.18
      });
    }
  }

  _returnToIdle() {
    this.phase = 'idle';
    this.activeRoundRecord = null;
    this.els.mathOverlay.classList.add('hidden');
    this.els.doubleUpPanel.classList.add('hidden');
    this.els.jankenPanel.classList.remove('hidden');
    this.els.deckGuide.classList.remove('is-doubleup');
    this.els.deckGuide.textContent = '1まい とうにゅう！ すきな手を タップしてね';
    this._rollNextLuckyChance(true);
    this._syncAllUI();
    this._setButtonsEnabled(true);
    if (this.feverTurnsLeft === 0) {
      this._setPatrol(false);
    }
  }

  _sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__jankenApp = new JankenChanApp();
});
