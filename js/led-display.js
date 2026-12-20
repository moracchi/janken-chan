/**
 * じゃんけんちゃん - レトロLEDドットマトリクス「相手の手」ディスプレイ
 * 昭和レトロ筐体『ジャンケンマン』オマージュの丸型LEDドット発光盤面（13x13）
 */

const PATTERNS = {
  // ✊ グー（丸く握った拳）
  gu: [
    '.............',
    '....RRRRR....',
    '..RRRRRRRRR..',
    '..RR.R.R.RR..',
    '..RR.R.R.RR..',
    '..RRRRRRRRR..',
    '.RRRRRRRRRRR.',
    '.RR..RRRRRRR.',
    '..RRRRRRRRR..',
    '...RRRRRRR...',
    '....RRRRR....',
    '....RRRRR....',
    '.............'
  ],
  // ✌️ チョキ（Vサインの2本指）
  choki: [
    '..YY.....YY..',
    '..YY.....YY..',
    '...YY...YY...',
    '...YY...YY...',
    '....YY.YY....',
    '...YYYYYYY...',
    '..YYYYYYYYY..',
    '..YY.YYYYYY..',
    '..YYYYYYYYY..',
    '...YYYYYYY...',
    '....YYYYY....',
    '....YYYYY....',
    '.............'
  ],
  // 🖐️ パー（5本指を開いた手）
  pa: [
    '.....BBB.....',
    '..BB..B..BB..',
    '..BB..B..BB..',
    '.BB.B.B.B.BB.',
    '.BB.B.B.B.BB.',
    '..BBBBBBBBB..',
    '.BBBBBBBBBBB.',
    '.BBBBBBBBBBB.',
    '..BBBBBBBBB..',
    '...BBBBBBB...',
    '....BBBBB....',
    '....BBBBB....',
    '.............'
  ],
  // ❓ 待機（じゃんけん待機？）
  ready: [
    '.............',
    '....GGGGG....',
    '...GGGGGGG...',
    '...GG...GG...',
    '........GG...',
    '.......GG....',
    '......GG.....',
    '......GG.....',
    '.............',
    '......GG.....',
    '......GG.....',
    '.............',
    '.............'
  ],
  // ⭐ フィーバー・大当たりスター
  star: [
    '......G......',
    '......G......',
    '.....GGG.....',
    '.....GGG.....',
    '.GGGGGGGGGGG.',
    '..GGGGGGGGG..',
    '...GGGGGGG...',
    '...GGGGGGG...',
    '..GGGG.GGGG..',
    '..GGG...GGG..',
    '.GG.......GG.',
    '.............',
    '.............'
  ]
};

const COLOR_CLASS = {
  R: 'led-on-red',
  Y: 'led-on-yellow',
  B: 'led-on-blue',
  G: 'led-on-gold'
};

export class LedHandDisplay {
  constructor(containerEl) {
    this.container = containerEl;
    this.cells = [];
    this.shuffleTimer = null;
    this.currentKey = 'ready';
    this._buildGrid();
    this.show('ready');
  }

  _buildGrid() {
    this.container.innerHTML = '';
    const grid = document.createElement('div');
    grid.className = 'led-matrix-grid';
    for (let r = 0; r < 13; r++) {
      for (let c = 0; c < 13; c++) {
        const dot = document.createElement('span');
        dot.className = 'led-dot';
        grid.appendChild(dot);
        this.cells.push(dot);
      }
    }
    this.container.appendChild(grid);
  }

  show(patternKey, rainbow = false) {
    this.stopShuffle();
    this._renderPattern(patternKey, rainbow);
  }

  _renderPattern(patternKey, rainbow = false) {
    const pattern = PATTERNS[patternKey] || PATTERNS.ready;
    this.currentKey = patternKey;
    let idx = 0;
    for (let r = 0; r < 13; r++) {
      const row = pattern[r] || '.............';
      for (let c = 0; c < 13; c++) {
        const ch = row[c];
        const cell = this.cells[idx++];
        cell.className = 'led-dot';
        if (ch !== '.') {
          if (rainbow) {
            const rainbowClasses = ['led-on-red', 'led-on-yellow', 'led-on-blue', 'led-on-gold', 'led-on-pink'];
            cell.classList.add(rainbowClasses[(r + c) % rainbowClasses.length]);
          } else {
            cell.classList.add(COLOR_CLASS[ch] || 'led-on-gold');
          }
        }
      }
    }
  }

  /**
   * じゃんけん待機中・ルーレット前の高速シャッフル発光
   */
  startShuffle(intervalMs = 110) {
    this.stopShuffle();
    const keys = ['gu', 'choki', 'pa'];
    let i = 0;
    this._renderPattern(keys[0]);
    this.shuffleTimer = setInterval(() => {
      i = (i + 1) % keys.length;
      this._renderPattern(keys[i]);
    }, intervalMs);
  }

  stopShuffle() {
    if (this.shuffleTimer) {
      clearInterval(this.shuffleTimer);
      this.shuffleTimer = null;
    }
  }
}
