/**
 * じゃんけんちゃん - パーティクル演出エンジン
 * 金色メダルシャワー、カラフル紙吹雪、数字ポップアップのCanvas描画
 */

export class ParticleSystem {
  constructor(canvas, medalImageSrc) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.particles = [];
    this.running = false;
    this.medalImg = new Image();
    this.medalLoaded = false;
    this.medalImg.onload = () => {
      this.medalLoaded = true;
    };
    this.medalImg.src = medalImageSrc;

    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    if (!this.canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  _startLoop() {
    if (this.running) return;
    this.running = true;
    const tick = () => {
      this._updateAndDraw();
      if (this.particles.length > 0) {
        requestAnimationFrame(tick);
      } else {
        this.running = false;
        this.ctx.clearRect(0, 0, this.width, this.height);
      }
    };
    requestAnimationFrame(tick);
  }

  /**
   * 金色メダルがジャラジャラッと飛び出すシャワー演出！
   */
  spawnMedalShower(amount = 15, originX = null, originY = null) {
    const count = Math.min(Math.max(amount, 6), 55);
    const ox = originX !== null ? originX : this.width * 0.5;
    const oy = originY !== null ? originY : this.height * 0.55;

    for (let i = 0; i < count; i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.45;
      const speed = 7 + Math.random() * 11;
      this.particles.push({
        kind: 'medal',
        x: ox + (Math.random() - 0.5) * 90,
        y: oy + (Math.random() - 0.5) * 30,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2.5,
        gravity: 0.42 + Math.random() * 0.14,
        size: 32 + Math.random() * 16,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.25,
        flip: Math.random() * Math.PI * 2,
        vFlip: 0.16 + Math.random() * 0.14,
        life: 1.0,
        decay: 0.008 + Math.random() * 0.006
      });
    }
    this._startLoop();
  }

  /**
   * 紙吹雪＆星の派手なお祝い演出（フィーバー／ジャックポット）
   */
  spawnConfettiBurst(intensity = 65) {
    const colors = ['#ff3b5c', '#ffd54f', '#00e5ff', '#76ff03', '#ff70e0', '#ffffff', '#ffab00'];
    for (let i = 0; i < intensity; i++) {
      const fromLeft = i % 2 === 0;
      const x = fromLeft ? this.width * 0.15 : this.width * 0.85;
      const y = this.height * 0.42;
      const vx = (fromLeft ? 1 : -1) * (3 + Math.random() * 10) + (Math.random() - 0.5) * 6;
      const vy = -(6 + Math.random() * 12);
      this.particles.push({
        kind: 'confetti',
        x,
        y,
        vx,
        vy,
        gravity: 0.24,
        w: 8 + Math.random() * 8,
        h: 5 + Math.random() * 6,
        color: colors[i % colors.length],
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.3,
        life: 1.0,
        decay: 0.007 + Math.random() * 0.005
      });
    }
    this._startLoop();
  }

  /**
   * 画面上に数字がドーンと弾け飛ぶフローティング数値エフェクト
   */
  spawnFloatingNumber(text, color = '#ffd54f', x = null, y = null, scale = 1) {
    this.particles.push({
      kind: 'text',
      text,
      color,
      x: x !== null ? x : this.width * 0.5,
      y: y !== null ? y : this.height * 0.42,
      vx: (Math.random() - 0.5) * 1.2,
      vy: -2.4,
      scale,
      life: 1.0,
      decay: 0.015
    });
    this._startLoop();
  }

  _updateAndDraw() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= p.decay;
      if (p.life <= 0 || p.y > this.height + 100) {
        this.particles.splice(i, 1);
        continue;
      }

      if (p.kind === 'medal') {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += p.gravity;
        p.rot += p.vRot;
        p.flip += p.vFlip;

        ctx.save();
        ctx.globalAlpha = Math.min(1, p.life * 1.4);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        const scaleX = Math.max(0.22, Math.abs(Math.cos(p.flip)));
        ctx.scale(scaleX, 1);

        // 丸くクリッピングして黒背景を綺麗に除去
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.46, 0, Math.PI * 2);
        ctx.closePath();
        ctx.clip();

        if (this.medalLoaded) {
          ctx.drawImage(this.medalImg, -p.size / 2, -p.size / 2, p.size, p.size);
        } else {
          ctx.fillStyle = '#ffd54f';
          ctx.fill();
        }
        ctx.restore();
      } else if (p.kind === 'confetti') {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += p.gravity;
        p.vx *= 0.99;
        p.rot += p.vRot;

        ctx.save();
        ctx.globalAlpha = Math.min(1, p.life * 1.4);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      } else if (p.kind === 'text') {
        p.x += p.vx;
        p.y += p.vy;
        p.vy *= 0.96;

        ctx.save();
        ctx.globalAlpha = Math.min(1, p.life * 1.5);
        const popScale = p.life > 0.85 ? 1 + (1 - p.life) * 2.2 : 1;
        const fontSize = Math.round(38 * p.scale * popScale);
        ctx.font = `900 ${fontSize}px "Hiragino Maru Gothic ProN", "Rounded Mplus 1c", "Yu Gothic", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 7;
        ctx.strokeStyle = '#1b0d38';
        ctx.strokeText(p.text, p.x, p.y);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, p.x, p.y);
        ctx.restore();
      }
    }
  }
}
