/* 《大蜜鱼》资源清单
 * 所有图片相对路径、图集来源与顺序、角色/敌人外观、碰撞盒、合成音色配方
 * 都集中在这里。游戏逻辑只通过 key 读取资源，不直接出现素材文件名。
 */
(function (global) {
  'use strict';
  const DMY = (global.DMY = global.DMY || {});

  DMY.Manifest = {
    /* 图集原始信息（说明来源；运行时使用 build_assets.py 切好的透明底单图） */
    atlas: {
      source: '素材/像素图.png',
      grid: { cols: 4, rows: 2, cellW: 680, cellH: 768 },
      /* 从左到右、从上到下 */
      order: ['dafeiyu', 'kimi', 'glm', 'qianwen', 'maomao', 'claude', 'gpt', 'glok'],
      note: '原始灰底图集由 tools/build_assets.py 抠底、裁切、缩放，输出至 assets/sprites/；角色受击反馈只使用白闪剪影与闪烁，不生成额外表情帧。'
    },

    sources: {
      sheet: '素材/像素图.png',
      portrait: '素材/大肥鱼标题画面.png',
      artistPortrait: '素材/大肥鱼胜利.png',
      flee: '素材/大肥鱼挨揍了.png'
    },

    /* 相对 index.html 的加载路径。w/h 为构建产物尺寸，加载时会校验。 */
    images: {
      player: { src: 'assets/sprites/dafeiyu.png', w: 36, h: 46 },
      playerMini: { src: 'assets/sprites/dafeiyu_mini.png', w: 12, h: 16 },
      /* 被俘后叛变的敌机（由大肥鱼普通帧染红生成，不占图集角色位） */
      captured: { src: 'assets/sprites/captured.png', w: 36, h: 46 },

      kimi: { src: 'assets/sprites/kimi.png', w: 27, h: 38 },
      qianwen: { src: 'assets/sprites/qianwen.png', w: 25, h: 38 },
      maomao: { src: 'assets/sprites/maomao.png', w: 27, h: 38 },
      /* 2.0 最终 Boss 高清版：由 680×768 原始图格直接裁切缩放，避免 27×38 再放大 4 倍 */
      glok: { src: 'assets/sprites/glok.png', w: 108, h: 152 },
      glm: { src: 'assets/sprites/glm.png', w: 24, h: 38 },
      claude: { src: 'assets/sprites/claude.png', w: 24, h: 38 },
      gpt: { src: 'assets/sprites/gpt.png', w: 26, h: 38 },

      portrait: { src: 'assets/art/dafeiyu_portrait.png', w: 155, h: 280 },
      endingPortrait: { src: 'assets/art/dafeiyu_artist.png', w: 157, h: 280 },
      flee: { src: 'assets/art/dafeiyu_flee.png', w: 140, h: 249 }
    },

    player: {
      name: '大肥鱼',
      codename: 'DAFEIYU',
      sprite: 'player',
      miniSprite: 'playerMini',
      glow: '#58c8ff',
      palette: ['#c8f4ff', '#5cbfff', '#2b58e8']
    },

    roles: {
      zako: { label: 'ZAKO', cn: '侦察兵', color: '#7fe7ff' },
      goei: { label: 'GOEI', cn: '蝴蝶僚机', color: '#c59bff' },
      glm: { label: '嘎啦嘛', cn: '分裂候选', color: '#5ff0cf' },
      boss: { label: 'BOSS', cn: '重装首领', color: '#ffb45e' },
      traitor: { label: 'TRAITOR', cn: '被俘叛变', color: '#ff8fa3' }
    },

    /*
     * 角色顺序与图集一致。enemyTypes 的 key 即配置表里的敌人 id。
     * 受击反馈：敌机/Boss 命中时短暂白闪剪影，自机无敌时闪烁 + 护盾；不再使用表情帧。
     * hitbox 为小于贴图的核心碰撞盒（像素，居中）。
     */
    enemyTypes: {
      kimi: {
        name: '吹笛女',
        role: 'zako',
        sprite: 'kimi',
        hitbox: { w: 11, h: 15 },
        glow: '#9fb2ff',
        palette: ['#ffffff', '#c8c9ff', '#8a8ff0']
      },
      qianwen: {
        name: '大小姐',
        role: 'zako',
        sprite: 'qianwen',
        hitbox: { w: 11, h: 15 },
        glow: '#6fb8ff',
        palette: ['#bde6ff', '#5ea8ff', '#3558e8']
      },
      maomao: {
        name: '猫猫',
        role: 'goei',
        sprite: 'maomao',
        hitbox: { w: 11, h: 15 },
        glow: '#c38bff',
        palette: ['#ffd0f4', '#c48bff', '#7c4de0']
      },
      glok: {
        name: '小恶魔',
        role: 'boss',
        sprite: 'glok',
        hitbox: { w: 44, h: 60 },
        scale: 1,
        glowScale: 4,
        bossBarWidth: 96,
        bossBarOffsetY: 88,
        glow: '#ffcf6b',
        palette: ['#ffe9a8', '#ffb347', '#7b4bff']
      },
      glm: {
        name: '嘎啦嘛',
        role: 'glm',
        sprite: 'glm',
        hitbox: { w: 10, h: 14 },
        glow: '#59e6cf',
        palette: ['#c8fff0', '#52e0c4', '#1a7280']
      },
      claude: {
        name: '克劳德',
        role: 'boss',
        sprite: 'claude',
        hitbox: { w: 10, h: 14 },
        glow: '#ffb05c',
        palette: ['#fff0d8', '#ffa64d', '#c85a2a']
      },
      gpt: {
        name: '龙娘',
        role: 'boss',
        sprite: 'gpt',
        hitbox: { w: 11, h: 15 },
        glow: '#c5b5ff',
        palette: ['#ffffff', '#d8ceff', '#8e7dff']
      },
      /* 只在「载俘 Boss 于编队中被击落」时动态出现，不进入波次模板与标题图鉴 */
      captured: {
        name: '被俘叛变',
        role: 'traitor',
        sprite: 'captured',
        hitbox: { w: 12, h: 16 },
        glow: '#ff6b8a',
        palette: ['#ffd6dd', '#ff7b9c', '#9c2b56']
      }
    },

    /* 敌人图鉴顺序（标题页 / 结算页使用） */
    enemyOrder: ['kimi', 'qianwen', 'maomao', 'glok', 'glm', 'claude', 'gpt'],
    bossTypes: ['claude', 'gpt', 'glok'],

    /*
     * 音效配方：素材目录没有音频文件，全部由 WebAudio 合成。
     * kind=tone  : wave 波形, f0→f1 频率滑音, dur 秒, gain 音量, attack 起音, delay 延迟
     * kind=noise : filter/freq0→freq1/q 噪声滤波, dur, gain, delay
     */
    audio: {
      shoot: [
        { kind: 'tone', wave: 'square', f0: 980, f1: 660, dur: 0.055, gain: 0.045 },
        { kind: 'tone', wave: 'triangle', f0: 490, f1: 300, dur: 0.075, gain: 0.055 }
      ],
      enemyHit: [
        { kind: 'tone', wave: 'square', f0: 640, f1: 260, dur: 0.07, gain: 0.075 },
        { kind: 'noise', filter: 'bandpass', freq0: 1900, freq1: 900, q: 1.2, dur: 0.055, gain: 0.09 }
      ],
      enemyShoot: [
        { kind: 'tone', wave: 'sawtooth', f0: 330, f1: 190, dur: 0.09, gain: 0.03, attack: 0.002 }
      ],
      explodeSmall: [
        { kind: 'noise', filter: 'lowpass', freq0: 1700, freq1: 260, q: 0.8, dur: 0.24, gain: 0.19 },
        { kind: 'tone', wave: 'sine', f0: 190, f1: 55, dur: 0.22, gain: 0.15 }
      ],
      explodeBig: [
        { kind: 'noise', filter: 'lowpass', freq0: 1500, freq1: 140, q: 0.9, dur: 0.48, gain: 0.24 },
        { kind: 'noise', filter: 'highpass', freq0: 2800, freq1: 1200, q: 0.7, dur: 0.16, gain: 0.08, delay: 0.02 },
        { kind: 'tone', wave: 'sine', f0: 150, f1: 38, dur: 0.46, gain: 0.2 }
      ],
      playerHit: [
        { kind: 'tone', wave: 'sawtooth', f0: 420, f1: 80, dur: 0.38, gain: 0.15 },
        { kind: 'noise', filter: 'bandpass', freq0: 900, freq1: 240, q: 0.8, dur: 0.28, gain: 0.17 }
      ],
      playerExplode: [
        { kind: 'noise', filter: 'lowpass', freq0: 2000, freq1: 110, q: 0.8, dur: 0.75, gain: 0.26 },
        { kind: 'tone', wave: 'sine', f0: 170, f1: 32, dur: 0.7, gain: 0.22 },
        { kind: 'tone', wave: 'sawtooth', f0: 360, f1: 60, dur: 0.3, gain: 0.065, delay: 0.04 },
        { kind: 'noise', filter: 'bandpass', freq0: 1100, freq1: 300, q: 1.0, dur: 0.25, gain: 0.1, delay: 0.28 }
      ],
      respawn: [
        { kind: 'tone', wave: 'triangle', f0: 280, f1: 900, dur: 0.18, gain: 0.08 }
      ],
      skillReady: [
        { kind: 'tone', wave: 'square', f0: 660, f1: 660, dur: 0.09, gain: 0.055 },
        { kind: 'tone', wave: 'square', f0: 880, f1: 880, dur: 0.09, gain: 0.06, delay: 0.085 },
        { kind: 'tone', wave: 'triangle', f0: 1320, f1: 1320, dur: 0.16, gain: 0.085, delay: 0.17 }
      ],
      skillCast: [
        { kind: 'tone', wave: 'sawtooth', f0: 180, f1: 1300, dur: 0.42, gain: 0.1 },
        { kind: 'noise', filter: 'bandpass', freq0: 600, freq1: 4200, q: 0.9, dur: 0.5, gain: 0.15 },
        { kind: 'tone', wave: 'square', f0: 880, f1: 1760, dur: 0.3, gain: 0.05, delay: 0.05 }
      ],
      spreadFire: [
        { kind: 'noise', filter: 'highpass', freq0: 1800, freq1: 520, q: 0.8, dur: 0.2, gain: 0.11 },
        { kind: 'tone', wave: 'sawtooth', f0: 540, f1: 210, dur: 0.16, gain: 0.06 },
        { kind: 'tone', wave: 'square', f0: 1080, f1: 440, dur: 0.12, gain: 0.035, delay: 0.02 }
      ],
      shieldCast: [
        { kind: 'tone', wave: 'sine', f0: 320, f1: 760, dur: 0.36, gain: 0.08 },
        { kind: 'tone', wave: 'triangle', f0: 480, f1: 1140, dur: 0.42, gain: 0.07, delay: 0.03 },
        { kind: 'tone', wave: 'square', f0: 760, f1: 1520, dur: 0.22, gain: 0.03, delay: 0.12 }
      ],
      slash: [
        { kind: 'noise', filter: 'highpass', freq0: 2600, freq1: 700, q: 0.9, dur: 0.16, gain: 0.1 },
        { kind: 'tone', wave: 'sawtooth', f0: 720, f1: 160, dur: 0.12, gain: 0.055 },
        { kind: 'tone', wave: 'triangle', f0: 1400, f1: 2400, dur: 0.1, gain: 0.04, delay: 0.02 }
      ],
      deny: [
        { kind: 'tone', wave: 'square', f0: 150, f1: 110, dur: 0.12, gain: 0.05 }
      ],
      waveClear: [
        { kind: 'tone', wave: 'square', f0: 523.25, f1: 523.25, dur: 0.11, gain: 0.055 },
        { kind: 'tone', wave: 'square', f0: 659.25, f1: 659.25, dur: 0.11, gain: 0.055, delay: 0.09 },
        { kind: 'tone', wave: 'square', f0: 783.99, f1: 783.99, dur: 0.11, gain: 0.055, delay: 0.18 },
        { kind: 'tone', wave: 'triangle', f0: 1046.5, f1: 1046.5, dur: 0.27, gain: 0.095, delay: 0.27 },
        { kind: 'tone', wave: 'square', f0: 523.25, f1: 523.25, dur: 0.22, gain: 0.032, delay: 0.27 }
      ],
      gameStart: [
        { kind: 'tone', wave: 'square', f0: 392.0, f1: 392.0, dur: 0.1, gain: 0.055 },
        { kind: 'tone', wave: 'square', f0: 523.25, f1: 523.25, dur: 0.1, gain: 0.055, delay: 0.1 },
        { kind: 'tone', wave: 'square', f0: 659.25, f1: 659.25, dur: 0.1, gain: 0.055, delay: 0.2 },
        { kind: 'tone', wave: 'square', f0: 783.99, f1: 783.99, dur: 0.12, gain: 0.06, delay: 0.3 },
        { kind: 'tone', wave: 'triangle', f0: 1046.5, f1: 1046.5, dur: 0.34, gain: 0.095, delay: 0.42 },
        { kind: 'tone', wave: 'square', f0: 523.25, f1: 523.25, dur: 0.3, gain: 0.035, delay: 0.42 }
      ],
      gameOver: [
        { kind: 'tone', wave: 'square', f0: 392.0, f1: 392.0, dur: 0.15, gain: 0.06 },
        { kind: 'tone', wave: 'square', f0: 329.63, f1: 329.63, dur: 0.15, gain: 0.06, delay: 0.18 },
        { kind: 'tone', wave: 'square', f0: 261.63, f1: 261.63, dur: 0.17, gain: 0.06, delay: 0.36 },
        { kind: 'tone', wave: 'square', f0: 196.0, f1: 196.0, dur: 0.24, gain: 0.065, delay: 0.56 },
        { kind: 'tone', wave: 'triangle', f0: 130.81, f1: 98.0, dur: 0.72, gain: 0.11, delay: 0.82 },
        { kind: 'noise', filter: 'lowpass', freq0: 700, freq1: 120, q: 0.8, dur: 0.6, gain: 0.07, delay: 0.82 }
      ],
      gameClear: [
        { kind: 'tone', wave: 'square', f0: 523.25, f1: 523.25, dur: 0.12, gain: 0.06 },
        { kind: 'tone', wave: 'square', f0: 659.25, f1: 659.25, dur: 0.12, gain: 0.06, delay: 0.12 },
        { kind: 'tone', wave: 'square', f0: 783.99, f1: 783.99, dur: 0.12, gain: 0.06, delay: 0.24 },
        { kind: 'tone', wave: 'square', f0: 1046.5, f1: 1046.5, dur: 0.18, gain: 0.065, delay: 0.36 },
        { kind: 'tone', wave: 'triangle', f0: 1318.5, f1: 1318.5, dur: 0.5, gain: 0.1, delay: 0.54 },
        { kind: 'tone', wave: 'triangle', f0: 659.25, f1: 659.25, dur: 0.42, gain: 0.045, delay: 0.54 },
        { kind: 'tone', wave: 'square', f0: 1567.98, f1: 1567.98, dur: 0.16, gain: 0.04, delay: 0.8 }
      ],
      pause: [
        { kind: 'tone', wave: 'square', f0: 520, f1: 520, dur: 0.06, gain: 0.05 },
        { kind: 'tone', wave: 'square', f0: 390, f1: 390, dur: 0.08, gain: 0.05, delay: 0.06 }
      ],
      resume: [
        { kind: 'tone', wave: 'square', f0: 390, f1: 390, dur: 0.06, gain: 0.05 },
        { kind: 'tone', wave: 'square', f0: 520, f1: 520, dur: 0.08, gain: 0.05, delay: 0.06 }
      ],
      beamOpen: [
        { kind: 'tone', wave: 'sine', f0: 140, f1: 520, dur: 0.38, gain: 0.085 },
        { kind: 'tone', wave: 'sawtooth', f0: 70, f1: 260, dur: 0.4, gain: 0.035 },
        { kind: 'noise', filter: 'bandpass', freq0: 400, freq1: 2600, q: 1.4, dur: 0.45, gain: 0.055 }
      ],
      captured: [
        { kind: 'tone', wave: 'sawtooth', f0: 520, f1: 90, dur: 0.55, gain: 0.11 },
        { kind: 'tone', wave: 'square', f0: 320, f1: 70, dur: 0.35, gain: 0.05, delay: 0.04 },
        { kind: 'noise', filter: 'lowpass', freq0: 1400, freq1: 200, q: 0.8, dur: 0.45, gain: 0.1, delay: 0.02 }
      ],
      rescue: [
        { kind: 'tone', wave: 'square', f0: 523.25, f1: 523.25, dur: 0.11, gain: 0.055 },
        { kind: 'tone', wave: 'square', f0: 659.25, f1: 659.25, dur: 0.11, gain: 0.055, delay: 0.08 },
        { kind: 'tone', wave: 'square', f0: 783.99, f1: 783.99, dur: 0.13, gain: 0.06, delay: 0.16 },
        { kind: 'tone', wave: 'triangle', f0: 1046.5, f1: 1046.5, dur: 0.34, gain: 0.1, delay: 0.25 }
      ],
      dock: [
        { kind: 'tone', wave: 'triangle', f0: 660, f1: 990, dur: 0.12, gain: 0.09 },
        { kind: 'tone', wave: 'square', f0: 990, f1: 1320, dur: 0.12, gain: 0.05, delay: 0.1 }
      ],
      split: [
        { kind: 'tone', wave: 'square', f0: 880, f1: 1320, dur: 0.06, gain: 0.055 },
        { kind: 'tone', wave: 'square', f0: 1100, f1: 1600, dur: 0.06, gain: 0.055, delay: 0.05 },
        { kind: 'noise', filter: 'bandpass', freq0: 1600, freq1: 3600, q: 1.2, dur: 0.12, gain: 0.07, delay: 0.04 }
      ],
      traitor: [
        { kind: 'tone', wave: 'sawtooth', f0: 220, f1: 110, dur: 0.22, gain: 0.07 },
        { kind: 'tone', wave: 'sawtooth', f0: 180, f1: 90, dur: 0.28, gain: 0.07, delay: 0.16 },
        { kind: 'noise', filter: 'lowpass', freq0: 600, freq1: 200, q: 1.0, dur: 0.25, gain: 0.06, delay: 0.16 }
      ],
      bonusStart: [
        { kind: 'tone', wave: 'square', f0: 523.25, f1: 523.25, dur: 0.09, gain: 0.055 },
        { kind: 'tone', wave: 'square', f0: 659.25, f1: 659.25, dur: 0.09, gain: 0.055, delay: 0.09 },
        { kind: 'tone', wave: 'square', f0: 783.99, f1: 783.99, dur: 0.09, gain: 0.055, delay: 0.18 },
        { kind: 'tone', wave: 'square', f0: 1046.5, f1: 1046.5, dur: 0.09, gain: 0.06, delay: 0.27 },
        { kind: 'tone', wave: 'triangle', f0: 1318.5, f1: 1318.5, dur: 0.32, gain: 0.1, delay: 0.38 },
        { kind: 'tone', wave: 'square', f0: 659.25, f1: 659.25, dur: 0.28, gain: 0.03, delay: 0.38 }
      ],
      bonusClear: [
        { kind: 'tone', wave: 'triangle', f0: 659.25, f1: 659.25, dur: 0.1, gain: 0.07 },
        { kind: 'tone', wave: 'triangle', f0: 783.99, f1: 783.99, dur: 0.1, gain: 0.07, delay: 0.09 },
        { kind: 'tone', wave: 'triangle', f0: 987.77, f1: 987.77, dur: 0.1, gain: 0.07, delay: 0.18 },
        { kind: 'tone', wave: 'triangle', f0: 1318.5, f1: 1318.5, dur: 0.28, gain: 0.1, delay: 0.28 },
        { kind: 'tone', wave: 'square', f0: 659.25, f1: 659.25, dur: 0.26, gain: 0.03, delay: 0.28 }
      ],
      perfect: [
        { kind: 'tone', wave: 'square', f0: 1046.5, f1: 1046.5, dur: 0.08, gain: 0.05 },
        { kind: 'tone', wave: 'square', f0: 1318.5, f1: 1318.5, dur: 0.08, gain: 0.05, delay: 0.08 },
        { kind: 'tone', wave: 'square', f0: 1567.98, f1: 1567.98, dur: 0.09, gain: 0.055, delay: 0.16 },
        { kind: 'tone', wave: 'square', f0: 2093, f1: 2093, dur: 0.36, gain: 0.055, delay: 0.26 },
        { kind: 'tone', wave: 'triangle', f0: 1567.98, f1: 2093, dur: 0.35, gain: 0.085, delay: 0.26 }
      ],
      splitPerfect: [
        { kind: 'tone', wave: 'square', f0: 880, f1: 1320, dur: 0.07, gain: 0.06 },
        { kind: 'tone', wave: 'triangle', f0: 1320, f1: 1760, dur: 0.1, gain: 0.07, delay: 0.07 },
        { kind: 'tone', wave: 'square', f0: 1760, f1: 2640, dur: 0.16, gain: 0.06, delay: 0.17 },
        { kind: 'noise', filter: 'bandpass', freq0: 2600, freq1: 5200, q: 1.10, dur: 0.16, gain: 0.06, delay: 0.06 }
      ],
      uiClick: [
        { kind: 'tone', wave: 'square', f0: 760, f1: 960, dur: 0.045, gain: 0.045 }
      ]
    }
  };
})(window);
