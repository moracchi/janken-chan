/**
 * じゃんけんちゃん - サウンド＆ボイスエンジン
 * Web Audio API によるレトロ筐体効果音シンセ + Web Speech API による楽しいセリフ読み上げ
 * iPad Safari のオーディオアンロック仕様に完全対応
 */

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.sfxEnabled = true;
    this.voiceEnabled = true;
    this.unlocked = false;
    this.jaVoice = null;
    this._initVoices();
  }

  _initVoices() {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const pickVoice = () => {
      const voices = window.speechSynthesis.getVoices() || [];
      const jaVoices = voices.filter(v => v.lang && v.lang.toLowerCase().startsWith('ja'));
      if (jaVoices.length === 0) return;
      // iPad/iOSやモダン環境で明るく自然な日本語女性声を優先
      const preferredNames = ['Kyoko', 'O-ren', 'Nanami', 'Haruka', 'Google 日本語', 'Sayaka'];
      for (const name of preferredNames) {
        const found = jaVoices.find(v => v.name.includes(name));
        if (found) {
          this.jaVoice = found;
          return;
        }
      }
      this.jaVoice = jaVoices[0];
    };
    pickVoice();
    window.speechSynthesis.onvoiceschanged = pickVoice;
  }

  /**
   * 最初のユーザータップ時に呼び出してAudioContextとSpeechSynthesisをアンロック
   */
  unlock() {
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
      if (!this.unlocked && this.ctx) {
        // 無音バッファを再生してiOS Safariの音声制限を解除
        const buffer = this.ctx.createBuffer(1, 1, 22050);
        const src = this.ctx.createBufferSource();
        src.buffer = buffer;
        src.connect(this.ctx.destination);
        src.start(0);
        this.unlocked = true;
      }
    } catch (_) {
      // ignore audio unlock errors
    }
  }

  setSfxEnabled(enabled) {
    this.sfxEnabled = enabled;
  }

  setVoiceEnabled(enabled) {
    this.voiceEnabled = enabled;
    if (!enabled && 'speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch (_) {}
    }
  }

  /**
   * セリフを楽しいトーンで読み上げ
   * @param {string} text
   * @param {object} opts { pitch, rate, interrupt }
   */
  speak(text, opts = {}) {
    if (!this.voiceEnabled || !text) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const { pitch = 1.32, rate = 1.12, interrupt = true } = opts;
      if (interrupt) {
        window.speechSynthesis.cancel();
      }
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'ja-JP';
      if (this.jaVoice) utter.voice = this.jaVoice;
      utter.pitch = pitch;
      utter.rate = rate;
      utter.volume = 1.0;
      window.speechSynthesis.speak(utter);
    } catch (_) {
      // SpeechSynthesis unavailable
    }
  }

  _ensureCtx() {
    if (!this.sfxEnabled) return null;
    if (!this.ctx) this.unlock();
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _playTone(freq, startTime, duration, type = 'square', gainPeak = 0.14, freqEnd = null) {
    const ctx = this.ctx;
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    if (freqEnd !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), startTime + duration);
    }
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(gainPeak, startTime + Math.min(0.015, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  /** ボタンを押した時のカチッ・ピコッ音 */
  playButtonPress(handIndex = 0) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = [523.25, 659.25, 783.99]; // C5, E5, G5
    const base = freqs[handIndex % 3];
    this._playTone(base, now, 0.08, 'triangle', 0.22, base * 1.35);
    this._playTone(base * 2, now + 0.02, 0.07, 'sine', 0.12);
  }

  /** コイン投入音「チャリーン♪」 */
  playCoinInsert() {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this._playTone(987.77, now, 0.09, 'square', 0.11); // B5
    this._playTone(1318.51, now + 0.075, 0.28, 'square', 0.13); // E6
    this._playTone(2637.02, now + 0.075, 0.22, 'sine', 0.08); // E7 shimmer
  }

  /** じゃんけん開始リズム音「ジャン・ケン・ポン！」 */
  playStartJingle() {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [
      { f: 523.25, t: 0.0, d: 0.12 },
      { f: 659.25, t: 0.14, d: 0.12 },
      { f: 783.99, t: 0.28, d: 0.16 },
      { f: 1046.5, t: 0.44, d: 0.22 }
    ];
    notes.forEach(n => {
      this._playTone(n.f, now + n.t, n.d, 'square', 0.1);
      this._playTone(n.f * 0.5, now + n.t, n.d, 'triangle', 0.12);
    });
  }

  /** 勝った時のファンファーレ「ヤッピー！」 */
  playWinFanfare(streak = 1) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const boost = Math.min(streak - 1, 5) * 20;
    const notes = [
      { f: 523.25 + boost, t: 0.00, d: 0.10 },
      { f: 659.25 + boost, t: 0.09, d: 0.10 },
      { f: 783.99 + boost, t: 0.18, d: 0.10 },
      { f: 1046.5 + boost, t: 0.27, d: 0.30 }
    ];
    notes.forEach(n => {
      this._playTone(n.f, now + n.t, n.d, 'square', 0.11);
      this._playTone(n.f * 1.5, now + n.t, n.d * 0.8, 'triangle', 0.08);
    });
  }

  /** あいこ音（コミカルに弾む音） */
  playDrawSound(drawCount = 1) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const pitchMul = 1 + Math.min(drawCount - 1, 4) * 0.08;
    this._playTone(440 * pitchMul, now, 0.11, 'triangle', 0.18, 660 * pitchMul);
    this._playTone(587.33 * pitchMul, now + 0.12, 0.14, 'square', 0.10, 740 * pitchMul);
  }

  /** 負け音「ズコーッ！」（トロンボーン急降下＋コケ音） */
  playLoseZuko() {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    // ズッ
    this._playTone(392.0, now, 0.12, 'sawtooth', 0.12, 349.23);
    // コーーッ（コミカルなスライドダウン）
    this._playTone(329.63, now + 0.13, 0.42, 'sawtooth', 0.14, 110.0);
    this._playTone(311.13, now + 0.13, 0.42, 'square', 0.07, 98.0);
    // 最後にポコン！
    this._playTone(130.81, now + 0.52, 0.12, 'triangle', 0.20, 70.0);
  }

  /** ルーレット回転ティック音（ランプが1マス進むごと） */
  playRouletteTick(stepIndex = 0, isSpecial = false) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const scale = [523.25, 587.33, 659.25, 698.46, 783.99, 880.0, 987.77, 1046.5];
    const freq = isSpecial ? 1318.5 : scale[stepIndex % scale.length];
    this._playTone(freq, now, 0.045, isSpecial ? 'square' : 'triangle', isSpecial ? 0.14 : 0.15);
  }

  /** ルーレット逆回転リバース確定音「キュインッ！」 */
  playReverseSurprise() {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this._playTone(600, now, 0.18, 'sawtooth', 0.13, 1800);
    this._playTone(1800, now + 0.18, 0.25, 'square', 0.13, 2400);
  }

  /** ルーレット停止（通常当たり） */
  playRouletteHit(isBig = false) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (!isBig) {
      this._playTone(783.99, now, 0.12, 'square', 0.12);
      this._playTone(1046.5, now + 0.11, 0.25, 'square', 0.13);
      return;
    }
    // 大当たりファンファーレ！
    const chord = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
    chord.forEach((f, idx) => {
      this._playTone(f, now + idx * 0.065, 0.28, 'square', 0.11);
      this._playTone(f * 0.5, now + idx * 0.065, 0.28, 'triangle', 0.11);
    });
  }

  /** ジャックポット / 超フィーバー専用ド派手ファンファーレ＆パトランプ音 */
  playJackpotFanfare() {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    // パトランプキュイン×2
    this._playTone(700, now, 0.16, 'sawtooth', 0.12, 1600);
    this._playTone(700, now + 0.18, 0.16, 'sawtooth', 0.12, 1800);
    // ファンファーレメロディ
    const melody = [
      { f: 523.25, t: 0.36, d: 0.11 },
      { f: 659.25, t: 0.47, d: 0.11 },
      { f: 783.99, t: 0.58, d: 0.11 },
      { f: 1046.5, t: 0.69, d: 0.16 },
      { f: 987.77, t: 0.87, d: 0.11 },
      { f: 1046.5, t: 0.99, d: 0.45 },
      { f: 1318.51, t: 0.99, d: 0.45 },
      { f: 1567.98, t: 0.99, d: 0.45 }
    ];
    melody.forEach(n => {
      this._playTone(n.f, now + n.t, n.d, 'square', 0.11);
      this._playTone(n.f * 0.5, now + n.t, n.d, 'triangle', 0.10);
    });
  }

  /** メダル払い出し連打音「チャリンチャリンチャリン♪」 */
  playMedalPayout(count = 5) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const clinks = Math.min(Math.max(count, 1), 16);
    for (let i = 0; i < clinks; i++) {
      const t = now + i * 0.065;
      const pitch = 1400 + (i % 4) * 140 + Math.random() * 80;
      this._playTone(pitch, t, 0.06, 'sine', 0.12, pitch * 1.15);
      this._playTone(pitch * 1.5, t + 0.015, 0.05, 'triangle', 0.08);
    }
  }

  /** ダブルアップ突入時のワクワク緊張音 */
  playDoubleUpReady() {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [392.0, 440.0, 493.88, 523.25].forEach((f, i) => {
      this._playTone(f, now + i * 0.08, 0.1, 'square', 0.10);
    });
  }

  /** フィーバー突入音 */
  playFeverStart() {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const arp = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98, 2093.0];
    arp.forEach((f, i) => {
      this._playTone(f, now + i * 0.055, 0.22, 'triangle', 0.16);
      this._playTone(f * 0.5, now + i * 0.055, 0.22, 'square', 0.08);
    });
  }
}
