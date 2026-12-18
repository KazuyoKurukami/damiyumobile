/* 《大蜜鱼》· 游戏主体
 * 固定 60Hz 逻辑更新 + 对象池 + 程序化编队/入场/俯冲/捕捉光束/奖励关 + Canvas 像素渲染。
 * 状态机：TITLE → PLAYING ⇄ PAUSED → GAMEOVER → (重开 PLAYING / 返回 TITLE)
 */
(function (global) {
  'use strict';
  const DMY = (global.DMY = global.DMY || {});
  const U = DMY.Utils;
  const M = DMY.Manifest;
  const C = DMY.Config;
  const W = C.canvas.width;
  const H = C.canvas.height;

  const STATE = {
    TITLE: 'TITLE',
    PLAYING: 'PLAYING',
    PAUSED: 'PAUSED',
    GAMEOVER: 'GAMEOVER',
    ENDING: 'ENDING'
  };

  /* ------------------------------------------------------------------ */
  /* 对象工厂（池内预分配）                                              */
  /* ------------------------------------------------------------------ */

  function makeBullet() {
    return {
      active: false, __index: 0, x: 0, y: 0, prevX: 0, prevY: 0,
      vx: 0, vy: 0, radius: 3, life: 0, kind: 0,
      mode: 0, curve: 0
    };
  }

  function makeEnemy() {
    return {
      active: false, __index: 0, type: '', def: null, role: '',
      state: 'formation', slot: 0, col: 0, row: 0,
      x: 0, y: 0, prevX: 0, prevY: 0, angle: 0,
      hp: 1, maxHp: 1, t: 0, frames: 1,
      diveSide: 1, divePhase: 'attack', flutterPhase: 0,
      fireTimer: 0, hitFlash: 0, skillMark: -1, noDiveFrames: 0, trailTimer: 0,
      entrySide: 1, entP0x: 0, entP0y: 0, entC1x: 0, entC1y: 0, entC2x: 0, entC2y: 0,
      d0x: 0, d0y: 0, d1x: 0, d1y: 0, d2x: 0, d2y: 0, d3x: 0, d3y: 0,
      retSide: 1, retStartX: 0, retC1x: 0, retC1y: 0, retC2x: 0, retC2y: 0,
      /* 编队僚机 / 嘎啦嘛三机小编队 */
      wingA: null, wingB: null, followLeader: null, followSide: 0, followGapX: 0, followGapY: 0,
      /* 嘎啦嘛闪动分裂候选 */
      splitter: false,
      splitterTimer: -1, splitterPrepTotal: 0,
      /* Zako 回旋 */
      loopCount: 0, orbitCx: 0, orbitCy: 0, orbitRx: 0, orbitRy: 0,
      orbitA0: 0, orbitDir: 1, orbitTotal: 0, goeiTargetX: 0,
      /* Boss 捕捉光束 */
      captive: false, capPhase: '', capSide: 1, capSx: 0, capSy: 0,
      capDashX: 0, capDashY: 0, capHoverX: 0, capHoverY: 0,
      capC1x: 0, capC1y: 0, capC2x: 0, capC2y: 0, capDropX: 0, capDropY: 0,
      tripleMsgShown: false,
      /* 奖励关飞掠图案 */
      bPattern: 0, bMode: 'normal', bT: 0, bFrames: 1, bGroup: 0, bShip: 0,
      /* 2.0：分裂全灭奖励组 / 最终 Boss 周期 */
      splitGroup: -1,
      bossDiveTimer: 0, bossDiveFromX: 0, bossDiveToX: 0,
      bossBaseY: 0, bossVolley: 0,
      /* 2.0 双机被光束带走其中一台时的旋转牵引演出 */
      dualPull: null
    };
  }

  function makeRescue() {
    return {
      active: false, __index: 0, x: 0, y: 0, trailTimer: 0, bobT: 0
    };
  }

  function makeParticle() {
    return {
      active: false, __index: 0, type: 0, x: 0, y: 0, vx: 0, vy: 0,
      gravity: 0, drag: 1, life: 0, maxLife: 1, size: 2, color: '#ffffff',
      rot: 0, vr: 0, r0: 0, r1: 0, lineWidth: 1
    };
  }

  function makeFloat() {
    return {
      active: false, __index: 0, x: 0, y: 0, vy: -22,
      text: '', color: '#ffffff', frames: 0, total: 1, size: 10, style: ''
    };
  }

  /* ------------------------------------------------------------------ */
  /* 绘制辅助                                                            */
  /* ------------------------------------------------------------------ */

  function cutRectPath(ctx, x, y, w, h, n) {
    const k = n || 4;
    ctx.beginPath();
    ctx.moveTo(x + k, y);
    ctx.lineTo(x + w - k, y);
    ctx.lineTo(x + w - k, y + k);
    ctx.lineTo(x + w, y + k);
    ctx.lineTo(x + w, y + h - k);
    ctx.lineTo(x + w - k, y + h - k);
    ctx.lineTo(x + w - k, y + h);
    ctx.lineTo(x + k, y + h);
    ctx.lineTo(x + k, y + h - k);
    ctx.lineTo(x, y + h - k);
    ctx.lineTo(x, y + k);
    ctx.lineTo(x + k, y + k);
    ctx.closePath();
  }

  function panelBox(ctx, x, y, w, h, fill, border, inner, notch) {
    cutRectPath(ctx, x, y, w, h, notch === undefined ? 5 : notch);
    ctx.fillStyle = fill;
    ctx.fill();
    if (border) {
      ctx.lineWidth = 2;
      ctx.strokeStyle = border;
      ctx.stroke();
    }
    if (inner) {
      cutRectPath(ctx, x + 4, y + 4, w - 8, h - 8, 3);
      ctx.lineWidth = 1;
      ctx.strokeStyle = inner;
      ctx.stroke();
    }
  }

  function hLine(ctx, x1, x2, y, color, thickness) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x1), Math.round(y), Math.round(x2 - x1), thickness || 1);
  }

  /* 普通文本：返回文本宽度，方便调试排版 */
  function text(ctx, str, x, y, size, color, opts) {
    opts = opts || {};
    ctx.font = U.font(size, opts.weight || 700, opts.mono);
    ctx.textAlign = opts.align || 'left';
    ctx.textBaseline = 'alphabetic';
    if (opts.stroke) {
      ctx.lineJoin = 'round';
      ctx.lineWidth = opts.strokeW || 3;
      ctx.strokeStyle = opts.stroke;
      ctx.strokeText(str, x, y);
    }
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
    ctx.textAlign = 'left';
  }

  function pixelSpark(ctx, x, y, size, color, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha === undefined ? 1 : alpha;
    ctx.fillStyle = color;
    const s = size;
    ctx.fillRect(x - s, y, s * 2 + 1, 1);
    ctx.fillRect(x, y - s, 1, s * 2 + 1);
    ctx.fillRect(x - 1, y - 1, 3, 3);
    ctx.restore();
  }

  /* ------------------------------------------------------------------ */
  /* Game                                                               */
  /* ------------------------------------------------------------------ */

  class Game {
    constructor(canvas, assets, audio, input) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.ctx.imageSmoothingEnabled = false;
      /* 2.1.0：主画布按实际显示倍率/DPR 渲染，逻辑坐标仍为 360×640。
         高分屏下文字按物理像素光栅化，中文字体更清晰。 */
      this.renderScaleX = 1;
      this.renderScaleY = 1;
      this.assets = assets;
      this.audio = audio;
      this.input = input;

      this.W = W;
      this.H = H;

      this.clock = 0;
      this.uiTime = 0;
      this.state = STATE.TITLE;
      this.stateFrames = 0;

      this.highScore = U.store.getInt(C.storage.highScoreKey, 0);
      this.muted = U.store.get(C.storage.mutedKey, '0') === '1';
      this.audio.setMuted(this.muted);

      this.score = 0;
      this.lives = C.player.startingLives;
      this.wave = 1;
      this.kills = 0;
      this.shotsFired = 0;
      this.shotsHit = 0;
      this.scoreLifeMilestones = 0; /* 已跨过的“分数奖命”门槛数量（新开一局重置） */
      this.runStartBest = this.highScore;
      this.newRecord = false;
      this.gradeLetter = 'C';
      this.gradeWord = '新兵蛋子';
      this.gradeColor = '#9fb6e8';

      this.player = {
        x: C.player.startX, y: C.player.baseY, prevX: 0, prevY: 0,
        alive: true, respawnTimer: 0, invincible: 0, cooldown: 0,
        energy: 0, spreadEnergy: 0, slashCooldown: 0,
        eatTimer: 0, eatTotal: 0, eatCooldown: 0,
        shootFlash: 0, tilt: 0, bobT: 0,
        /* 编队（最多三机）/ 被俘牵引 */
        dual: false, triple: false, wingSide: 1,
        pulling: false, pullT: 0, pullStartX: 0, pullStartY: 0, pullBoss: null, pullSide: 1
      };

      this.entries = [];
      this.entryCursor = 0;
      this.wavePhase = 'intro';
      this.waveClock = 0;
      this.combatUnlocked = false;
      this.diveTimer = 0;
      this.activeDivers = 0;
      this.enteringCount = 0;
      this.clearTimer = 0;
      this.waveTemplateName = '';
      this.totalRoster = 0;
      this.captureTimer = 0;
      this.candBuf = [];

      /* 奖励关 */
      this.isBonus = false;
      this.bonusPlan = [];
      this.bonus = {
        clock: 0, phase: 'idle', cursor: 0, kills: 0, total: 0, clearTimer: 0, perfect: false,
        tier: 0, pathMode: 'normal', speedMul: 1, groups: 0
      };

      this.skillActive = false;
      this.skillT = 0;
      this.skillId = 0;
      this.skillRadius = 0;
      this.skillOriginX = 0;
      this.skillOriginY = 0;

      /* 新技能状态 */
      this.shieldTimer = 0;
      this.shieldUsesLeft = Math.max(0, Math.floor(C.shield.perStage));

    /* K 斩击的圆形弧光（2.0） */
      this.slashFxT = 0;
      this.slashFxTotal = 1;
      this.slashFxX = 0;
      this.slashFxY = 0;
      this.slashFxOrigins = [];

      /* 第 30 关最终关的持续增援状态 */
      this.isFinalStage = false;
      this.finalRush = {
        active: false, initialCount: 0, initialDone: false,
        targetReinforcements: 0, reinforcementsSpawned: 0,
        cycleIndex: 0, timer: 0
      };
      this.lastClear = null;

      this.gameOverTimer = 0;
      this.debugInvincible = false;
      this.runInvincible = false;
      this.hardcore = false;
      this.endingLifeBonus = 0;
      this.endingLifeBonusLives = 0;
      this.finalBoss = null;
      this.splitGroups = new Map();
      this.nextSplitGroupId = 1;

      this.bannerMain = '';
      this.bannerSub = '';
      this.bannerFrames = 0;
      this.bannerTotal = 1;
      this.bannerTone = '#ffd166';

      this.shake = 0;
      this.shakeX = 0;
      this.shakeY = 0;
      this.screenFlash = 0;

      this.formSwayX = 0;
      this.formBob = new Array(C.formation.cols).fill(0);
      this._slotUsed = new Array(C.formation.cols * C.formation.rows).fill(false);
      this.tmp = { x: 0, y: 0 };

      /* 对象池 */
      this.playerBullets = new DMY.Pool(32, makeBullet);
      /* 1.7.2：散弹独立对象池；默认三机把 10 次储存全打空 = 10×5×3 = 150 发，留 10 发余量。 */
      this.spreadBullets = new DMY.Pool(160, makeBullet);
      this.enemyBullets = new DMY.Pool(C.enemyBulletPool, makeBullet);
      this.enemies = new DMY.Pool(40, makeEnemy);
      this.particles = new DMY.Pool(520, makeParticle);
      this.floats = new DMY.Pool(24, makeFloat);
      this.rescues = new DMY.Pool(4, makeRescue);

      /* 画布内可点击按钮区域（逻辑坐标） */
      this.buttons = {
        titleStart: { x: 24, y: 528, w: 156, h: 46 },
        titleHardcore: { x: 186, y: 528, w: 150, h: 46 },
        pauseResume: { x: 62, y: 294, w: 236, h: 38 },
        pauseRestart: { x: 62, y: 342, w: 112, h: 32 },
        pauseTitle: { x: 186, y: 342, w: 112, h: 32 },
        overRestart: { x: 34, y: 520, w: 142, h: 44 },
        overTitle: { x: 184, y: 520, w: 142, h: 44 },
        endingRestart: { x: 34, y: 520, w: 142, h: 44 },
        endingTitle: { x: 184, y: 520, w: 142, h: 44 }
      };

      /* 星空与预渲染星云背景 */
      this.stars = this._makeStars();
      this.bgCanvas = this._buildBackground();
      this.bgFx = this._makeBackgroundFx();

      this._resetStageAbilities();
      this._resetPlayer(true);
    }

    /* ================================================================ */
    /* 场景：背景                                                        */
    /* ================================================================ */

    _makeStars() {
      const stars = [];
      const palette = ['#ffffff', '#b9e6ff', '#ffd1ec', '#ffe6a8', '#a8b6ff'];
      const layers = [
        { count: 62, speedMin: 8, speedMax: 20, size: 1 },
        { count: 30, speedMin: 28, speedMax: 52, size: 1 },
        { count: 14, speedMin: 70, speedMax: 108, size: 2 }
      ];
      layers.forEach(function (layer) {
        for (let i = 0; i < layer.count; i++) {
          stars.push({
            x: U.rand(0, W),
            y: U.rand(0, H),
            speed: U.rand(layer.speedMin, layer.speedMax),
            size: layer.size,
            color: palette[U.randInt(0, palette.length - 1)],
            phase: U.rand(0, U.TAU),
            twinkle: U.rand(1.2, 3.4)
          });
        }
      });
      return stars;
    }

    _makeBackgroundFx() {
      const sparkles = [];
      const dust = [];
      const colors = ['#ffffff', '#9ff3ff', '#ffd1ec', '#ffe391', '#b9b6ff'];
      for (let i = 0; i < 24; i++) {
        sparkles.push({
          x: U.rand(6, W - 6),
          y: U.rand(18, H - 24),
          r: U.rand(1.4, 3.2),
          phase: U.rand(0, U.TAU),
          speed: U.rand(1.3, 3.4),
          color: colors[U.randInt(0, colors.length - 1)]
        });
      }
      for (let i = 0; i < 34; i++) {
        dust.push({
          x: U.rand(0, W),
          y: U.rand(0, H),
          vx: U.rand(-7, 7),
          vy: U.rand(5, 20),
          size: U.randInt(1, 2),
          phase: U.rand(0, U.TAU),
          speed: U.rand(1.2, 3.2),
          color: colors[U.randInt(0, colors.length - 1)]
        });
      }
      const meteors = [];
      for (let i = 0; i < 3; i++) {
        meteors.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, length: 0 });
      }
      return { sparkles: sparkles, dust: dust, meteors: meteors, meteorTimer: U.randInt(40, 120) };
    }

    _buildBackground() {
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const g = c.getContext('2d');

      const base = g.createLinearGradient(0, 0, 0, H);
      base.addColorStop(0, '#070b22');
      base.addColorStop(0.42, '#0b1034');
      base.addColorStop(0.78, '#140b30');
      base.addColorStop(1, '#070a1c');
      g.fillStyle = base;
      g.fillRect(0, 0, W, H);

      function blob(x, y, r, color) {
        const grad = g.createRadialGradient(x, y, 0, x, y, r);
        grad.addColorStop(0, color);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = grad;
        g.fillRect(x - r, y - r, r * 2, r * 2);
      }
      blob(36, 250, 230, 'rgba(40,132,255,0.20)');
      blob(336, 148, 200, 'rgba(196,72,255,0.18)');
      blob(64, 560, 210, 'rgba(255,84,168,0.12)');
      blob(300, 500, 180, 'rgba(74,92,255,0.15)');
      blob(180, 596, 160, 'rgba(64,204,255,0.13)');

      /* 远景小行星/星尘 */
      for (let i = 0; i < 110; i++) {
        const x = U.randInt(0, W - 1);
        const y = U.randInt(0, H - 1);
        g.globalAlpha = U.rand(0.15, 0.5);
        g.fillStyle = i % 5 === 0 ? '#ffd9a8' : i % 3 === 0 ? '#b7d8ff' : '#ffffff';
        g.fillRect(x, y, 1, 1);
      }
      g.globalAlpha = 1;

      /* 右上角环形行星（低对比，不抢角色） */
      g.save();
      g.translate(302, 98);
      g.rotate(-0.32);
      const pg = g.createLinearGradient(-28, -28, 28, 28);
      pg.addColorStop(0, '#3d4a9c');
      pg.addColorStop(0.55, '#22285f');
      pg.addColorStop(1, '#0d1236');
      g.fillStyle = pg;
      g.beginPath();
      g.arc(0, 0, 27, 0, U.TAU);
      g.fill();
      g.strokeStyle = 'rgba(160,196,255,0.32)';
      g.lineWidth = 1.5;
      g.beginPath();
      g.ellipse(0, 0, 43, 10, 0, 0, U.TAU);
      g.stroke();
      g.strokeStyle = 'rgba(10,14,44,0.5)';
      g.lineWidth = 3;
      g.beginPath();
      g.ellipse(0, 0, 31, 6, 0, 0.15, Math.PI - 0.15);
      g.stroke();
      g.fillStyle = 'rgba(150,196,255,0.20)';
      g.beginPath();
      g.arc(-9, -10, 9, 0, U.TAU);
      g.fill();
      g.restore();

      /* 底部蜜糖星云光带 */
      const horizon = g.createLinearGradient(0, H - 120, 0, H);
      horizon.addColorStop(0, 'rgba(255,154,80,0)');
      horizon.addColorStop(1, 'rgba(255,154,80,0.09)');
      g.fillStyle = horizon;
      g.fillRect(0, H - 120, W, 120);

      /* 暗角 */
      const vg = g.createRadialGradient(W / 2, H / 2, 190, W / 2, H / 2, 470);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,0.46)');
      g.fillStyle = vg;
      g.fillRect(0, 0, W, H);

      /* 细微扫描线（让整屏更像素化） */
      g.fillStyle = 'rgba(0,0,0,0.07)';
      for (let y = 0; y < H; y += 4) g.fillRect(0, y, W, 1);

      return c;
    }

    updateBackground() {
      const stars = this.stars;
      const step = DMY.STEP;
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        s.y += s.speed * step;
        if (s.y > H + 4) {
          s.y = -4;
          s.x = U.rand(0, W);
        }
      }
      const fx = this.bgFx;
      if (!fx) return;
      for (let i = 0; i < fx.dust.length; i++) {
        const d = fx.dust[i];
        d.x += d.vx * step;
        d.y += d.vy * step;
        if (d.y > H + 4) {
          d.y = -4;
          d.x = U.rand(0, W);
        }
        if (d.x < -4) d.x = W + 4;
        else if (d.x > W + 4) d.x = -4;
      }
      for (let i = 0; i < fx.meteors.length; i++) {
        const m = fx.meteors[i];
        if (!m.active) continue;
        m.x += m.vx * step;
        m.y += m.vy * step;
        m.life--;
        if (m.life <= 0 || m.y > H + 60 || m.x < -80 || m.x > W + 80) m.active = false;
      }
      fx.meteorTimer--;
      if (fx.meteorTimer <= 0) {
        const cfg = C.backgroundFx || {};
        const minF = Math.max(1, Math.floor(cfg.meteorMinFrames || 0));
        const maxF = Math.max(minF, Math.floor(cfg.meteorMaxFrames || 0));
        fx.meteorTimer = U.randInt(minF, maxF);
        let slot = null;
        for (let i = 0; i < fx.meteors.length; i++) {
          if (!fx.meteors[i].active) { slot = fx.meteors[i]; break; }
        }
        if (slot) {
          const dir = U.chance(0.5) ? 1 : -1;
          slot.active = true;
          slot.x = dir > 0 ? U.rand(-30, W * 0.55) : U.rand(W * 0.45, W + 30);
          slot.y = U.rand(-30, H * 0.28);
          slot.vx = dir * U.rand(170, 260);
          slot.vy = U.rand(210, 320);
          slot.maxLife = U.randInt(36, 62);
          slot.life = slot.maxLife;
          slot.length = U.rand(20, 36);
        }
      }
    }

    _drawStars(ctx) {
      const stars = this.stars;
      const t = this.uiTime;
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        if (s.y < -2 || s.y > H + 2) continue;
        const tw = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * s.twinkle + s.phase));
        ctx.globalAlpha = tw;
        ctx.fillStyle = s.color;
        const x = Math.round(s.x);
        const y = Math.round(s.y);
        ctx.fillRect(x, y, s.size, s.size);
        if (s.size > 1) {
          ctx.globalAlpha = tw * 0.35;
          ctx.fillRect(x, y - 2, 1, 2);
        }
      }
      ctx.globalAlpha = 1;
    }

    _drawBackgroundFx(ctx) {
      const cfg = C.backgroundFx || {};
      const fx = this.bgFx;
      if (!fx) return;
      const t = this.uiTime;
      const auroraAlpha = U.clamp(cfg.auroraAlpha === undefined ? 0 : cfg.auroraAlpha, 0, 0.5);
      const scanAlpha = U.clamp(cfg.scanlineAlpha === undefined ? 0 : cfg.scanlineAlpha, 0, 0.3);

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      /* 漂移的星云光团 */
      const orbs = [
        { x: W * 0.2 + Math.sin(t * 0.22) * 28, y: H * 0.44 + Math.cos(t * 0.17) * 34, r: 96, color: '64,160,255', a: 0.09 },
        { x: W * 0.82 + Math.cos(t * 0.19 + 1) * 24, y: H * 0.63 + Math.sin(t * 0.16) * 30, r: 90, color: '255,100,196', a: 0.075 },
        { x: W * 0.52 + Math.sin(t * 0.14 + 2) * 40, y: H * 0.82 + Math.cos(t * 0.2) * 22, r: 110, color: '255,170,96', a: 0.05 }
      ];
      for (let i = 0; i < orbs.length; i++) {
        const o = orbs[i];
        const g = ctx.createRadialGradient(o.x, o.y, 0, o.x, o.y, o.r);
        g.addColorStop(0, 'rgba(' + o.color + ',' + (o.a + auroraAlpha * 0.2).toFixed(3) + ')');
        g.addColorStop(1, 'rgba(' + o.color + ',0)');
        ctx.fillStyle = g;
        ctx.fillRect(o.x - o.r, o.y - o.r, o.r * 2, o.r * 2);
      }

      /* 两条流动的极光带 */
      if (auroraAlpha > 0.002) {
        for (let b = 0; b < 2; b++) {
          const baseY = b === 0 ? 92 : 438;
          const amp = b === 0 ? 17 : 22;
          const dir = b === 0 ? 1 : -1;
          const bandH = b === 0 ? 58 : 70;
          ctx.beginPath();
          for (let x = -20; x <= W + 20; x += 12) {
            const y = baseY + Math.sin(x * 0.021 + t * 0.7 * dir + b * 1.7) * amp +
              Math.sin(x * 0.009 - t * 0.45 * dir) * amp * 0.5;
            if (x === -20) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          for (let x = W + 20; x >= -20; x -= 12) {
            const y = baseY + bandH + Math.sin(x * 0.017 - t * 0.35 * dir + b) * amp * 0.5;
            ctx.lineTo(x, y);
          }
          ctx.closePath();
          const grad = ctx.createLinearGradient(0, baseY, 0, baseY + bandH);
          grad.addColorStop(0, (b === 0 ? 'rgba(70,210,255,' : 'rgba(196,112,255,') + auroraAlpha.toFixed(3) + ')');
          grad.addColorStop(0.55, (b === 0 ? 'rgba(96,128,255,' : 'rgba(255,110,212,') + (auroraAlpha * 0.35).toFixed(3) + ')');
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = grad;
          ctx.fill();
        }
      }

      /* 向下扫过的扫描光带 */
      if (scanAlpha > 0.002) {
        const sy = ((t * 30) % (H + 130)) - 70;
        const sg = ctx.createLinearGradient(0, sy, 0, sy + 100);
        sg.addColorStop(0, 'rgba(120,230,255,0)');
        sg.addColorStop(0.45, 'rgba(120,230,255,' + scanAlpha.toFixed(3) + ')');
        sg.addColorStop(0.52, 'rgba(255,245,210,' + (scanAlpha * 0.85).toFixed(3) + ')');
        sg.addColorStop(1, 'rgba(120,230,255,0)');
        ctx.fillStyle = sg;
        ctx.fillRect(0, sy, W, 100);
      }

      /* 背景微尘 */
      for (let i = 0; i < fx.dust.length; i++) {
        const d = fx.dust[i];
        const tw = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(t * d.speed + d.phase));
        ctx.globalAlpha = tw * 0.7;
        ctx.fillStyle = d.color;
        ctx.fillRect(Math.round(d.x), Math.round(d.y), d.size, d.size);
      }

      /* 闪烁十字星 */
      for (let i = 0; i < fx.sparkles.length; i++) {
        const s = fx.sparkles[i];
        const tw = Math.pow(0.5 + 0.5 * Math.sin(t * s.speed + s.phase), 2);
        const arm = Math.round(s.r + tw * 2.4);
        const x = Math.round(s.x);
        const y = Math.round(s.y);
        ctx.globalAlpha = 0.16 + tw * 0.65;
        ctx.fillStyle = s.color;
        ctx.fillRect(x - arm, y, arm * 2 + 1, 1);
        ctx.fillRect(x, y - arm, 1, arm * 2 + 1);
        ctx.globalAlpha = 0.35 + tw * 0.6;
        ctx.fillRect(x - 1, y - 1, 2, 2);
      }
      ctx.globalAlpha = 1;

      /* 流星 */
      for (let i = 0; i < fx.meteors.length; i++) {
        const m = fx.meteors[i];
        if (!m.active) continue;
        const speed = Math.hypot(m.vx, m.vy) || 1;
        const tx = m.x - (m.vx / speed) * m.length;
        const ty = m.y - (m.vy / speed) * m.length;
        const fade = U.clamp(m.life / 12, 0, 1);
        const mg = ctx.createLinearGradient(tx, ty, m.x, m.y);
        mg.addColorStop(0, 'rgba(255,255,255,0)');
        mg.addColorStop(0.75, 'rgba(159,243,255,' + (0.6 * fade).toFixed(3) + ')');
        mg.addColorStop(1, 'rgba(255,250,222,' + (0.95 * fade).toFixed(3) + ')');
        ctx.strokeStyle = mg;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(m.x, m.y);
        ctx.stroke();
        ctx.globalAlpha = 0.9 * fade;
        ctx.fillStyle = '#fffbe6';
        ctx.fillRect(Math.round(m.x) - 1, Math.round(m.y) - 1, 3, 3);
        ctx.globalAlpha = 1;
      }

      ctx.restore();
    }

    /* ================================================================ */
    /* 通用状态辅助                                                      */
    /* ================================================================ */

    _resetPlayer(full) {
      const p = this.player;
      p.x = C.player.startX;
      p.y = C.player.baseY;
      p.prevX = p.x;
      p.prevY = p.y;
      p.alive = true;
      p.respawnTimer = 0;
      p.invincible = 0;
      p.cooldown = 0;
      p.shootFlash = 0;
      p.tilt = 0;
      p.bobT = 0;
      p.dual = false;
      p.triple = false;
      p.wingSide = 1;
      p.pulling = false;
      p.pullT = 0;
      p.pullBoss = null;
      p.pullSide = 1;
      p.pullStartX = p.x;
      p.pullStartY = p.y;
      p.slashCooldown = 0;
      p.eatTimer = 0;
      p.eatTotal = 0;
      p.eatCooldown = 0;
      if (full) {
        p.energy = 0;
        p.spreadEnergy = 0;
      }
    }

    /* 当前编队的所有自机横坐标：单机 1 个、双机 2 个、三机 3 个（两翼在主机两侧）。 */
    _playerShipXs(p) {
      p = p || this.player;
      const gap = C.dual.gap;
      if (p.triple) return [p.x, p.x + p.wingSide * gap, p.x - p.wingSide * gap];
      if (p.dual) return [p.x, p.x + p.wingSide * gap];
      return [p.x];
    }

    _playerShipCount(p) {
      return this._playerShipXs(p).length;
    }

    /* 主机可移动范围：把两翼的出界余量算进去。 */
    _playerBounds(p) {
      p = p || this.player;
      const xs = this._playerShipXs(p);
      let lo = 0, hi = 0;
      for (let i = 0; i < xs.length; i++) {
        const off = xs[i] - p.x;
        if (off < lo) lo = off;
        if (off > hi) hi = off;
      }
      return { minX: C.player.marginX - lo, maxX: W - C.player.marginX - hi };
    }

    _clampPlayerX(p) {
      const b = this._playerBounds(p);
      p.x = U.clamp(p.x, b.minX, b.maxX);
    }

    _resetWorldObjects() {
      this.player.pulling = false;
      this.player.pullBoss = null;
      this.player.pullT = 0;
      this.playerBullets.releaseAll();
      this.spreadBullets.releaseAll();
      this.enemyBullets.releaseAll();
      this.enemies.releaseAll();
      this.particles.releaseAll();
      this.floats.releaseAll();
      this.rescues.releaseAll();
      this.entries.length = 0;
      this.entryCursor = 0;
      this.enteringCount = 0;
      this.activeDivers = 0;
      this.combatUnlocked = false;
      this.diveTimer = 0;
      this.clearTimer = 0;
      this.captureTimer = 0;
      this.isBonus = false;
      this.bonusPlan.length = 0;
      this.bonus.phase = 'idle';
      this.bonus.clock = 0;
      this.bonus.cursor = 0;
      this.bonus.kills = 0;
      this.bonus.total = 0;
      this.bonus.clearTimer = 0;
      this.bonus.perfect = false;
      this.skillActive = false;
      this.skillT = 0;
      this.skillRadius = 0;
      this._resetStageAbilities();
      this.isFinalStage = false;
      this.finalRush.active = false;
      this.finalRush.initialDone = false;
      this.finalRush.targetReinforcements = 0;
      this.finalRush.reinforcementsSpawned = 0;
      this.finalRush.cycleIndex = 0;
      this.finalRush.initialCount = 0;
      this.finalRush.timer = 0;
      this.slashFxT = 0;
      this.slashFxOrigins.length = 0;
      this.bannerFrames = 0;
      this.bannerMain = '';
      this.bannerSub = '';
      this.shake = 0;
      this.shakeX = 0;
      this.shakeY = 0;
      this.screenFlash = 0;
      this.gameOverTimer = 0;
      this.finalBoss = null;
      this.splitGroups.clear();
      this.nextSplitGroupId = 1;
      this.endingLifeBonus = 0;
      this.endingLifeBonusLives = 0;
    }

    _resetStageAbilities() {
      this.shieldTimer = 0;
      this.shieldUsesLeft = Math.max(0, Math.floor(C.shield.perStage));
    }

    toggleMute() {
      this.muted = !this.muted;
      this.audio.setMuted(this.muted);
      U.store.set(C.storage.mutedKey, this.muted ? '1' : '0');
      if (!this.muted) this.audio.play('uiClick');
    }

    setMuted(muted) {
      const next = !!muted;
      if (next === this.muted) return;
      this.muted = next;
      this.audio.setMuted(this.muted);
      U.store.set(C.storage.mutedKey, this.muted ? '1' : '0');
    }

    pause() {
      if (this.state !== STATE.PLAYING) return;
      this.state = STATE.PAUSED;
      this.stateFrames = 0;
      this.audio.play('pause');
    }

    resume() {
      if (this.state !== STATE.PAUSED) return;
      this.state = STATE.PLAYING;
      this.stateFrames = 0;
      this.audio.play('resume');
    }

    goTitle() {
      this._resetWorldObjects();
      this.runInvincible = false;
      this.hardcore = false;
      this.player.alive = false;
      this.player.respawnTimer = 0;
      this.player.invincible = 0;
      this.player.dual = false;
      this.player.triple = false;
      this.player.pulling = false;
      this.player.pullBoss = null;
      this.state = STATE.TITLE;
      this.stateFrames = 0;
      this.audio.play('uiClick');
    }

    startRun(opts) {
      /* 完整重开：清空所有池、计时器、波次与技能状态 */
      this._resetWorldObjects();
      this._resetPlayer(true);
      this.runInvincible = !!(opts && opts.invincible && C.secret && C.secret.invincible);
      this.hardcore = !!(opts && opts.hardcore);
      this.score = 0;
      this.lives = Math.max(1, C.player.startingLives);
      this.kills = 0;
      this.shotsFired = 0;
      this.shotsHit = 0;
      this.scoreLifeMilestones = 0;
      this.runStartBest = this.highScore;
      this.newRecord = false;
      this.gradeLetter = 'C';
      this.gradeWord = '新兵蛋子';
      this.gradeColor = '#9fb6e8';
      this.skillId = 0;
      this.state = STATE.PLAYING;
      this.stateFrames = 0;
      this.wave = 0;
      this.audio.play('gameStart');
      this.startWave(1);
    }

    enterGameOver() {
      this.skillActive = false;
      this.player.pulling = false;
      this.player.pullBoss = null;
      this.rescues.releaseAll();
      this.screenFlash = 0;
      this.shake = 0;
      this.shakeX = 0;
      this.shakeY = 0;
      this.newRecord = this.score > this.runStartBest && this.score > 0;
      if (this.score > this.highScore) {
        this.highScore = this.score;
        U.store.set(C.storage.highScoreKey, this.highScore);
      }
      /* 结算评价 */
      let letter = 'C';
      let word = '新兵蛋子';
      let color = '#9fb6e8';
      if (this.score >= 8000) { letter = 'S'; word = '糖分战神'; color = '#ffd166'; }
      else if (this.score >= 4000) { letter = 'A'; word = '王牌飞行员'; color = '#8ff3ff'; }
      else if (this.score >= 1500) { letter = 'B'; word = '可靠僚机'; color = '#b49cff'; }
      this.gradeLetter = letter;
      this.gradeWord = word;
      this.gradeColor = color;
      this.state = STATE.GAMEOVER;
      this.stateFrames = 0;
      this.audio.play('gameOver');
    }

    _readClearRecords() {
      if (!C.storage || !C.storage.clearRecordsKey) return [];
      const raw = U.store.get(C.storage.clearRecordsKey, '');
      if (!raw) return [];
      try {
        const arr = JSON.parse(raw);
        return Array.isArray(arr) ? arr : [];
      } catch (err) {
        return [];
      }
    }

    _recordClear() {
      const max = Math.max(1, Math.floor(C.ending && C.ending.recordsMax ? C.ending.recordsMax : 10));
      const record = {
        score: Math.max(0, Math.floor(this.score)),
        kills: Math.max(0, Math.floor(this.kills)),
        wave: Math.max(1, Math.floor(this.wave)),
        invincible: !!this.runInvincible,
        at: Date.now()
      };
      let list = this._readClearRecords();
      list.unshift(record);
      if (list.length > max) list.length = max;
      if (C.storage && C.storage.clearRecordsKey) {
        U.store.set(C.storage.clearRecordsKey, JSON.stringify(list));
      }
      this.lastClear = record;
      this.clearRecords = list;
    }

    enterEnding() {
      this.skillActive = false;
      this.player.pulling = false;
      this.player.pullBoss = null;
      this.rescues.releaseAll();
      this.screenFlash = 0;
      this.shake = 0;
      this.shakeX = 0;
      this.shakeY = 0;
      this.newRecord = this.score > this.runStartBest && this.score > 0;
      if (this.score > this.highScore) {
        this.highScore = this.score;
        U.store.set(C.storage.highScoreKey, this.highScore);
      }
      let letter = 'C';
      let word = '新兵蛋子';
      let color = '#9fb6e8';
      if (this.score >= 8000) { letter = 'S'; word = '糖分战神'; color = '#ffd166'; }
      else if (this.score >= 4000) { letter = 'A'; word = '王牌飞行员'; color = '#8ff3ff'; }
      else if (this.score >= 1500) { letter = 'B'; word = '可靠僚机'; color = '#b49cff'; }
      this.gradeLetter = letter;
      this.gradeWord = word;
      this.gradeColor = color;
      this._recordClear();
      this.finalRush.active = false;
      this.isFinalStage = false;
      this.state = STATE.ENDING;
      this.stateFrames = 0;
      this.audio.play('gameClear');
    }

    /* ================================================================ */
    /* 输入与主更新                                                      */
    /* ================================================================ */

    update() {
      const input = this.input;
      this.clock++;
      this.uiTime += DMY.STEP;
      this.stateFrames++;
      this.updateBackground();

      if (input.wasPressed('mute')) this.toggleMute();

      switch (this.state) {
        case STATE.TITLE:
          this._updateTitle();
          break;
        case STATE.PLAYING:
          this._updatePlaying();
          break;
        case STATE.PAUSED:
          this._updatePaused();
          break;
        case STATE.GAMEOVER:
          this._updateGameOver();
          break;
        case STATE.ENDING:
          this._updateEnding();
          break;
        default:
          break;
      }
      input.endFrame();
    }

    _updateTitle() {
      const input = this.input;
      if (input.wasPressed('pointer')) {
        const secret = C.secret || {};
        if (
          secret.invincible &&
          this._inRect(input.pointer.x, input.pointer.y, {
            x: secret.hotspotX, y: secret.hotspotY, w: secret.hotspotW, h: secret.hotspotH
          })
        ) {
          this.startRun({ invincible: true });
        } else if (this._inRect(input.pointer.x, input.pointer.y, this.buttons.titleHardcore)) {
          this.startRun({ hardcore: true });
        } else {
          this.startRun();
        }
        return;
      }
      if (input.wasPressed('hardcore')) {
        this.startRun({ hardcore: true });
        return;
      }
      if (input.wasPressed('fire')) {
        this.startRun();
      }
    }

    _updatePaused() {
      const input = this.input;
      if (input.wasPressed('pause') || input.wasPressed('fire')) {
        this.resume();
        return;
      }
      if (input.wasPressed('restart')) {
        this.startRun({ hardcore: this.hardcore });
        return;
      }
      if (input.wasPressed('back')) {
        this.goTitle();
        return;
      }
      if (input.wasPressed('pointer')) {
        const x = input.pointer.x;
        const y = input.pointer.y;
        if (this._inRect(x, y, this.buttons.pauseResume)) this.resume();
        else if (this._inRect(x, y, this.buttons.pauseRestart)) this.startRun({ hardcore: this.hardcore });
        else if (this._inRect(x, y, this.buttons.pauseTitle)) this.goTitle();
      }
    }

    _updateGameOver() {
      const input = this.input;
      if (input.wasPressed('fire') || input.wasPressed('restart')) {
        this.startRun({ hardcore: this.hardcore });
        return;
      }
      if (input.wasPressed('back')) {
        this.goTitle();
        return;
      }
      if (input.wasPressed('pointer')) {
        const x = input.pointer.x;
        const y = input.pointer.y;
        if (this._inRect(x, y, this.buttons.overRestart)) this.startRun({ hardcore: this.hardcore });
        else if (this._inRect(x, y, this.buttons.overTitle)) this.goTitle();
      }
    }

    _updateEnding() {
      const input = this.input;
      if (input.wasPressed('fire') || input.wasPressed('restart')) {
        this.startRun({ hardcore: this.hardcore });
        return;
      }
      if (input.wasPressed('back')) {
        this.goTitle();
        return;
      }
      if (input.wasPressed('pointer')) {
        const x = input.pointer.x;
        const y = input.pointer.y;
        if (this._inRect(x, y, this.buttons.endingRestart)) this.startRun({ hardcore: this.hardcore });
        else if (this._inRect(x, y, this.buttons.endingTitle)) this.goTitle();
      }
    }

    _inRect(x, y, r) {
      return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
    }

    /* ================================================================ */
    /* 波次与编队                                                        */
    /* ================================================================ */

    slotBaseX(col) {
      const F = C.formation;
      return F.centerX + (col - (F.cols - 1) / 2) * F.colSpacing;
    }

    slotBaseY(row) {
      return C.formation.topY + row * C.formation.rowSpacing;
    }

    slotX(e) {
      return this.slotBaseX(e.col) + this.formSwayX;
    }

    slotY(e) {
      return this.slotBaseY(e.row) + (this.formBob[e.col] || 0);
    }

    _updateFormationOffsets() {
      const F = C.formation;
      const t = this.waveClock * DMY.STEP;
      this.formSwayX = Math.sin(t * F.swaySpeed) * F.swayAmplitude;
      for (let c = 0; c < F.cols; c++) {
        this.formBob[c] = Math.sin(t * F.bobSpeed + c * 0.55) * F.bobAmplitude;
      }
    }

    enemySpeedMul() {
      return Math.min(C.dive.speedMaxMul, 1 + (this.wave - 1) * C.dive.speedPerWave);
    }

    hardcoreT() {
      if (!this.hardcore) return 0;
      const finalWave = Math.max(2, Math.floor(C.final && C.final.wave ? C.final.wave : 30));
      return U.clamp((this.wave - 1) / (finalWave - 1), 0, 1);
    }

    _hardcoreLerp(a, b, t) {
      return a + (b - a) * t;
    }

    slashCooldownFrames() {
      if (this.hardcore) {
        return Math.max(1, Math.floor(Number(C.hardcore.slashCooldownFrames) || 60));
      }
      return Math.max(1, Math.floor(Number(C.slash.cooldownFrames) || 180));
    }

    diveIntervalFrames() {
      const base = Math.max(
        C.dive.intervalMinFrames,
        C.dive.intervalFrames - (this.wave - 1) * C.dive.intervalDecayPerWave
      );
      if (!this.hardcore) return base;
      const h = C.hardcore;
      return Math.max(8, Math.round(base * this._hardcoreLerp(h.diveIntervalMulBase, h.diveIntervalMulEnd, this.hardcoreT())));
    }

    maxConcurrentDivers() {
      const extraEvery = Math.max(1, C.dive.extraConcurrentEveryWaves);
      const extra = Math.floor((this.wave - 1) / extraEvery);
      let max = Math.max(1, Math.min(C.dive.maxConcurrentMax, C.dive.maxConcurrentBase + extra));
      if (this.hardcore) {
        const h = C.hardcore;
        max += Math.max(0, Math.round(this._hardcoreLerp(h.extraDiversBase, h.extraDiversEnd, this.hardcoreT())));
      }
      return max;
    }

    _enemyFireIntervalFrames() {
      const base = C.enemyFire.intervalFrames + U.randInt(0, C.enemyFire.intervalJitterFrames);
      if (!this.hardcore) return base;
      const h = C.hardcore;
      return Math.max(10, Math.round(base * this._hardcoreLerp(h.fireIntervalMulBase, h.fireIntervalMulEnd, this.hardcoreT())));
    }

    _hardcoreNoDiveFrames() {
      if (!this.hardcore) return 150;
      const h = C.hardcore;
      return Math.max(24, Math.round(150 * this._hardcoreLerp(h.noDiveMulBase, h.noDiveMulEnd, this.hardcoreT())));
    }

    enemyBulletSpeed() {
      return Math.min(
        C.enemyFire.bulletSpeedMax,
        C.enemyFire.bulletSpeed + (this.wave - 1) * C.enemyFire.bulletSpeedPerWave
      );
    }

    _buildEntries(target, rows, startFrame, intervalFrames, rowGapFrames) {
      const F = C.formation;
      target.length = 0;
      let cursor = startFrame;
      let order = 0;
      for (let r = 0; r < F.rows; r++) {
        const rowStr = rows[r] || '';
        let rowCount = 0;
        for (let c = 0; c < F.cols; c++) {
          const token = rowStr.charAt(c);
          const type = C.waves.tokenToEnemy[token];
          if (!type) continue;
          const slot = r * F.cols + c;
          const side = c < F.cols / 2 ? -1 : 1;
          target.push({
            type: type, col: c, row: r, slot: slot,
            spawnFrame: cursor, side: side, order: order
          });
          cursor += intervalFrames;
          rowCount++;
          order++;
        }
        if (rowCount > 0) cursor += rowGapFrames;
      }
      return target.length;
    }

    _isFinalWave(wave) {
      const fw = C.final ? Math.max(1, Math.floor(C.final.wave)) : 0;
      return fw > 0 && wave === fw;
    }

    startWave(wave) {
      const F = C.formation;
      if (this.player.pulling) this._abortPlayerPull(false);
      this.isBonus = false;
      this.bonusPlan.length = 0;
      this.bonus.phase = 'idle';
      this.wave = wave;
      this.wavePhase = 'intro';
      this.waveClock = 0;
      this.entryCursor = 0;
      this.entries.length = 0;
      this.enteringCount = 0;
      this.activeDivers = 0;
      this.combatUnlocked = false;
      this.diveTimer = 0;
      this.clearTimer = 0;
      this.captureTimer = 0;
      this.splitGroups.clear();
      this.nextSplitGroupId = 1;
      this.finalBoss = null;
      this._resetStageAbilities();
      this.skillActive = false;
      this.skillT = 0;
      this.skillRadius = 0;
      this.enemies.releaseAll();
      this.enemyBullets.releaseAll();
      this.playerBullets.releaseAll();
      this.spreadBullets.releaseAll();

      const templates = C.waves.templates;
      const finalWave = this._isFinalWave(wave);
      this.isFinalStage = finalWave;
      this.finalRush.active = finalWave;
      this.finalRush.initialDone = false;
      this.finalRush.initialCount = 0;
      this.finalRush.targetReinforcements = 0;
      this.finalRush.reinforcementsSpawned = 0;
      this.finalRush.cycleIndex = 0;
      this.finalRush.timer = 0;

      let rows;
      let intervalFrames;
      let rowGapFrames;
      if (finalWave) {
        rows = C.final.initialRows || [];
        intervalFrames = Math.max(1, Math.floor(C.final.entryIntervalFrames || C.entry.intervalFrames));
        rowGapFrames = Math.max(0, Math.floor(C.final.rowGapFrames || 0));
        this.waveTemplateName = C.final.name || '最终关';
      } else {
        const tpl = templates[(Math.max(1, wave) - 1) % templates.length];
        rows = tpl.rows;
        intervalFrames = Math.max(1, Math.floor(C.entry.intervalFrames));
        rowGapFrames = Math.max(0, Math.floor(C.entry.rowGapFrames));
        this.waveTemplateName = tpl.name || '';
      }
      this._buildEntries(
        this.entries, rows,
        C.entry.introFrames + C.entry.startDelayFrames,
        intervalFrames, rowGapFrames
      );
      this.totalRoster = this.entries.length;
      if (finalWave) {
        this.finalRush.initialCount = this.entries.length;
        this.finalRush.targetReinforcements = Math.max(
          0, Math.floor(C.final.totalEnemies) - this.entries.length
        );
      }
      if (finalWave) this._spawnFinalBoss();
      this._markSplitterPlan();

      const sub = wave === 1 ? '击落所有敌方模型 · ' + this.waveTemplateName : this.waveTemplateName;
      if (finalWave) {
        this.setBanner('FINAL WAVE', '第 ' + U.pad(wave, 2) + ' 关 · ' + sub + ' · 敌军 ' + Math.floor(C.final.totalEnemies), C.waves.bannerFrames, '#ff8fa3');
      } else {
        this.setBanner('WAVE ' + U.pad(wave, 2), sub, C.waves.bannerFrames, '#ffd166');
      }
    }

    _finalQuotaSatisfied() {
      if (!this.isFinalStage || !this.finalRush.active) return true;
      return this.finalRush.reinforcementsSpawned >= this.finalRush.targetReinforcements;
    }

    _updateFinalReinforcements() {
      if (!this.isFinalStage || !this.finalRush.active) return;
      if (this.isBonus || this.wavePhase !== 'active') return;
      const fr = this.finalRush;
      if (!fr.initialDone) {
        if (this.entryCursor >= this.entries.length && this.enteringCount === 0) {
          fr.initialDone = true;
          fr.timer = Math.max(0, Math.floor(C.final.reinforcementStartDelayFrames));
        }
        return;
      }
      if (fr.reinforcementsSpawned >= fr.targetReinforcements) return;
      if (fr.timer > 0) {
        fr.timer--;
        return;
      }
      const F = C.formation;
      const totalSlots = F.cols * F.rows;
      const used = this._slotUsed;
      used.fill(false);
      const items = this.enemies.items;
      for (let i = 0; i < this.enemies.size; i++) {
        const e = items[i];
        if (e.active && e.slot >= 0 && e.slot < totalSlots) used[e.slot] = true;
      }
      const free = [];
      for (let s = 0; s < totalSlots; s++) if (!used[s]) free.push(s);
      if (free.length === 0) {
        fr.timer = 6;
        return;
      }
      const cycle = C.final.reinforcementCycle && C.final.reinforcementCycle.length
        ? C.final.reinforcementCycle
        : ['kimi'];
      let type = cycle[fr.cycleIndex % cycle.length];
      if (!M.enemyTypes[type] || !C.enemies.stats[type]) type = 'kimi';
      const slot = free[U.randInt(0, free.length - 1)];
      const col = slot % F.cols;
      const row = Math.floor(slot / F.cols);
      const entry = {
        type: type, col: col, row: row, slot: slot,
        spawnFrame: this.waveClock, side: col < F.cols / 2 ? -1 : 1, order: 0
      };
      if (this.spawnEntry(entry)) {
        fr.reinforcementsSpawned++;
        fr.cycleIndex++;
        fr.timer = Math.max(1, Math.floor(C.final.reinforcementIntervalFrames));
      } else {
        fr.timer = 6;
      }
    }

    _markSplitterPlan() {
      const sp = C.splitter;
      if (this.wave < sp.waveStart) return;
      if (!U.chance(sp.chancePerWave)) return;
      const maxPerWave = Math.max(1, Math.floor(sp.maxPerWave));
      const count = Math.max(1, Math.min(
        maxPerWave,
        Math.floor(sp.perWaveBase) + Math.floor(
          (this.wave - sp.waveStart) / Math.max(1, Math.floor(sp.perWaveEveryWaves))
        )
      ));
      const zako = [];
      const goei = [];
      for (let i = 0; i < this.entries.length; i++) {
        const entry = this.entries[i];
        const def = M.enemyTypes[entry.type];
        if (!def) continue;
        if (def.role === 'zako') zako.push(entry);
        else if (def.role === 'goei') goei.push(entry);
      }
      const chosen = [];
      const zakoPool = zako.slice();
      const goeiPool = goei.slice();
      while (chosen.length < count && zakoPool.length > 0) {
        chosen.push(zakoPool.splice(U.randInt(0, zakoPool.length - 1), 1)[0]);
      }
      while (chosen.length < count && goeiPool.length > 0) {
        chosen.push(goeiPool.splice(U.randInt(0, goeiPool.length - 1), 1)[0]);
      }
      for (let i = 0; i < chosen.length; i++) chosen[i].splitter = true;
      /* 少数情况下把其中一架蜜蜂换成蝴蝶（每波最多一次） */
      if (goei.length > 0 && chosen.length > 0 && U.chance(sp.goeiChance)) {
        const zakoChosen = chosen.filter(function (e) {
          return M.enemyTypes[e.type] && M.enemyTypes[e.type].role === 'zako';
        });
        const goeiFree = goei.filter(function (e) { return !e.splitter; });
        if (zakoChosen.length > 0 && goeiFree.length > 0) {
          zakoChosen[U.randInt(0, zakoChosen.length - 1)].splitter = false;
          goeiFree[U.randInt(0, goeiFree.length - 1)].splitter = true;
        }
      }
    }

    setBanner(main, sub, frames, tone) {
      this.bannerMain = main;
      this.bannerSub = sub;
      this.bannerFrames = frames;
      this.bannerTotal = Math.max(1, frames);
      this.bannerTone = tone || '#ffd166';
    }

    spawnEntry(entry) {
      const e = this.enemies.obtain();
      if (!e) return false;
      const def = M.enemyTypes[entry.type];
      const stats = C.enemies.stats[entry.type];
      const speedMul = this.enemySpeedMul();

      e.type = entry.type;
      e.def = def;
      e.role = def.role;
      e.state = 'enter';
      e.slot = entry.slot;
      e.col = entry.col;
      e.row = entry.row;
      e.hp = stats.hp;
      e.maxHp = stats.hp;
      e.hitFlash = 0;
      e.skillMark = -1;
      e.noDiveFrames = 0;
      e.fireTimer = 0;
      e.t = 0;
      e.splitter = !!entry.splitter;
      e.splitGroup = -1;
      e.dualPull = null;
      e.splitterTimer = -1;
      e.splitterPrepTotal = 0;
      e.wingA = null;
      e.wingB = null;
      e.followLeader = null;
      e.followSide = 0;
      e.followGapX = 0;
      e.followGapY = 0;
      e.captive = false;
      e.capPhase = '';
      e.loopCount = 0;
      e.goeiTargetX = 0;
      e.bT = 0;
      e.trailTimer = 0;
      e.frames = Math.max(18, C.entry.durationFrames / speedMul);
      e.entrySide = entry.side;
      e.trailTimer = U.randInt(2, 5);
      e.flutterPhase = U.rand(0, U.TAU);
      e.divePhase = 'attack';

      const slotBaseX = this.slotBaseX(entry.col);
      const slotY = this.slotBaseY(entry.row);
      e.entP0x = entry.side < 0 ? -38 : W + 38;
      e.entP0y = 118 + entry.row * 16 + U.rand(-6, 6);
      e.entC1x = C.formation.centerX - entry.side * 34;
      e.entC1y = 318 + (C.formation.rows - 1 - entry.row) * 16;
      e.entC2x = slotBaseX + entry.side * 94;
      e.entC2y = slotY - 72;

      e.prevX = e.entP0x;
      e.prevY = e.entP0y;
      U.bezier(
        e.entP0x, e.entP0y, e.entC1x, e.entC1y, e.entC2x, e.entC2y,
        this.slotX(e), this.slotY(e), 0, this.tmp
      );
      e.x = this.tmp.x;
      e.y = this.tmp.y;
      e.angle = 0;
      this.enteringCount++;
      return true;
    }

    /* 2.0：第 30 关后方的小恶魔最终 Boss（高清 108×152 / 60 血 / 10000 分）。 */
    _spawnFinalBoss() {
      const sb = C.final.superBoss || {};
      const def = M.enemyTypes.glok;
      const stats = C.enemies.stats.glok;
      if (!def || !stats) return null;
      const b = this.enemies.obtain();
      if (!b) return null;
      b.type = 'glok';
      b.def = def;
      b.role = 'boss';
      b.state = 'finalBoss';
      b.slot = -1;
      b.col = 3;
      b.row = 0;
      b.hp = Math.max(1, Math.floor(stats.hp));
      b.maxHp = b.hp;
      b.hitFlash = 0;
      b.skillMark = -1;
      b.noDiveFrames = 0;
      b.trailTimer = 0;
      b.x = Number(sb.x) || W / 2;
      b.y = Number(sb.y) || 300;
      b.prevX = b.x;
      b.prevY = b.y;
      b.angle = 0;
      b.t = 0;
      b.frames = 1;
      b.fireTimer = Math.max(8, Math.floor(Number(sb.fireStartDelayFrames) || 48));
      b.divePhase = 'idle';
      b.bossBaseY = b.y;
      b.bossDiveTimer = Math.max(30, Math.floor(Number(sb.diveIntervalFrames) || 220));
      b.bossDiveFromX = b.x;
      b.bossDiveToX = b.x;
      b.bossVolley = 0;
      b.wingA = null;
      b.wingB = null;
      b.followLeader = null;
      b.followSide = 0;
      b.splitter = false;
      b.splitGroup = -1;
      b.captive = false;
      b.capPhase = '';
      b.flutterPhase = U.rand(0, U.TAU);
      this.finalBoss = b;
      return b;
    }

    _fireFinalBossFan(e) {
      const sb = C.final.superBoss || {};
      const p = this.player;
      if (!p.alive || p.pulling) return;
      const extra = this.hardcore ? Math.max(0, Math.floor(Number(sb.hardcoreFanBonus) || 0)) : 0;
      const count = Math.max(3, Math.floor(Number(sb.fanCount) || 7) + extra);
      const half = Math.max(0.2, Number(sb.fanHalfAngle) || 1.02);
      const sx = e.x;
      const sy = e.y + Math.max(20, (e.def.hitbox.h || 30) * 0.45);
      const base = Math.atan2(p.y - sy, p.x - sx);
      const speed = Math.max(130, this.enemyBulletSpeed() * (Number(sb.bulletSpeedMul) || 0.86));
      for (let i = 0; i < count; i++) {
        const off = count > 1 ? (i - (count - 1) / 2) * (2 * half / (count - 1)) : 0;
        this._spawnEnemyBullet(sx, sy, base + off + U.rand(-0.03, 0.03), speed, {});
      }
      this.audio.play('enemyShoot');
      e.bossVolley++;
    }

    _updateFinalBoss(e) {
      const sb = C.final.superBoss || {};
      const baseX = Number(sb.x) || W / 2;
      const baseY = Number(sb.y) || 300;
      const diveY = Number(sb.diveY) || 474;
      e.prevX = e.x;
      e.prevY = e.y;

      if (e.divePhase === 'dive') {
        e.t += 1 / Math.max(1, e.frames);
        if (e.t >= 1) {
          e.x = e.bossDiveToX;
          e.y = diveY;
          e.divePhase = 'return';
          e.t = 0;
          e.frames = Math.max(18, Math.floor(Number(sb.returnFrames) || 38));
          e.angle = 0;
        } else {
          const u = Math.pow(U.clamp(e.t, 0, 1), 1.7);
          e.x = e.bossDiveFromX + (e.bossDiveToX - e.bossDiveFromX) * u;
          e.y = e.bossBaseY + (diveY - e.bossBaseY) * u;
          e.angle = Math.sin(e.t * Math.PI * 2) * 0.06;
          this._emitTrail(e);
        }
      } else if (e.divePhase === 'return') {
        e.t += 1 / Math.max(1, e.frames);
        if (e.t >= 1) {
          e.x = baseX;
          e.y = baseY;
          e.divePhase = 'idle';
          e.t = 0;
          e.angle = 0;
          e.bossDiveTimer = Math.max(30, Math.floor(Number(sb.diveIntervalFrames) || 220));
        } else {
          const u = U.easeOutCubic(U.clamp(e.t, 0, 1));
          e.x = e.bossDiveToX + (baseX - e.bossDiveToX) * u;
          e.y = diveY + (baseY - diveY) * u;
          this._emitTrail(e);
        }
      } else {
        e.x = baseX;
        e.y = baseY + Math.sin(this.uiTime * 1.8) * 2.5;
        e.bossDiveTimer--;
        if (e.bossDiveTimer <= 0) {
          e.bossDiveFromX = e.x;
          e.bossDiveToX = U.clamp(this.player.x, 70, W - 70);
          e.divePhase = 'dive';
          e.t = 0;
          e.frames = Math.max(14, Math.floor(Number(sb.diveFrames) || 24));
        }
      }

      if (e.fireTimer > 0) e.fireTimer--;
      if (e.fireTimer <= 0 && e.y > C.ui.hudHeight + 10) {
        this._fireFinalBossFan(e);
        const mul = this.hardcore ? (Number(sb.hardcoreFireMul) || 0.78) : 1;
        const baseInterval = (Number(sb.fireIntervalFrames) || 44) +
          U.randInt(0, Math.max(0, Math.floor(Number(sb.fireIntervalJitterFrames) || 12)));
        e.fireTimer = Math.max(10, Math.round(baseInterval * mul));
      }
    }

    _updateEnemies() {
      const items = this.enemies.items;
      for (let i = 0; i < this.enemies.size; i++) {
        const e = items[i];
        if (!e.active) continue;
        if (e.hitFlash > 0) e.hitFlash--;
        if (e.noDiveFrames > 0) e.noDiveFrames--;

        if (e.state === 'enter') {
          e.prevX = e.x;
          e.prevY = e.y;
          e.t += 1 / e.frames;
          if (e.t >= 1) {
            e.state = 'formation';
            e.t = 0;
            e.x = this.slotX(e);
            e.y = this.slotY(e);
            e.angle = 0;
            if (this.enteringCount > 0) this.enteringCount--;
          } else {
            U.bezier(
              e.entP0x, e.entP0y, e.entC1x, e.entC1y, e.entC2x, e.entC2y,
              this.slotX(e), this.slotY(e), e.t, this.tmp
            );
            e.x = this.tmp.x;
            e.y = this.tmp.y;
            this._bankEnemy(e);
            this._emitTrail(e);
          }
        } else if (e.state === 'formation') {
          e.x = this.slotX(e);
          e.y = this.slotY(e);
          e.angle += (0 - e.angle) * 0.35;
        } else if (e.state === 'dive') {
          if (e.divePhase === 'flip') this._updateBossFlip(e);
          else if (e.divePhase === 'attack') this._updateAttack(e);
          else if (e.divePhase === 'peel') this._updateZakoPeel(e);
          else if (e.divePhase === 'orbit') this._updateZakoOrbit(e);
          else if (e.divePhase === 'final') this._updateZakoFinal(e);
          else if (e.divePhase === 'escort') this._updateEscort(e);
          else if (e.divePhase === 'return') this._updateDiveReturn(e);
          else this._beginDiveReturn(e);
        } else if (e.state === 'capture') {
          this._updateBossCapture(e);
        } else if (e.state === 'bonus') {
          this._updateBonusEnemy(e);
        } else if (e.state === 'finalBoss') {
          this._updateFinalBoss(e);
        }
      }
    }

    _bankEnemy(e) {
      const dx = e.x - e.prevX;
      const target = U.clamp(dx * 0.12, -0.5, 0.5);
      e.angle += (target - e.angle) * 0.3;
    }

    _emitTrail(e) {
      if (e.trailTimer > 0) {
        e.trailTimer--;
        return;
      }
      e.trailTimer = U.randInt(3, 5);
      const p = this.particles.obtain();
      if (!p) return;
      const pal = e.def.palette;
      p.type = 0;
      p.x = e.x + U.rand(-5, 5);
      p.y = e.y + U.rand(0, 8);
      p.vx = U.rand(-8, 8);
      p.vy = U.rand(12, 30);
      p.gravity = 0;
      p.drag = 0.92;
      p.life = p.maxLife = U.randInt(10, 18);
      p.size = U.rand(1, 2.4);
      p.color = pal[U.randInt(0, 2)];
      p.lineWidth = 1;
      p.r0 = 0;
      p.r1 = 0;
      p.rot = 0;
      p.vr = 0;
    }

    _setAttackPath(e, sx, sy, side, baseFrames, outBend, inBend, targetX, speedMul) {
      e.t = 0;
      e.frames = Math.max(22, baseFrames / speedMul);
      e.d0x = sx;
      e.d0y = sy;
      e.d1x = sx + side * outBend;
      e.d1y = sy + 100;
      e.d2x = targetX + side * inBend;
      e.d2y = H - 168;
      e.d3x = U.clamp(targetX + U.rand(-14, 14), 18, W - 18);
      e.d3y = H + 66;
      e.goeiTargetX = targetX;
    }

    _zakoLoopCount() {
      const d = C.dive;
      if (this.wave < d.zakoLoopStartWave) return 0;
      const extra = Math.floor(
        (this.wave - d.zakoLoopStartWave) / Math.max(1, d.zakoLoopEveryWaves)
      );
      return Math.max(1, Math.min(d.zakoMaxLoops, 1 + extra));
    }

    _startZakoLoopDive(e, side, loops, speedMul, sx, sy) {
      const p = this.player;
      const d = C.dive;
      const targetX = U.clamp(p.x, C.player.marginX + 6, W - C.player.marginX - 6);
      const rx = d.zakoLoopRadiusX;
      const ry = d.zakoLoopRadiusY;
      const cx = U.clamp(targetX, rx + 14, W - rx - 14);
      const cy = d.zakoOrbitCenterY;
      const ang = d.zakoOrbitEntryAngle;
      const a0 = -Math.PI / 2 + side * ang;
      const ex = cx + Math.cos(a0) * rx;
      const ey = cy + Math.sin(a0) * ry;

      e.loopCount = loops;
      e.orbitCx = cx;
      e.orbitCy = cy;
      e.orbitRx = rx;
      e.orbitRy = ry;
      e.orbitA0 = a0;
      e.orbitDir = side;
      e.orbitTotal = loops * U.TAU + (Math.PI - ang);
      e.divePhase = 'peel';
      e.t = 0;
      e.frames = Math.max(18, d.zakoPeelFrames / speedMul);
      e.d0x = sx;
      e.d0y = sy;
      e.d1x = sx + side * d.zakoOutBend;
      e.d1y = sy + 78;
      e.d2x = ex + side * d.zakoInBend * 0.55;
      e.d2y = ey - 90;
      e.d3x = ex;
      e.d3y = ey;
      e.x = sx;
      e.y = sy;
      e.prevX = sx;
      e.prevY = sy;
    }

    _attachFollower(f, leader, side, gapX, gapY) {
      if (!f || !f.active || !leader || !leader.active) return false;
      f.state = 'dive';
      f.divePhase = 'escort';
      f.followLeader = leader;
      f.followSide = side;
      f.followGapX = gapX;
      f.followGapY = gapY;
      f.t = 0;
      f.frames = 1;
      f.fireTimer = C.enemyFire.firstDelayFrames + U.randInt(0, 20);
      f.trailTimer = 0;
      f.flutterPhase = U.rand(0, U.TAU);
      f.angle = 0;
      f.wingA = null;
      f.wingB = null;
      f.splitter = false;
      f.noDiveFrames = 0;
      f.captive = false;
      f.capPhase = '';
      if (!leader.wingA) leader.wingA = f;
      else leader.wingB = f;
      this.activeDivers++;
      return true;
    }

    _assignBossEscorts(boss) {
      const d = C.dive;
      const chance = Math.min(
        d.bossEscortChanceMax,
        d.bossEscortChanceBase + (this.wave - 1) * d.bossEscortChancePerWave
      );
      if (!U.chance(chance)) return;
      const cands = this.candBuf;
      cands.length = 0;
      const items = this.enemies.items;
      for (let i = 0; i < this.enemies.size; i++) {
        const e = items[i];
        if (!e.active || e.role !== 'goei' || e.state !== 'formation') continue;
        if (e.splitter || e.noDiveFrames > 0) continue;
        cands.push(e);
      }
      if (cands.length === 0) return;
      let count = 1;
      if (cands.length >= 2 && U.chance(d.bossEscortTwoChance)) count = 2;
      const i1 = U.randInt(0, cands.length - 1);
      const first = cands[i1];
      let second = null;
      if (count === 2) {
        const rest = [];
        for (let i = 0; i < cands.length; i++) if (i !== i1) rest.push(cands[i]);
        second = rest[U.randInt(0, rest.length - 1)];
      }
      cands.length = 0;
      const side1 = U.chance(0.5) ? 1 : -1;
      this._attachFollower(first, boss, side1, d.bossEscortGapX, d.bossEscortGapY);
      if (second) this._attachFollower(second, boss, -side1, d.bossEscortGapX, d.bossEscortGapY);
    }

    startDive(e) {
      if (!e.active || e.state !== 'formation') return false;
      const p = this.player;
      const speedMul = this.enemySpeedMul();
      const sx = this.slotX(e);
      const sy = this.slotY(e);
      let side = sx >= p.x ? 1 : -1;
      if (Math.abs(sx - p.x) < 6) side = U.chance(0.5) ? 1 : -1;
      e.diveSide = side;
      e.flutterPhase = U.rand(0, U.TAU);
      e.fireTimer = C.enemyFire.firstDelayFrames + U.randInt(0, 12);
      e.trailTimer = 0;
      e.wingA = null;
      e.wingB = null;
      e.followLeader = null;
      e.x = sx;
      e.y = sy;
      e.prevX = sx;
      e.prevY = sy;
      e.angle = 0;
      e.state = 'dive';
      this.activeDivers++;

      if (e.role === 'boss') {
        /* 从顶排后空翻脱离：先翻一圈、向侧下方翻出，再接俯冲 */
        this._assignBossEscorts(e);
        e.divePhase = 'flip';
        e.t = 0;
        e.frames = Math.max(12, C.dive.bossFlipFrames / speedMul);
        e.d0x = sx;
        e.d0y = sy;
        e.d1x = sx + side * C.dive.bossFlipOut;
        e.d1y = sy - C.dive.bossFlipUp;
        e.d2x = sx + side * C.dive.bossFlipOut * 2.7;
        e.d2y = sy - C.dive.bossFlipUp * 0.15;
        e.d3x = sx + side * C.dive.bossFlipOut * 2.8;
        e.d3y = sy + C.dive.bossFlipDrop;
        return true;
      }

      if (e.role === 'zako') {
        const loops = this._zakoLoopCount();
        if (loops > 0) {
          this._startZakoLoopDive(e, side, loops, speedMul, sx, sy);
          return true;
        }
      }

      let baseFrames = C.dive.zakoAttackFrames;
      let outBend = C.dive.zakoOutBend;
      let inBend = C.dive.zakoInBend;
      if (e.role === 'goei') {
        baseFrames = C.dive.goeiAttackFrames;
        outBend = C.dive.goeiOutBend;
        inBend = C.dive.goeiInBend;
      } else if (e.role === 'glm') {
        baseFrames = C.dive.glmAttackFrames;
        outBend = C.dive.glmOutBend;
        inBend = C.dive.glmInBend;
      }
      const targetX = U.clamp(p.x, C.player.marginX + 6, W - C.player.marginX - 6);
      e.divePhase = 'attack';
      this._setAttackPath(e, sx, sy, side, baseFrames, outBend, inBend, targetX, speedMul);
      return true;
    }

    _beginDiveReturn(e) {
      const speedMul = this.enemySpeedMul();
      e.followLeader = null;
      e.followSide = 0;
      e.capPhase = '';
      e.t = 0;
      e.divePhase = 'return';
      e.frames = Math.max(18, C.dive.returnFrames / speedMul);
      const slotBase = this.slotBaseX(e.col);
      const slotY = this.slotBaseY(e.row);
      e.retSide = e.diveSide > 0 ? -1 : 1;
      e.retStartX = U.clamp(slotBase + e.retSide * 46 + U.rand(-12, 12), 28, W - 28);
      e.retC1x = U.clamp(e.retStartX + e.retSide * 62, -20, W + 20);
      e.retC1y = 90;
      e.retC2x = slotBase - e.retSide * 62;
      e.retC2y = slotY - 28;
      e.x = e.retStartX;
      e.y = -38;
      e.prevX = e.x;
      e.prevY = e.y;
      e.angle = 0;
      e.fireTimer = 0;
      e.trailTimer = 0;
    }

    _updateAttackFire(e) {
      if (e.fireTimer > 0) e.fireTimer--;
      if (
        e.fireTimer <= 0 && this.player.alive && !this.player.pulling &&
        e.y > C.ui.hudHeight + 16 && e.y < H - 24 &&
        e.x > 10 && e.x < W - 10
      ) {
        this.enemyFire(e);
        e.fireTimer = this._enemyFireIntervalFrames();
      }
    }

    _releaseFollowerToReturn(w, leader) {
      if (!w || !w.active) return;
      if (w.followLeader === leader) w.followLeader = null;
      if (w.state === 'dive' && w.divePhase === 'escort') {
        this._beginDiveReturn(w);
      }
    }

    /* 2.0 修复：分裂长机在第一次俯冲中被击落时，两架僚机不立刻返航，
       而是各自继续完成本次俯冲，玩家仍有机会把同组三架全部击落。 */
    _continueSplitWingDive(w, leader) {
      if (!w || !w.active) return;
      const group = leader && leader.splitGroup >= 0
        ? this.splitGroups.get(leader.splitGroup)
        : null;
      if (
        !group || !group.active ||
        w.state !== 'dive' || w.divePhase !== 'escort'
      ) {
        this._releaseFollowerToReturn(w, leader);
        return;
      }
      const sp = C.splitter;
      const p = this.player;
      const targetX = U.clamp(p.x, C.player.marginX + 6, W - C.player.marginX - 6);
      const speedMul = this.enemySpeedMul();
      w.followLeader = null;
      w.followSide = 0;
      w.followGapX = 0;
      w.followGapY = 0;
      w.wingA = null;
      w.wingB = null;
      w.angle = 0;
      w.diveSide = w.diveSide || (leader && leader.diveSide) || 1;
      this._setAttackPath(
        w, w.x, w.y, w.diveSide,
        C.dive.glmAttackFrames / Math.max(0.2, sp.speedMul),
        C.dive.glmOutBend, C.dive.glmInBend, targetX, speedMul
      );
      w.divePhase = 'attack';
      w.fireTimer = C.enemyFire.firstDelayFrames + U.randInt(0, 10);
      w.trailTimer = 0;
    }

    _finishLeaderAttack(e) {
      const a = e.wingA;
      const b = e.wingB;
      e.wingA = null;
      e.wingB = null;
      this._releaseFollowerToReturn(a, e);
      this._releaseFollowerToReturn(b, e);
      this._beginDiveReturn(e);
    }

    _updateBossFlip(e) {
      e.t += 1 / e.frames;
      if (e.t >= 1) {
        const p = this.player;
        const speedMul = this.enemySpeedMul();
        const targetX = U.clamp(p.x, C.player.marginX + 6, W - C.player.marginX - 6);
        e.angle = 0;
        e.divePhase = 'attack';
        this._setAttackPath(
          e, e.x, e.y, e.diveSide, C.dive.bossAttackFrames,
          C.dive.bossOutBend, C.dive.bossInBend, targetX, speedMul
        );
        e.fireTimer = C.enemyFire.firstDelayFrames + U.randInt(0, 12);
        return;
      }
      const u = e.t;
      e.prevX = e.x;
      e.prevY = e.y;
      U.bezier(e.d0x, e.d0y, e.d1x, e.d1y, e.d2x, e.d2y, e.d3x, e.d3y, u, this.tmp);
      e.x = this.tmp.x;
      e.y = this.tmp.y;
      /* 后空翻一周 */
      e.angle = e.diveSide * U.TAU * U.smoothstep(u);
      this._emitTrail(e);
    }

    _updateAttack(e) {
      e.t += 1 / e.frames;
      if (e.t >= 1) {
        this._finishLeaderAttack(e);
        return;
      }
      const u = e.t;
      if (e.role === 'goei') {
        /* 持续朝玩家当前 X 修正（有最大转向速度），再叠加左右/上下扑腾 */
        const p = this.player;
        const step = C.dive.goeiTrackSpeed * this.enemySpeedMul();
        e.goeiTargetX = U.clamp(
          e.goeiTargetX + U.clamp(p.x - e.goeiTargetX, -step, step),
          18, W - 18
        );
        e.d2x = e.goeiTargetX + e.diveSide * C.dive.goeiInBend;
        e.d3x = e.goeiTargetX;
      }
      U.bezier(e.d0x, e.d0y, e.d1x, e.d1y, e.d2x, e.d2y, e.d3x, e.d3y, u, this.tmp);
      let x = this.tmp.x;
      let y = this.tmp.y;
      if (e.role === 'goei') {
        const env = Math.sin(Math.PI * u);
        const cycles = C.dive.goeiFlutterCycles;
        x += (
          Math.sin(u * U.TAU * cycles + e.flutterPhase) * C.dive.goeiFlutterAmpX +
          Math.sin(u * U.TAU * cycles * 2.3 + e.flutterPhase * 1.7) * C.dive.goeiFlutterAmpX * 0.28
        ) * env;
        y += Math.sin(u * U.TAU * cycles * 1.7 + e.flutterPhase * 1.3) * C.dive.goeiFlutterAmpY * env;
      }
      e.prevX = e.x;
      e.prevY = e.y;
      e.x = x;
      e.y = y;
      this._bankEnemy(e);
      this._updateAttackFire(e);
      this._emitTrail(e);
    }

    _updateEscort(e) {
      const leader = e.followLeader;
      if (!leader || !leader.active || (leader.wingA !== e && leader.wingB !== e)) {
        e.followLeader = null;
        if (e.state === 'dive' && e.divePhase === 'escort') this._beginDiveReturn(e);
        return;
      }
      e.prevX = e.x;
      e.prevY = e.y;
      let tx = leader.x + e.followSide * e.followGapX;
      let ty = leader.y + e.followGapY;
      if (e.role === 'goei') {
        const ph = this.waveClock * 0.2 + e.flutterPhase;
        tx += Math.sin(ph) * 5.5;
        ty += Math.sin(ph * 1.6 + 0.8) * 3.5;
      }
      e.x += (tx - e.x) * 0.36;
      e.y += (ty - e.y) * 0.36;
      this._bankEnemy(e);
      this._updateAttackFire(e);
      this._emitTrail(e);
    }

    _updateZakoPeel(e) {
      e.t += 1 / e.frames;
      this._updateAttackFire(e);
      if (e.t >= 1) {
        this._beginZakoOrbit(e);
        return;
      }
      e.prevX = e.x;
      e.prevY = e.y;
      U.bezier(e.d0x, e.d0y, e.d1x, e.d1y, e.d2x, e.d2y, e.d3x, e.d3y, e.t, this.tmp);
      e.x = this.tmp.x;
      e.y = this.tmp.y;
      this._bankEnemy(e);
      this._emitTrail(e);
    }

    _beginZakoOrbit(e) {
      e.divePhase = 'orbit';
      e.t = 0;
      const speedMul = this.enemySpeedMul();
      e.frames = Math.max(20, (e.orbitTotal / U.TAU) * C.dive.zakoLoopFrames / speedMul);
      e.x = e.d3x;
      e.y = e.d3y;
      e.prevX = e.x;
      e.prevY = e.y;
    }

    _updateZakoOrbit(e) {
      e.t += 1 / e.frames;
      this._updateAttackFire(e);
      if (e.t >= 1) {
        this._beginZakoFinal(e);
        return;
      }
      const angle = e.orbitA0 + e.orbitDir * e.orbitTotal * e.t;
      e.prevX = e.x;
      e.prevY = e.y;
      e.x = e.orbitCx + Math.cos(angle) * e.orbitRx;
      e.y = e.orbitCy + Math.sin(angle) * e.orbitRy;
      this._bankEnemy(e);
      this._emitTrail(e);
    }

    _beginZakoFinal(e) {
      e.divePhase = 'final';
      e.t = 0;
      const speedMul = this.enemySpeedMul();
      const p = this.player;
      const targetX = U.clamp(p.x, C.player.marginX + 6, W - C.player.marginX - 6);
      const exitX = e.orbitCx;
      const exitY = e.orbitCy + e.orbitRy;
      e.x = exitX;
      e.y = exitY;
      e.prevX = exitX;
      e.prevY = exitY;
      e.d0x = exitX;
      e.d0y = exitY;
      e.d1x = exitX + e.diveSide * 24;
      e.d1y = exitY + 22;
      e.d2x = targetX + e.diveSide * 22;
      e.d2y = H - 90;
      e.d3x = targetX;
      e.d3y = H + 66;
      e.frames = Math.max(16, C.dive.zakoFinalFrames / speedMul);
      e.trailTimer = 0;
    }

    _updateZakoFinal(e) {
      e.t += 1 / e.frames;
      this._updateAttackFire(e);
      if (e.t >= 1) {
        this._beginDiveReturn(e);
        return;
      }
      const u = e.t;
      e.prevX = e.x;
      e.prevY = e.y;
      U.bezier(e.d0x, e.d0y, e.d1x, e.d1y, e.d2x, e.d2y, e.d3x, e.d3y, u, this.tmp);
      e.x = this.tmp.x;
      e.y = this.tmp.y;
      this._bankEnemy(e);
      this._emitTrail(e);
    }

    _updateDiveReturn(e) {
      e.t += 1 / e.frames;
      if (e.t >= 1) {
        this._onSplitMemberDiveEnd(e);
        e.state = 'formation';
        e.divePhase = 'attack';
        e.capPhase = '';
        e.followLeader = null;
        e.followSide = 0;
        e.wingA = null;
        e.wingB = null;
        e.splitter = false;
        e.t = 0;
        e.x = this.slotX(e);
        e.y = this.slotY(e);
        e.angle = 0;
        e.noDiveFrames = this._hardcoreNoDiveFrames();
        if (this.activeDivers > 0) this.activeDivers--;
        return;
      }
      const u = e.t;
      const tx = this.slotX(e);
      const ty = this.slotY(e);
      U.bezier(e.retStartX, -38, e.retC1x, e.retC1y, e.retC2x, e.retC2y, tx, ty, u, this.tmp);
      let x = this.tmp.x;
      let y = this.tmp.y;
      if (e.role === 'goei') {
        const env = Math.sin(Math.PI * u);
        x += Math.sin(u * U.TAU * 1.5 + e.flutterPhase) * C.dive.goeiFlutterAmpX * 0.32 * env;
        y += Math.sin(u * U.TAU * 2.1 + e.flutterPhase) * C.dive.goeiFlutterAmpY * 0.4 * env;
      }
      e.prevX = e.x;
      e.prevY = e.y;
      e.x = x;
      e.y = y;
      this._bankEnemy(e);
      this._emitTrail(e);
    }

    _updateDiveScheduler() {
      if (this.wavePhase !== 'active') return;
      if (!this.combatUnlocked) {
        if (
          this.entryCursor >= this.entries.length &&
          this.enteringCount === 0 &&
          this.enemies.activeCount > 0
        ) {
          this.combatUnlocked = true;
          this.diveTimer = C.dive.graceFrames;
          this.captureTimer = Math.max(1, C.capture.firstDelayFrames);
        }
        return;
      }
      if (this.diveTimer > 0) this.diveTimer--;
      if (this.diveTimer > 0) return;

      if (this.activeDivers < this.maxConcurrentDivers()) {
        const e = this._pickDiver();
        if (e) {
          if (e.splitter) this._startSplit(e);
          else this.startDive(e);
          this.diveTimer = this.diveIntervalFrames();
        } else {
          this.diveTimer = 18;
        }
      } else {
        this.diveTimer = 10;
      }
    }

    _updateCaptureScheduler() {
      if (this.wavePhase !== 'active' || !this.combatUnlocked) return;
      if (this.captureTimer > 0) this.captureTimer--;
      if (this.captureTimer > 0) return;
      const items = this.enemies.items;
      let captureActive = false;
      let boss = null;
      for (let i = 0; i < this.enemies.size; i++) {
        const e = items[i];
        if (!e.active) continue;
        if (e.state === 'capture') {
          captureActive = true;
          break;
        }
        if (!boss && e.role === 'boss' && e.state === 'formation' && !e.captive) boss = e;
      }
      if (captureActive) {
        this.captureTimer = 20;
        return;
      }
      if (!boss) {
        this.captureTimer = 30;
        return;
      }
      this.startBossCapture(boss);
      this.captureTimer = Math.max(30, C.capture.cooldownFrames);
    }

    _pickDiver() {
      const items = this.enemies.items;
      let total = 0;
      for (let i = 0; i < this.enemies.size; i++) {
        const e = items[i];
        if (!e.active || e.state !== 'formation' || e.noDiveFrames > 0 || e.splitter) continue;
        let w = 1 + e.row * 0.35;
        if (e.role === 'boss') w *= 0.75;
        if (e.role === 'traitor') w *= 1.2;
        total += w;
      }
      if (total <= 0) return null;
      let r = Math.random() * total;
      for (let i = 0; i < this.enemies.size; i++) {
        const e = items[i];
        if (!e.active || e.state !== 'formation' || e.noDiveFrames > 0 || e.splitter) continue;
        let w = 1 + e.row * 0.35;
        if (e.role === 'boss') w *= 0.75;
        if (e.role === 'traitor') w *= 1.2;
        r -= w;
        if (r <= 0) return e;
      }
      return null;
    }

    _updateSplitterPrep() {
      if (this.wavePhase !== 'active' || !this.combatUnlocked) return;
      const sp = C.splitter;
      const prep = Math.max(1, Math.floor(sp.prepFrames));
      const jitter = Math.max(0, Math.floor(sp.prepJitterFrames));
      const items = this.enemies.items;
      const due = [];
      for (let i = 0; i < this.enemies.size; i++) {
        const e = items[i];
        if (!e.active || !e.splitter || e.state !== 'formation') continue;
        if (e.splitterTimer < 0) {
          e.splitterPrepTotal = prep + U.randInt(0, jitter);
          e.splitterTimer = e.splitterPrepTotal;
        } else {
          e.splitterTimer--;
        }
        if (e.splitterTimer <= 0) due.push(e);
      }
      for (let i = 0; i < due.length; i++) {
        const e = due[i];
        if (e.active && e.splitter && e.state === 'formation') this._startSplit(e);
      }
    }

    /* ================================================================ */
    /* 嘎啦嘛闪动分裂三机                                                  */
    /* ================================================================ */

    _initSplitGlm(e, slot, x, y) {
      const F = C.formation;
      const def = M.enemyTypes.glm;
      const stats = C.enemies.stats.glm;
      e.type = 'glm';
      e.def = def;
      e.role = 'glm';
      e.state = 'dive';
      e.slot = slot;
      e.col = slot % F.cols;
      e.row = Math.floor(slot / F.cols);
      e.hp = stats.hp;
      e.maxHp = stats.hp;
      e.hitFlash = 0;
      e.skillMark = -1;
      e.noDiveFrames = 0;
      e.trailTimer = 0;
      e.flutterPhase = U.rand(0, U.TAU);
      e.splitter = false;
      e.splitGroup = -1;
      e.splitterTimer = -1;
      e.splitterPrepTotal = 0;
      e.captive = false;
      e.capPhase = '';
      e.wingA = null;
      e.wingB = null;
      e.followLeader = null;
      e.followSide = 0;
      e.followGapX = 0;
      e.followGapY = 0;
      e.loopCount = 0;
      e.t = 0;
      e.frames = 1;
      e.fireTimer = 0;
      e.x = x;
      e.y = y;
      e.prevX = x;
      e.prevY = y;
      e.angle = 0;
      e.goeiTargetX = x;
      e.bT = 0;
    }

    _startSplit(host) {
      if (!host.active || host.state !== 'formation') return false;
      /* 先确认有足够槽位/对象池（分裂净增 2 架），避免失败时白白丢掉长机 */
      if (this.enemies.activeCount + 2 > C.formation.cols * C.formation.rows) return false;
      const sp = C.splitter;
      const F = C.formation;
      const px = host.x;
      const py = host.y;
      const hostRow = host.row;
      const hostCol = host.col;
      const totalSlots = F.cols * F.rows;
      const pal = M.enemyTypes.glm.palette;

      this.audio.play('split');
      this.addRing(px, py, 20, 6, 64, '#ffffff', 3);
      this.addRing(px, py, 24, 4, 42, '#5ff0cf', 2);
      for (let i = 0; i < 16; i++) {
        const a = U.rand(0, U.TAU);
        const s = U.rand(50, 170);
        this.addSpark(px, py, Math.cos(a) * s, Math.sin(a) * s, U.randInt(14, 26), U.rand(1.4, 2.8), i % 3 === 0 ? '#ffffff' : pal[U.randInt(0, 2)], 30, 0.96);
      }
      this.spawnFloat('分裂！', U.clamp(px, 24, W - 24), py - 22, '#b8fff0', 10);
      this.enemies.release(host);

      /* 为三机小编队保留 3 个空闲编队槽位（优先靠近原槽位） */
      const used = this._slotUsed;
      used.fill(false);
      const items = this.enemies.items;
      for (let i = 0; i < this.enemies.size; i++) {
        const e = items[i];
        if (!e.active || e.state === 'bonus') continue;
        if (e.slot >= 0 && e.slot < totalSlots) used[e.slot] = true;
      }
      const free = [];
      for (let s = 0; s < totalSlots; s++) if (!used[s]) free.push(s);
      free.sort(function (a, b) {
        const ar = Math.floor(a / F.cols), ac = a % F.cols;
        const br = Math.floor(b / F.cols), bc = b % F.cols;
        return (Math.abs(ar - hostRow) * 3 + Math.abs(ac - hostCol)) -
          (Math.abs(br - hostRow) * 3 + Math.abs(bc - hostCol));
      });
      if (free.length < 3) return false;
      const leader = this.enemies.obtain();
      const w1 = this.enemies.obtain();
      const w2 = this.enemies.obtain();
      if (!leader || !w1 || !w2) {
        if (leader) this.enemies.release(leader);
        if (w1) this.enemies.release(w1);
        if (w2) this.enemies.release(w2);
        return false;
      }
      this._initSplitGlm(leader, free[0], px, py);
      this._initSplitGlm(w1, free[1], px - 9, py + 5);
      this._initSplitGlm(w2, free[2], px + 9, py + 5);
      /* 2.0：追踪这一组三机；只有第一次俯冲中三架全部被击破才奖励。 */
      const groupId = this.nextSplitGroupId++;
      leader.splitGroup = groupId;
      w1.splitGroup = groupId;
      w2.splitGroup = groupId;
      this.splitGroups.set(groupId, { remaining: 3, active: true });

      const p = this.player;
      let side = px >= p.x ? 1 : -1;
      if (Math.abs(px - p.x) < 6) side = U.chance(0.5) ? 1 : -1;
      const speedMul = this.enemySpeedMul();
      const targetX = U.clamp(p.x, C.player.marginX + 6, W - C.player.marginX - 6);
      leader.diveSide = side;
      leader.angle = 0;
      this._setAttackPath(
        leader, px, py, side,
        C.dive.glmAttackFrames / Math.max(0.2, sp.speedMul),
        C.dive.glmOutBend, C.dive.glmInBend, targetX, speedMul
      );
      leader.divePhase = 'attack';
      leader.fireTimer = C.enemyFire.firstDelayFrames + U.randInt(0, 10);
      w1.diveSide = side;
      w2.diveSide = side;
      this._attachFollower(w1, leader, -1, sp.wingGapX, sp.wingGapY);
      this._attachFollower(w2, leader, 1, sp.wingGapX, sp.wingGapY);
      this.activeDivers += 1; // 长机
      return true;
    }

    _onSplitMemberLost(e, stateAtDeath) {
      if (!e || e.splitGroup === undefined || e.splitGroup < 0) return;
      if (stateAtDeath !== 'dive') return;
      const g = this.splitGroups.get(e.splitGroup);
      if (!g || !g.active) return;
      g.remaining = Math.max(0, g.remaining - 1);
      if (g.remaining > 0) return;
      g.active = false;
      this.splitGroups.delete(e.splitGroup);
      const cfg = C.splitter || {};
      const bonus = Math.max(0, Math.floor(Number(cfg.firstDiveBonus) || 500));
      if (bonus <= 0) return;
      this.addScore(bonus);
      this.audio.play('splitPerfect');
      /* 2.0：只在击落位置弹出一个比普通击落分飘字稍大、颜色不同的 +500，不再从下方飞入。 */
      this.spawnFloat(
        '+' + bonus,
        U.clamp(e.x, 30, W - 30),
        U.clamp(e.y, C.ui.hudHeight + 14, H - 16) - 16,
        cfg.bonusFloatColor || '#ff5fd2',
        Math.max(10, Math.floor(Number(cfg.bonusFloatSize) || 12))
      );
    }

    _onSplitMemberDiveEnd(e) {
      if (!e || e.splitGroup === undefined || e.splitGroup < 0) return;
      const g = this.splitGroups.get(e.splitGroup);
      if (g) {
        g.active = false;
        this.splitGroups.delete(e.splitGroup);
      }
    }

    /* ================================================================ */
    /* Boss 捕捉光束 / 被俘 / 叛变                                       */
    /* ================================================================ */

    startBossCapture(boss) {
      if (!boss || !boss.active || boss.role !== 'boss' || boss.state !== 'formation' || boss.captive) {
        return false;
      }
      const cap = C.capture;
      const p = this.player;
      const side = p.x <= W / 2 ? -1 : 1;
      const sx = this.slotX(boss);
      const sy = this.slotY(boss);
      boss.state = 'capture';
      boss.capPhase = 'dash';
      boss.tripleMsgShown = false;
      boss.capSide = side;
      boss.diveSide = side;
      boss.capSx = sx;
      boss.capSy = sy;
      boss.capDashX = side < 0 ? cap.dashEdgeX : W - cap.dashEdgeX;
      boss.capDashY = cap.dashEdgeY;
      boss.capHoverX = side < 0 ? cap.sideInsetX : W - cap.sideInsetX;
      boss.capHoverY = cap.hoverY;
      boss.capC1x = boss.capDashX + side * cap.loopOut;
      boss.capC1y = boss.capDashY + cap.loopDown;
      boss.capC2x = boss.capHoverX + side * cap.loopIn;
      boss.capC2y = boss.capHoverY - cap.loopBack;
      boss.capDropX = boss.capHoverX;
      boss.capDropY = H + 70;
      boss.x = sx;
      boss.y = sy;
      boss.prevX = sx;
      boss.prevY = sy;
      boss.t = 0;
      boss.frames = Math.max(10, cap.dashFrames);
      boss.angle = 0;
      boss.fireTimer = 0;
      boss.trailTimer = 0;
      boss.flutterPhase = U.rand(0, U.TAU);
      boss.wingA = null;
      boss.wingB = null;
      this.activeDivers++;
      return true;
    }

    _updateBossCapture(e) {
      const cap = C.capture;
      if (e.dualPull) {
        /* 双机被俘一台：Boss 在悬停点停留 pullFrames 帧，光束保持，被带走的自机旋转上升；
           结束后才进入载俘下坠。剩下那台自机不受影响（p.pulling=false）。 */
        const d = e.dualPull;
        d.t++;
        e.x = e.capHoverX;
        e.y = e.capHoverY;
        e.prevX = e.x;
        e.prevY = e.y;
        e.angle += (0 - e.angle) * 0.3;
        e.capPhase = 'pulling';
        e.t = 0;
        if (d.t >= d.frames) {
          e.dualPull = null;
          this._attachBossCaptive(e);
        }
        return;
      }
      if (e.capPhase === 'dash') {
        e.t += 1 / e.frames;
        if (e.t >= 1) {
          e.x = e.capDashX;
          e.y = e.capDashY;
          e.prevX = e.x;
          e.prevY = e.y;
          e.capPhase = 'loop';
          e.t = 0;
          e.frames = Math.max(16, cap.loopFrames);
          return;
        }
        const k = U.easeOutCubic(e.t);
        e.prevX = e.x;
        e.prevY = e.y;
        e.x = e.capSx + (e.capDashX - e.capSx) * k;
        e.y = e.capSy + (e.capDashY - e.capSy) * k;
        this._bankEnemy(e);
        this._emitTrail(e);
        return;
      }
      if (e.capPhase === 'loop') {
        e.t += 1 / e.frames;
        if (e.t >= 1) {
          e.x = e.capHoverX;
          e.y = e.capHoverY;
          e.prevX = e.x;
          e.prevY = e.y;
          e.angle = 0;
          e.capPhase = 'beam';
          e.t = 0;
          e.frames = Math.max(30, cap.beamFrames);
          this.audio.play('beamOpen');
          this.spawnFloat('捕捉光束！快躲开！', W / 2, 404, '#ff8fa3', 11);
          this.addRing(e.x, e.y + 16, 18, 8, 70, '#7fe7ff', 2);
          return;
        }
        e.prevX = e.x;
        e.prevY = e.y;
        U.bezier(e.capDashX, e.capDashY, e.capC1x, e.capC1y, e.capC2x, e.capC2y, e.capHoverX, e.capHoverY, e.t, this.tmp);
        e.x = this.tmp.x;
        e.y = this.tmp.y;
        this._bankEnemy(e);
        this._emitTrail(e);
        return;
      }
      if (e.capPhase === 'beam') {
        e.t += 1;
        e.x = e.capHoverX;
        e.y = e.capHoverY;
        e.prevX = e.x;
        e.prevY = e.y;
        e.angle += (0 - e.angle) * 0.3;
        if (
          e.t >= cap.beamWarmupFrames &&
          this.player.alive && !this.player.pulling
        ) {
          const p = this.player;
          if (this._playerInBeam(e)) {
            if (p.triple) {
              if (!e.tripleMsgShown) {
                e.tripleMsgShown = true;
                this.spawnFloat('三鱼一体', U.clamp(p.x, 60, W - 60), p.y - 64, '#8ff3ff', 12);
                this.addRing(p.x, p.y, 20, 4, 46, '#8ff3ff', 2);
              }
            } else if (!this.captureProtected()) {
              if (p.dual) this._captureOneShipByBeam(e);
              else this._startPlayerCapture(e);
              return;
            }
          }
        }
        if (e.t >= e.frames) {
          e.capPhase = 'drop';
          e.t = 0;
          e.frames = Math.max(16, cap.dropFrames);
        }
        return;
      }
      if (e.capPhase === 'pulling') {
        e.x = e.capHoverX;
        e.y = e.capHoverY;
        e.prevX = e.x;
        e.prevY = e.y;
        e.angle += (0 - e.angle) * 0.3;
        return;
      }
      if (e.capPhase === 'drop') {
        e.t += 1 / e.frames;
        if (e.t >= 1) {
          /* 直接下坠穿出底部，再从顶部回到编队 */
          e.state = 'dive';
          e.diveSide = e.capSide;
          this._beginDiveReturn(e);
          return;
        }
        const u = e.t;
        e.prevX = e.x;
        e.prevY = e.y;
        e.x = e.capDropX;
        e.y = e.capHoverY + (e.capDropY - e.capHoverY) * (u * u);
        e.angle += (0 - e.angle) * 0.3;
        this._emitTrail(e);
      }
    }

    _playerInBeam(boss) {
      const xs = this._playerShipXs(this.player);
      for (let i = 0; i < xs.length; i++) {
        if (this._xInBeam(boss, xs[i])) return true;
      }
      return false;
    }

    _xInBeam(boss, x) {
      const cap = C.capture;
      const p = this.player;
      const ox = boss.capHoverX;
      const oy = boss.capHoverY + 19;
      const half = cap.beamTopHalf + Math.max(0, p.y - oy) * cap.beamSpread + C.player.hitW * 0.5;
      return p.y > oy && Math.abs(x - ox) <= half;
    }

    /* 双机被光束扫到：只带走其中一台；两架都在光束内时优先带走僚机。
     * 剩余的一台立刻继续可操控，残机数不变。 */
    _captureOneShipByBeam(boss) {
      const p = this.player;
      if (!p.alive || p.pulling || p.triple || !p.dual) return false;
      const gap = C.dual.gap;
      const wingX = p.x + p.wingSide * gap;
      const wingHit = this._xInBeam(boss, wingX);
      const mainHit = this._xInBeam(boss, p.x);
      if (!wingHit && !mainHit) return false;
      const lostX = wingHit ? wingX : p.x;
      const keepX = wingHit ? p.x : wingX;
      p.dual = false;
      p.triple = false;
      p.x = keepX;
      this._clampPlayerX(p);
      this.addRing(lostX, p.y, 18, 4, 36, '#ffb347', 2);
      for (let i = 0; i < 9; i++) {
        const a = U.rand(0, U.TAU);
        const s = U.rand(40, 130);
        this.addSpark(lostX, p.y, Math.cos(a) * s, Math.sin(a) * s, U.randInt(14, 24), U.rand(1.4, 2.6), i % 2 ? '#ffd166' : '#ff7b9c', 40, 0.95);
      }
      this.spawnFloat('一台自机被俘！', U.clamp(lostX, 70, W - 70), p.y - 56, '#ff8fa3', 11);
      /* 2.0：被带走的那台自机先用 46 帧旋转着被吸向 Boss，再让 Boss 进入载俘下坠；
         双机中剩下的那台仍然立刻恢复操作。 */
      boss.captive = true;
      boss.capPhase = 'pulling';
      boss.t = 0;
      boss.dualPull = {
        sx: lostX, sy: p.y,
        tx: boss.capHoverX, ty: boss.capHoverY - 22,
        side: p.wingSide || 1,
        t: 0,
        frames: Math.max(18, Math.floor(C.capture.pullFrames))
      };
      return true;
    }

    /* Boss 带着一台自机进入下坠/归队；由完整俘虏或双机少一架共用。 */
    _attachBossCaptive(boss) {
      boss.captive = true;
      boss.capPhase = 'drop';
      boss.t = 0;
      boss.frames = Math.max(16, C.capture.dropFrames);
      boss.x = boss.capHoverX;
      boss.y = boss.capHoverY;
      boss.prevX = boss.x;
      boss.prevY = boss.y;
      boss.angle = 0;
      boss.trailTimer = 0;
      this.audio.play('captured');
      this.shake = Math.max(this.shake, 8);
      this.screenFlash = Math.max(this.screenFlash, 0.32);
      this.addRing(boss.x, boss.y - 26, 24, 6, 70, '#ff8fa3', 3);
      for (let i = 0; i < 14; i++) {
        const a = U.rand(0, U.TAU);
        const s = U.rand(40, 150);
        this.addSpark(boss.x, boss.y - 26, Math.cos(a) * s, Math.sin(a) * s, U.randInt(16, 28), U.rand(1.4, 2.8), i % 2 ? '#ff8fa3' : '#7fe7ff', 20, 0.95);
      }
    }

    _startPlayerCapture(boss) {
      const p = this.player;
      if (!p.alive || p.pulling) return;
      p.pulling = true;
      p.pullT = 0;
      p.pullStartX = p.x;
      p.pullStartY = p.y;
      p.pullBoss = boss;
      p.pullSide = boss.capSide;
      p.cooldown = 0;
      p.shootFlash = 0;
      p.invincible = 0;
      p.eatTimer = 0;
      boss.capPhase = 'pulling';
      boss.t = 0;
      this.addRing(p.x, p.y, 18, 8, 60, '#ff8fa3', 2);
      this.spawnFloat('被光束吸住了！', U.clamp(p.x, 62, W - 62), p.y - 48, '#ff8fa3', 11);
    }

    _abortPlayerPull(shield) {
      const p = this.player;
      if (!p.pulling) return;
      p.pulling = false;
      p.pullT = 0;
      p.pullBoss = null;
      p.x = U.clamp(p.pullStartX, C.player.marginX, W - C.player.marginX);
      p.y = C.player.baseY;
      p.prevX = p.x;
      p.prevY = p.y;
      p.cooldown = 0;
      if (shield) p.invincible = Math.max(p.invincible, C.capture.freedInvincibleFrames);
    }

    _cancelPlayerPullByBoss(boss) {
      const p = this.player;
      if (!p.pulling || p.pullBoss !== boss) return;
      const px = p.pullStartX;
      this._abortPlayerPull(true);
      this.audio.play('respawn');
      this.spawnFloat('挣脱！', U.clamp(px, 40, W - 40), C.player.baseY - 46, '#9ff3ff', 12);
    }

    _updatePlayerPull(p) {
      const boss = p.pullBoss;
      if (!boss || !boss.active) {
        this._abortPlayerPull(true);
        return;
      }
      p.pullT++;
      const total = Math.max(1, C.capture.pullFrames);
      const u = Math.min(1, p.pullT / total);
      const k = U.smoothstep(u);
      const tx = boss.x;
      const ty = boss.y - 22;
      p.prevX = p.x;
      p.prevY = p.y;
      p.x = p.pullStartX + (tx - p.pullStartX) * k;
      p.y = p.pullStartY + (ty - p.pullStartY) * k;
      if (p.pullT % 3 === 0) {
        this.addSpark(p.x + U.rand(-8, 8), p.y + U.rand(-8, 8), U.rand(-24, 24), U.rand(-20, 20), 10, 2, '#ff8fa3', 0, 0.94);
      }
      if (u >= 1) this._finishPlayerCapture(boss);
    }

    _finishPlayerCapture(boss) {
      const p = this.player;
      if (!p.pulling || p.pullBoss !== boss) return;
      if (p.dual || p.triple) {
        const extras = this._playerShipXs(p).slice(1);
        p.dual = false;
        p.triple = false;
        for (let i = 0; i < extras.length; i++) {
          this.addRing(extras[i], p.y, 18, 4, 36, '#ffb347', 2);
          for (let k = 0; k < 6; k++) {
            const a = U.rand(0, U.TAU);
            const s = U.rand(40, 130);
            this.addSpark(extras[i], p.y, Math.cos(a) * s, Math.sin(a) * s, U.randInt(14, 24), U.rand(1.4, 2.6), k % 2 ? '#ffd166' : '#ff7b9c', 40, 0.95);
          }
        }
      }
      p.pulling = false;
      p.pullT = 0;
      p.pullBoss = null;
      p.alive = false;
      p.cooldown = 0;
      p.invincible = 0;
      p.shootFlash = 0;
      p.respawnTimer = 0;
      this.lives = Math.max(0, this.lives - 1);

      this._attachBossCaptive(boss);
      if (this.lives > 0) {
        p.respawnTimer = Math.max(1, C.player.respawnDelayFrames);
        this.spawnFloat('大肥鱼被俘！', U.clamp(boss.x, 64, W - 64), boss.y - 60, '#ff8fa3', 12);
      } else {
        this.gameOverTimer = Math.max(1, C.ui.gameOverDelayFrames);
        this.shake = Math.max(this.shake, 12);
        this.screenFlash = Math.max(this.screenFlash, 0.55);
        this.spawnFloat('最后一条命被俘！', U.clamp(boss.x, 78, W - 78), boss.y - 60, '#ff8fa3', 12);
      }
      p.x = C.player.startX;
      p.y = C.player.baseY;
      p.prevX = p.x;
      p.prevY = p.y;
      p.tilt = 0;
    }

    _explodeWingAt(x, y) {
      this.addRing(x, y, 20, 8, 44, '#ffd166', 2);
      this.addRing(x, y, 24, 4, 60, '#7fe7ff', 2);
      for (let i = 0; i < 16; i++) {
        const a = U.rand(0, U.TAU);
        const s = U.rand(50, 190);
        this.addSpark(x, y, Math.cos(a) * s, Math.sin(a) * s, U.randInt(18, 34), U.rand(1.4, 3), i % 3 === 0 ? '#ffffff' : (i % 2 ? '#ffd166' : '#7fe7ff'), 60, 0.965);
      }
      for (let i = 0; i < 5; i++) {
        const a = U.rand(0, U.TAU);
        this.addSmoke(x, y, Math.cos(a) * U.rand(10, 45), Math.sin(a) * U.rand(10, 45), U.randInt(20, 34), U.rand(6, 10), i % 2 ? '#5b6494' : '#8d93bd');
      }
    }

    _spawnTraitor(boss) {
      const e = this.enemies.obtain();
      if (!e) return;
      const def = M.enemyTypes.captured;
      const stats = C.enemies.stats.captured;
      e.type = 'captured';
      e.def = def;
      e.role = 'traitor';
      e.state = 'formation';
      e.slot = boss.slot;
      e.col = boss.col;
      e.row = boss.row;
      e.hp = stats.hp;
      e.maxHp = stats.hp;
      e.hitFlash = 0;
      e.skillMark = -1;
      e.noDiveFrames = 40;
      e.trailTimer = 0;
      e.splitter = false;
      e.splitGroup = -1;
      e.captive = false;
      e.capPhase = '';
      e.wingA = null;
      e.wingB = null;
      e.followLeader = null;
      e.followSide = 0;
      e.loopCount = 0;
      e.divePhase = 'attack';
      e.t = 0;
      e.frames = 1;
      e.fireTimer = 0;
      e.flutterPhase = U.rand(0, U.TAU);
      e.x = this.slotX(e);
      e.y = this.slotY(e);
      e.prevX = e.x;
      e.prevY = e.y;
      e.angle = 0;
      e.goeiTargetX = e.x;
      this.audio.play('traitor');
      this.spawnFloat('叛变！', U.clamp(e.x, 30, W - 30), e.y - 26, '#ff8fa3', 11);
    }

    _detachFollowers(e) {
      const a = e.wingA;
      const b = e.wingB;
      e.wingA = null;
      e.wingB = null;
      this._continueSplitWingDive(a, e);
      this._continueSplitWingDive(b, e);
    }

    /* ================================================================ */
    /* 救援机与双机合体                                                  */
    /* ================================================================ */

    _spawnRescue(x, y) {
      const r = this.rescues.obtain();
      if (!r) return;
      r.x = U.clamp(x, 26, W - 26);
      r.y = U.clamp(y, C.ui.hudHeight + 26, C.player.baseY - 40);
      r.trailTimer = 0;
      r.bobT = U.rand(0, U.TAU);
      this.audio.play('rescue');
      this.spawnFloat('救援！', U.clamp(r.x, 40, W - 40), Math.max(C.ui.hudHeight + 26, r.y - 34), '#8ff3ff', 12);
      this.addRing(r.x, r.y, 22, 6, 62, '#9ff3ff', 3);
      for (let i = 0; i < 14; i++) {
        const a = U.rand(0, U.TAU);
        const s = U.rand(50, 160);
        this.addSpark(r.x, r.y, Math.cos(a) * s, Math.sin(a) * s, U.randInt(16, 28), U.rand(1.4, 2.8), i % 2 ? '#9ff3ff' : '#ffe66d', 30, 0.95);
      }
    }

    _updateRescues() {
      const p = this.player;
      const items = this.rescues.items;
      const stepY = C.rescue.descendSpeed * DMY.STEP;
      const stepX = C.rescue.trackSpeed * DMY.STEP;
      for (let i = 0; i < this.rescues.size; i++) {
        const r = items[i];
        if (!r.active) continue;
        r.bobT += DMY.STEP;
        let dockSide;
        if (p.triple) dockSide = 0;
        else if (p.dual) dockSide = -p.wingSide;
        else dockSide = p.x > W / 2 ? -1 : 1;
        let targetX = p.triple ? p.x : p.x + dockSide * C.dual.gap;
        if (p.pulling) targetX = r.x;
        targetX = U.clamp(targetX, C.player.marginX, W - C.player.marginX);
        if (r.y < C.player.baseY) r.y = Math.min(C.player.baseY, r.y + stepY);
        const dx = targetX - r.x;
        if (Math.abs(dx) <= stepX) r.x = targetX;
        else r.x += dx > 0 ? stepX : -stepX;
        if (r.trailTimer > 0) r.trailTimer--;
        else {
          r.trailTimer = U.randInt(3, 5);
          if (r.y > C.ui.hudHeight + 20) {
            this.addSpark(r.x + U.rand(-6, 6), r.y - 8 + U.rand(-5, 5), U.rand(-10, 10), U.rand(12, 32), 12, 1.8, '#9ff3ff', 0, 0.94);
          }
        }
        if (p.alive && !p.pulling && r.y >= C.player.baseY - C.rescue.dockRadius &&
            Math.abs(r.x - targetX) <= C.rescue.dockRadius) {
          this._dockRescue(r, dockSide || (p.x > W / 2 ? -1 : 1));
        }
      }
    }

    _dockRescue(r, side) {
      const p = this.player;
      this.audio.play('dock');
      if (p.triple) {
        const bonus = Math.max(0, Math.floor(C.rescue.extraWingBonus));
        if (bonus > 0) {
          this.addScore(bonus);
          this.spawnFloat('编队已满 +' + bonus, U.clamp(p.x, 60, W - 60), p.y - 46, '#ffe66d', 11);
        }
        this.addRing(r.x, r.y, 20, 6, 50, '#ffe66d', 2);
        for (let i = 0; i < 10; i++) {
          const a = U.rand(0, U.TAU);
          const s = U.rand(40, 130);
          this.addSpark(r.x, r.y, Math.cos(a) * s, Math.sin(a) * s, U.randInt(14, 24), U.rand(1.4, 2.6), i % 2 ? '#ffe66d' : '#9ff3ff', 30, 0.95);
        }
        this.rescues.release(r);
        return;
      }
      if (p.dual) {
        p.triple = true;
        this._clampPlayerX(p);
        const newWingX = p.x - p.wingSide * C.dual.gap;
        this.rescues.release(r);
        this.addRing(newWingX, p.y, 20, 6, 56, '#ffe66d', 3);
        this.addRing(p.x, p.y, 24, 4, 70, '#7fe7ff', 2);
        for (let i = 0; i < 14; i++) {
          const a = U.rand(0, U.TAU);
          const s = U.rand(40, 150);
          this.addSpark(newWingX, p.y, Math.cos(a) * s, Math.sin(a) * s, U.randInt(16, 28), U.rand(1.4, 2.8), i % 2 ? '#ffe66d' : '#9ff3ff', 20, 0.95);
        }
        this.spawnFloat('三机合体！', U.clamp(p.x, 50, W - 50), p.y - 48, '#ffe66d', 13);
        this.screenFlash = Math.max(this.screenFlash, 0.22);
        return;
      }
      p.dual = true;
      p.wingSide = side;
      const gap = C.dual.gap;
      if (side < 0) p.x = Math.max(p.x, C.player.marginX + gap);
      else p.x = Math.min(p.x, W - C.player.marginX - gap);
      const wingX = p.x + side * gap;
      this.rescues.release(r);
      this.addRing(wingX, p.y, 20, 6, 56, '#ffe66d', 3);
      this.addRing(p.x, p.y, 24, 4, 70, '#7fe7ff', 2);
      for (let i = 0; i < 14; i++) {
        const a = U.rand(0, U.TAU);
        const s = U.rand(40, 150);
        this.addSpark(wingX, p.y, Math.cos(a) * s, Math.sin(a) * s, U.randInt(16, 28), U.rand(1.4, 2.8), i % 2 ? '#ffe66d' : '#9ff3ff', 20, 0.95);
      }
      this.spawnFloat('双机合体！', U.clamp(p.x, 50, W - 50), p.y - 48, '#ffe66d', 13);
      this.screenFlash = Math.max(this.screenFlash, 0.2);
    }

    /* ================================================================ */
    /* 奖励关：飞掠图案                                                   */
    /* ================================================================ */

    _evalBonusPath(pattern, t, out) {
      const total = Math.max(1, pattern.durationFrames);
      const tt = U.clamp(t, 0, 1) * total;
      const segs = pattern.segments;
      let acc = 0;
      for (let i = 0; i < segs.length; i++) {
        const seg = segs[i];
        if (tt <= acc + seg.dur || i === segs.length - 1) {
          const u = U.clamp((tt - acc) / Math.max(1, seg.dur), 0, 1);
          U.bezier(seg.p[0], seg.p[1], seg.c1[0], seg.c1[1], seg.c2[0], seg.c2[1], seg.p3[0], seg.p3[1], u, out);
          return;
        }
        acc += seg.dur;
      }
      out.x = 0;
      out.y = 0;
    }

    _bonusModeFlags(mode) {
      const m = String(mode || 'normal');
      return {
        reverse: m.indexOf('reverse') === 0 || m === 'mirrorXReverse',
        mirrorX: m === 'mirrorX' || m === 'mirrorXReverse' || m === 'mirrorXY',
        mirrorY: m === 'mirrorY' || m === 'mirrorXY' || m === 'reverseMirrorY'
      };
    }

    spawnBonusEntry(entry) {
      const e = this.enemies.obtain();
      if (!e) return false;
      const def = M.enemyTypes[entry.type];
      if (!def) {
        this.enemies.release(e);
        return false;
      }
      const pat = C.bonus.patterns[U.clamp(entry.pattern, 0, C.bonus.patterns.length - 1)];
      e.type = entry.type;
      e.def = def;
      e.role = def.role;
      e.state = 'bonus';
      e.slot = -1;
      e.col = 0;
      e.row = 0;
      e.hp = 1;
      e.maxHp = 1;
      e.hitFlash = 0;
      e.skillMark = -1;
      e.noDiveFrames = 0;
      e.trailTimer = 0;
      e.splitter = false;
      e.splitGroup = -1;
      e.captive = false;
      e.capPhase = '';
      e.wingA = null;
      e.wingB = null;
      e.followLeader = null;
      e.followSide = 0;
      e.loopCount = 0;
      e.t = 0;
      e.frames = 1;
      e.fireTimer = 0;
      e.flutterPhase = U.rand(0, U.TAU);
      e.bPattern = U.clamp(entry.pattern, 0, C.bonus.patterns.length - 1);
      e.bMode = this.bonus.pathMode || 'normal';
      e.bT = 0;
      e.bFrames = Math.max(20, pat.durationFrames / Math.max(0.2, this.bonus.speedMul || C.bonus.speedMul || 1));
      e.bGroup = entry.group;
      e.bShip = entry.ship;
      const flags = this._bonusModeFlags(e.bMode);
      this._evalBonusPath(pat, flags.reverse ? 1 : 0, this.tmp);
      e.x = flags.mirrorX ? W - this.tmp.x : this.tmp.x;
      e.y = flags.mirrorY ? H - this.tmp.y : this.tmp.y;
      e.prevX = e.x;
      e.prevY = e.y;
      e.angle = 0;
      e.goeiTargetX = e.x;
      return true;
    }

    _updateBonusEnemy(e) {
      e.bT += 1 / e.bFrames;
      if (e.bT >= 1) {
        this.enemies.release(e);
        return;
      }
      const pat = C.bonus.patterns[U.clamp(e.bPattern, 0, C.bonus.patterns.length - 1)];
      const flags = this._bonusModeFlags(e.bMode || 'normal');
      e.prevX = e.x;
      e.prevY = e.y;
      this._evalBonusPath(pat, flags.reverse ? 1 - e.bT : e.bT, this.tmp);
      e.x = flags.mirrorX ? W - this.tmp.x : this.tmp.x;
      e.y = flags.mirrorY ? H - this.tmp.y : this.tmp.y;
      this._bankEnemy(e);
      this._emitTrail(e);
    }

    startBonusStage() {
      if (this.player.pulling) this._abortPlayerPull(true);
      this.enemies.releaseAll();
      this.enemyBullets.releaseAll();
      this.playerBullets.releaseAll();
      this.spreadBullets.releaseAll();
      this.entries.length = 0;
      this.entryCursor = 0;
      this.enteringCount = 0;
      this.activeDivers = 0;
      this.combatUnlocked = false;
      this.diveTimer = 0;
      this.clearTimer = 0;
      this.captureTimer = 0;
      this.skillActive = false;
      this.skillT = 0;
      this.skillRadius = 0;
      this._resetStageAbilities();
      this.isFinalStage = false;
      this.finalRush.active = false;
      this.finalRush.initialDone = false;
      this.finalRush.targetReinforcements = 0;
      this.finalRush.reinforcementsSpawned = 0;
      this.isBonus = true;
      this.wavePhase = 'bonus';
      this.waveClock = 0;
      this.bonusPlan = [];
      const cap = C.bonus;
      const every = Math.max(1, Math.floor(cap.everyWaves));
      const tier = Math.max(0, Math.floor(this.wave / every) - 1);
      const modes = cap.pathModes && cap.pathModes.length ? cap.pathModes : ['normal'];
      const pathMode = modes[tier % modes.length];
      const extraPerTier = Math.max(0, Math.floor(cap.extraGroupsPerTier));
      const maxExtra = Math.max(0, Math.floor(cap.maxExtraGroups));
      const extraGroups = Math.min(maxExtra, tier * extraPerTier);
      const baseGroups = cap.groups || [];
      const groupCount = baseGroups.length + extraGroups;
      const baseSpeed = Math.max(0.2, Number(cap.speedMul) || 1);
      const speedCap = baseSpeed * Math.max(1, Number(cap.speedMaxMul) || 1);
      const speedPerTier = Math.max(0, Number(cap.speedPerTier) || 0);
      const speedMul = Math.min(speedCap, baseSpeed + tier * speedPerTier);
      this.bonus = {
        clock: 0, phase: 'run', cursor: 0, kills: 0, total: 0,
        clearTimer: 0, perfect: false, tier: tier, pathMode: pathMode,
        speedMul: speedMul, groups: groupCount
      };
      for (let g = 0; g < groupCount && baseGroups.length > 0; g++) {
        const grp = baseGroups[(g + tier) % baseGroups.length];
        const pattern = U.clamp(grp.pattern, 0, cap.patterns.length - 1);
        const types = grp.types || [];
        for (let s = 0; s < types.length; s++) {
          const spawnFrame = cap.introFrames + cap.spawnBaseFrames + g * cap.groupGapFrames + s * cap.shipSpacingFrames;
          this.bonusPlan.push({ type: types[s], pattern: pattern, group: g, ship: s, spawnFrame: spawnFrame });
        }
      }
      this.bonus.total = this.bonusPlan.length;
      this.setBanner(
        'BONUS STAGE',
        '奖励关 · 第 ' + (tier + 1) + ' 次 · 共 ' + this.bonus.total + ' 架',
        cap.introFrames + 36, '#ffd166'
      );
      this.audio.play('bonusStart');
    }

    _updateBonus() {
      const b = this.bonus;
      if (b.phase === 'clear') {
        b.clearTimer--;
        if (b.clearTimer <= 0) {
          this.isBonus = false;
          this.startWave(this.wave + 1);
        }
        return;
      }
      b.clock++;
      while (b.cursor < this.bonusPlan.length && b.clock >= this.bonusPlan[b.cursor].spawnFrame) {
        if (!this.spawnBonusEntry(this.bonusPlan[b.cursor])) break;
        b.cursor++;
      }
      this._updateEnemies();
      this._updatePlayerBullets();
      if (b.cursor >= this.bonusPlan.length && this.enemies.activeCount === 0) {
        this._finishBonusStage();
      }
    }

    _finishBonusStage() {
      const b = this.bonus;
      const cap = C.bonus;
      b.phase = 'clear';
      b.clearTimer = Math.max(1, cap.clearDelayFrames);
      b.perfect = b.total > 0 && b.kills >= b.total;
      let bonus = 0;
      if (b.perfect) {
        bonus = Math.max(0, Math.floor(cap.perfectBonus));
        if (bonus > 0) this.addScore(bonus);
      }
      this.playerBullets.releaseAll();
      this.spreadBullets.releaseAll();
      this.enemyBullets.releaseAll();
      this.skillActive = false;
      this.skillT = 0;
      this.skillRadius = 0;
      if (b.perfect) {
        this.setBanner('PERFECT!', '全歼奖励关 · +' + bonus, cap.clearDelayFrames + 20, '#ffd166');
        this.audio.play('perfect');
        this.screenFlash = Math.max(this.screenFlash, 0.25);
      } else {
        this.setBanner('BONUS CLEAR', '击落 ' + b.kills + ' / ' + b.total + ' 架模型', cap.clearDelayFrames + 20, '#8ff3ff');
        this.audio.play('bonusClear');
      }
    }

    /* ================================================================ */
    /* 玩家、子弹、碰撞                                                  */
    /* ================================================================ */

    _updatePlaying() {
      const input = this.input;
      const p = this.player;
      if (input.wasPressed('pause') || input.wasPressed('back')) {
        this.pause();
        return;
      }

      this.waveClock++;
      this._updateFormationOffsets();

      if (this._updatePlayer(p)) return;
      this._updateSkillWave();
      this._updateRescues();

      if (this.isBonus) {
        this._updateBonus();
      } else {
        if (this.wavePhase === 'intro' && this.waveClock >= C.entry.introFrames) {
          this.wavePhase = 'active';
        }
        if (this.wavePhase !== 'clear') {
          while (
            this.entryCursor < this.entries.length &&
            this.waveClock >= this.entries[this.entryCursor].spawnFrame
          ) {
            if (!this.spawnEntry(this.entries[this.entryCursor])) break;
            this.entryCursor++;
          }
          this._updateEnemies();
          this._updateDiveScheduler();
          this._updateSplitterPrep();
          this._updateFinalReinforcements();
          this._updateCaptureScheduler();
          this._updatePlayerBullets();
          this._updateEnemyBullets();
          this._checkEnemyPlayerCollisions();
        }
      }

      this._updateParticles();
      this._updateFloats();

      if (this.bannerFrames > 0) this.bannerFrames--;

      if (this.shake > 0) {
        this.shake *= 0.86;
        if (this.shake < 0.3) {
          this.shake = 0;
          this.shakeX = 0;
          this.shakeY = 0;
        } else {
          this.shakeX = Math.round(U.rand(-this.shake, this.shake));
          this.shakeY = Math.round(U.rand(-this.shake, this.shake));
        }
      }
      if (this.screenFlash > 0) {
        this.screenFlash -= 0.055;
        if (this.screenFlash < 0) this.screenFlash = 0;
      }

      if (!this.isBonus) {
        if (this.wavePhase === 'clear') {
          this.clearTimer--;
          if (this.clearTimer <= 0) {
            if (this.isFinalStage) {
              this.enterEnding();
              return;
            }
            const every = Math.max(1, Math.floor(C.bonus.everyWaves));
            if (this.wave > 0 && this.wave % every === 0) {
              this.startBonusStage();
            } else {
              this.startWave(this.wave + 1);
            }
          }
        } else if (
          this.wavePhase === 'active' &&
          this.entryCursor >= this.entries.length &&
          this.enemies.activeCount === 0 &&
          this.gameOverTimer <= 0 &&
          this._finalQuotaSatisfied()
        ) {
          this.beginWaveClear();
        }
      }
    }

    _updatePlayer(p) {
      const input = this.input;
      if (p.shootFlash > 0) p.shootFlash--;
      if (p.invincible > 0) p.invincible--;
      if (p.cooldown > 0) p.cooldown--;
      if (p.slashCooldown > 0) p.slashCooldown--;
      if (p.eatCooldown > 0) p.eatCooldown--;
      if (p.eatTimer > 0) p.eatTimer--;
      if (this.shieldTimer > 0) this.shieldTimer--;
      if (this.slashFxT > 0) this.slashFxT--;

      if (p.pulling) {
        this._updatePlayerPull(p);
        return false;
      }

      if (!p.alive) {
        if (this.gameOverTimer > 0) {
          this.gameOverTimer--;
          if (this.gameOverTimer <= 0) {
            this.enterGameOver();
            return true;
          }
        } else if (this.lives > 0 && p.respawnTimer > 0) {
          p.respawnTimer--;
          if (p.respawnTimer <= 0) this._respawnPlayer();
        }
        return false;
      }

      /* 能量自动恢复：存活且未处于牵引/清场等待时也会缓慢回充 */
      const energyRegen = C.skill.energyRegenPerSecond;
      if (energyRegen > 0 && p.energy < 100) this.addEnergy(energyRegen * DMY.STEP);
      const spreadRegen = C.spread.energyRegenPerSecond;
      if (spreadRegen > 0) this.addSpreadEnergy(spreadRegen * DMY.STEP);

      /* 清场结算 / 奖励关结算横幅期间禁止继续开火和放技能，避免子弹停在底部 */
      const inClearTransition = this.isBonus ? this.bonus.phase === 'clear' : this.wavePhase === 'clear';
      /* O 键吃饭：1 秒表演内锁住移动；表演本身不提供无敌、不吃子弹、不限制开火与技能 */
      if (!inClearTransition && input.wasPressed('eat')) this.tryActivateEat();
      const dir = p.eatTimer > 0 ? 0 : input.moveDir();
      if (dir !== 0) {
        p.x += dir * C.player.speed * DMY.STEP;
      }
      this._clampPlayerX(p);
      const targetTilt = dir * 0.16;
      p.tilt += (targetTilt - p.tilt) * 0.25;
      p.bobT += DMY.STEP;

      if (!inClearTransition && input.isDown('fire') && p.cooldown <= 0) {
        const need = this._playerShipCount(p);
        const limit = C.player.maxBullets * (p.triple ? 3 : (p.dual ? C.dual.maxBulletsMul : 1));
        if (this.playerBullets.activeCount + need <= limit && this.playerBullets.free.length >= need) {
          this.firePlayerBullet();
        }
      }
      if (!inClearTransition && input.wasPressed('skill')) this.tryActivateSkill();
      if (!inClearTransition && input.wasPressed('spread')) this.tryActivateSpread();
      if (!inClearTransition && input.wasPressed('shield')) this.tryActivateShield();
      if (!inClearTransition && input.wasPressed('slash')) this.tryActivateSlash();
      return false;
    }

    _respawnPlayer() {
      const p = this.player;
      p.x = C.player.startX;
      p.y = C.player.baseY;
      p.prevX = p.x;
      p.prevY = p.y;
      p.alive = true;
      p.respawnTimer = 0;
      p.cooldown = 0;
      p.invincible = C.player.invincibleFrames;
      p.tilt = 0;
      p.shootFlash = 0;
      p.dual = false;
      p.triple = false;
      p.wingSide = 1;
      p.pulling = false;
      p.pullBoss = null;
      p.pullT = 0;
      this.addRing(p.x, p.y, 20, 6, 44, '#7fe7ff', 2);
      this.audio.play('respawn');
    }

    _spawnPlayerShotAt(x, y) {
      const b = this.playerBullets.obtain();
      if (!b) return false;
      b.x = x;
      b.y = y;
      b.prevX = x;
      b.prevY = y;
      b.vx = 0;
      b.vy = -C.player.bulletSpeed;
      b.radius = C.player.bulletRadius;
      b.life = 0;
      b.kind = 0;
      this.shotsFired++;
      return true;
    }

    _spawnSpreadBulletAt(x, y, angle, speed) {
      const b = this.spreadBullets.obtain();
      if (!b) return false;
      b.x = x;
      b.y = y;
      b.prevX = x;
      b.prevY = y;
      b.vx = Math.sin(angle) * speed;
      b.vy = -Math.cos(angle) * speed;
      b.radius = Math.max(1, C.spread.bulletRadius);
      b.life = 0;
      b.kind = 1;
      this.shotsFired++;
      return true;
    }

    firePlayerBullet() {
      const p = this.player;
      const shipXs = this._playerShipXs(p);
      const need = shipXs.length;
      if (this.playerBullets.free.length < need) return;
      const y = p.y - 24;
      for (let i = 0; i < shipXs.length; i++) this._spawnPlayerShotAt(shipXs[i], y);
      p.cooldown = C.player.fireCooldownFrames;
      p.shootFlash = 4;
      this.audio.play('shoot');
      for (let i = 0; i < shipXs.length; i++) {
        this.addSpark(shipXs[i] + U.rand(-3, 3), y + 2, U.rand(-24, 24), U.rand(-80, -30), 8, 1.6, '#9ff3ff', 0, 0.9);
      }
    }

    tryActivateSpread() {
      const p = this.player;
      if (!p.alive || p.pulling) return false;
      const cfg = C.spread;
      const info = this.spreadInfo();
      const cost = info.cost;
      const bullets = Math.max(1, Math.floor(cfg.bullets));
      const shipXs = this._playerShipXs(p);
      const ships = shipXs.length;
      const need = bullets * ships;
      if (!info.ready) {
        this.audio.play('deny');
        this.spawnFloat('散弹充能不足！', U.clamp(p.x, 66, W - 66), p.y - 48, '#ff8fa3', 11);
        return false;
      }
      if (this.spreadBullets.free.length < need) {
        this.audio.play('deny');
        return false;
      }
      if (cost > 0) p.spreadEnergy = Math.max(0, p.spreadEnergy - cost);
      const speed = C.player.bulletSpeed * Math.max(0.2, cfg.speedMul || 1);
      const half = Math.max(0, cfg.halfAngle || 0);
      const y = p.y - 24;
      for (let s = 0; s < shipXs.length; s++) {
        for (let i = 0; i < bullets; i++) {
          const angle = bullets === 1 ? 0 : -half + (2 * half) * (i / (bullets - 1));
          this._spawnSpreadBulletAt(shipXs[s], y, angle, speed);
        }
        this.addSpark(shipXs[s] + U.rand(-4, 4), y + 2, U.rand(-36, 36), U.rand(-90, -40), 10, 2, '#ffe66d', 0, 0.9);
      }
      p.shootFlash = 4;
      this.audio.play('spreadFire');
      this.addRing(p.x, p.y, 14, 6, 38, '#ffe66d', 2);
      this.spawnFloat('散弹！', U.clamp(p.x, 46, W - 46), p.y - 48, '#ffe66d', 12);
      this.screenFlash = Math.max(this.screenFlash, 0.12);
      return true;
    }

    tryActivateShield() {
      const p = this.player;
      if (!p.alive || p.pulling) return false;
      if (this.shieldTimer > 0) {
        this.audio.play('deny');
        this.spawnFloat('护盾生效中', U.clamp(p.x, 52, W - 52), p.y - 48, '#7fe7ff', 10);
        return false;
      }
      if (this.shieldUsesLeft <= 0) {
        this.audio.play('deny');
        this.spawnFloat('护盾本关已用尽', U.clamp(p.x, 66, W - 66), p.y - 48, '#ff8fa3', 10);
        return false;
      }
      const frames = Math.max(1, Math.floor(C.shield.frames));
      this.shieldTimer = frames;
      this.shieldUsesLeft--;
      this.audio.play('shieldCast');
      this.addRing(p.x, p.y, 22, 10, 72, '#7fe7ff', 3);
      this.addRing(p.x, p.y, 28, 4, 52, '#ffffff', 2);
      this.spawnFloat('能量护盾 ' + (frames / 60).toFixed(1) + ' 秒！', U.clamp(p.x, 74, W - 74), p.y - 54, '#7fe7ff', 12);
      this.screenFlash = Math.max(this.screenFlash, 0.16);
      for (let i = 0; i < 12; i++) {
        const a = U.rand(0, U.TAU);
        const s = U.rand(50, 150);
        this.addSpark(p.x, p.y, Math.cos(a) * s, Math.sin(a) * s, U.randInt(14, 24), U.rand(1.3, 2.4), i % 2 ? '#bff6ff' : '#ffe66d', 0, 0.94);
      }
      return true;
    }

    tryActivateEat() {
      const p = this.player;
      if (!p.alive || p.pulling) return false;
      if (p.eatTimer > 0 || p.eatCooldown > 0) {
        this.audio.play('deny');
        this.spawnFloat('吃饭冷却中', U.clamp(p.x, 54, W - 54), p.y - 48, '#ffd9a8', 10);
        return false;
      }
      const cfg = C.eat || {};
      const frames = Math.max(1, Math.floor(Number(cfg.durationFrames) || 60));
      const cooldown = Math.max(frames, Math.floor(Number(cfg.cooldownFrames) || 300));
      const chargeGain = Math.max(0, Math.floor(Number(cfg.spreadChargeGain) || 0));
      const cost = Math.max(0, Math.floor(Number(C.spread.energyCost) || 0));
      const beforeInfo = this.spreadInfo();
      p.eatTimer = frames;
      p.eatTotal = frames;
      p.eatCooldown = cooldown;
      /* 1.7.4：吃饭不再加分，改为补充散弹充能（默认 +1 发）。 */
      if (chargeGain > 0 && cost > 0) this.addSpreadEnergy(chargeGain * cost);
      const afterInfo = this.spreadInfo();
      const gainedCharges = Math.max(0, afterInfo.charges - beforeInfo.charges);
      this.audio.play('uiClick');
      let eatText = '吃大米饭';
      if (chargeGain > 0 && cost > 0) eatText += gainedCharges > 0 ? ' 散弹+' + gainedCharges + '发' : ' 散弹已满';
      this.spawnFloat(eatText, U.clamp(p.x, 68, W - 68), p.y - 58, '#fff0b8', 12);
      /* 只有纯视觉的几粒米饭，不改变碰撞、防御或技能状态 */
      const eatXs = this._playerShipXs(p);
      for (let s = 0; s < eatXs.length; s++) {
        for (let i = 0; i < 5; i++) {
          this.addSpark(
            eatXs[s] + U.rand(-10, 10), p.y + 8,
            U.rand(-16, 16), U.rand(-42, -18),
            U.randInt(14, 22), 2, i % 2 ? '#ffffff' : '#ffe9a8', 0, 0.92
          );
        }
      }
      return true;
    }

    tryActivateSlash() {
      const p = this.player;
      if (!p.alive || p.pulling) return false;
      if (p.slashCooldown > 0) {
        this.audio.play('deny');
        this.spawnFloat('斩击冷却中 ' + (p.slashCooldown / 60).toFixed(1) + 's', U.clamp(p.x, 62, W - 62), p.y - 48, '#bff6ff', 10);
        return false;
      }
      const cfg = C.slash;
      const reach = Math.max(24, Number(cfg.radius) || 96);
      const damage = Math.max(0, Math.floor(cfg.damage));
      p.slashCooldown = this.slashCooldownFrames();
      this.slashFxTotal = Math.max(1, Math.floor(cfg.visualFrames || 12));
      this.slashFxT = this.slashFxTotal;
      this.slashFxX = p.x;
      this.slashFxY = p.y;
      const centers = this._playerShipXs(p).map(function (x) { return { x: x, y: p.y }; });
      this.slashFxOrigins = centers.map(function (c) { return { x: c.x, y: c.y }; });

      const inArcAt = (cx, cy, x, y, bonus) => {
        const dx = x - cx;
        const dy = y - cy;
        const maxR = reach + (bonus || 0);
        return dx * dx + dy * dy <= maxR * maxR;
      };
      const inArc = (x, y, bonus) => {
        for (let c = 0; c < centers.length; c++) {
          if (inArcAt(centers[c].x, centers[c].y, x, y, bonus)) return true;
        }
        return false;
      };

      const targets = [];
      const enemies = this.enemies.items;
      for (let i = 0; i < this.enemies.size; i++) {
        const e = enemies[i];
        if (!e.active) continue;
        const br = e.def && e.def.hitbox ? Math.min(e.def.hitbox.w, e.def.hitbox.h) * 0.25 : 2;
        if (inArc(e.x, e.y, br)) targets.push(e);
      }

      let cut = 0;
      const bullets = this.enemyBullets.items;
      for (let i = 0; i < this.enemyBullets.size; i++) {
        const b = bullets[i];
        if (!b.active) continue;
        if (!inArc(b.x, b.y, (b.radius || 3) + 2)) continue;
        this.enemyBullets.release(b);
        cut++;
        if (cut <= 14) {
          this.addSpark(b.x, b.y, U.rand(-40, 40), U.rand(-70, -20), 12, 2, '#bff6ff', 16, 0.94);
        }
      }

      for (let i = 0; i < targets.length; i++) {
        const e = targets[i];
        if (e.active) this.damageEnemy(e, damage, 'slash', e.x, e.y);
      }

      this.audio.play('slash');
      this.screenFlash = Math.max(this.screenFlash, 0.06);
      for (let c = 0; c < centers.length; c++) {
        this.areaSlashSparks(centers[c].x, centers[c].y, reach);
      }
      if (targets.length > 0 || cut > 0) {
        this.spawnFloat('斩击！', U.clamp(p.x, 46, W - 46), p.y - 58, '#bff6ff', 12);
      }
      return true;
    }

    areaSlashSparks(cx, cy, reach) {
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * U.TAU + U.rand(-0.14, 0.14);
        const r = reach * U.rand(0.55, 0.88);
        this.addSpark(
          cx + Math.cos(a) * r, cy + Math.sin(a) * r,
          U.rand(-20, 20), U.rand(-30, 10),
          U.randInt(8, 14), 2, i % 2 ? '#bff6ff' : '#ffffff', 0, 0.9
        );
      }
    }

    _updatePlayerBullets() {
      this._updatePlayerBulletPool(this.playerBullets);
      this._updatePlayerBulletPool(this.spreadBullets);
    }

    _updatePlayerBulletPool(pool) {
      const bullets = pool.items;
      const enemies = this.enemies.items;
      const minY = C.ui.hudHeight + 2;
      const source = pool === this.spreadBullets ? 'spread' : 'bullet';
      for (let i = 0; i < pool.size; i++) {
        const b = bullets[i];
        if (!b.active) continue;
        b.prevX = b.x;
        b.prevY = b.y;
        b.x += b.vx * DMY.STEP;
        b.y += b.vy * DMY.STEP;
        b.life++;
        if (b.y < minY || b.x < -10 || b.x > W + 10) {
          pool.release(b);
          continue;
        }
        for (let j = 0; j < this.enemies.size; j++) {
          const e = enemies[j];
          if (!e.active) continue;
          if (e.y < C.ui.hudHeight + 4) continue;
          const hw = e.def.hitbox.w * 0.5 + b.radius;
          const hh = e.def.hitbox.h * 0.5 + b.radius;
          /* 直接对「上一帧位置 → 当前位置」的线段做扫掠检测：
           * 不做会漏判的粗筛，保证高弹速（调参最大值 1000px/s）下也不会穿模。 */
          let hit = U.segAABB(b.prevX, b.prevY, b.x, b.y, e.x - hw, e.y - hh, e.x + hw, e.y + hh);
          if (!hit && e.captive && e.role === 'boss') {
            /* 骑在 Boss 上方的被俘战机也计入命中体积 */
            const rw = 11 + b.radius;
            const rh = 16 + b.radius;
            const ry = e.y - 34;
            hit = U.segAABB(b.prevX, b.prevY, b.x, b.y, e.x - rw, ry - rh, e.x + rw, ry + rh);
          }
          if (hit) {
            this.shotsHit++;
            const hx = b.x;
            const hy = b.y;
            pool.release(b);
            /* 1.7.3：只有普通子弹命中会回复散弹能量；散弹命中不回能，也不看是否击落 */
            if (source === 'bullet') this.addSpreadEnergy(C.spread.energyPerNormalHit);
            this.damageEnemy(e, 1, source, hx, hy);
            break;
          }
        }
        if (!b.active) continue;
        /* 硬核模式圆形轨迹弹：可被任意玩家子弹击破，但不加分、不计击落、不回散弹能量 */
        const ebs = this.enemyBullets.items;
        for (let k = 0; k < this.enemyBullets.size; k++) {
          const eb = ebs[k];
          if (!eb.active || eb.mode !== 1) continue;
          const hitR = Math.max(5, (eb.radius || 3) + 3) + b.radius;
          if (!U.segCircle(b.prevX, b.prevY, b.x, b.y, eb.x, eb.y, hitR)) continue;
          this.enemyBullets.release(eb);
          pool.release(b);
          this.addSpark(eb.x, eb.y, U.rand(-34, 34), U.rand(-34, 14), 10, 2, '#9ff3ff', 8, 0.94);
          break;
        }
      }
    }

    _updateEnemyBullets() {
      const bullets = this.enemyBullets.items;
      const p = this.player;
      for (let i = 0; i < this.enemyBullets.size; i++) {
        const b = bullets[i];
        if (!b.active) continue;
        b.prevX = b.x;
        b.prevY = b.y;
        if (b.mode === 1 && b.curve) {
          const ang = Math.atan2(b.vy, b.vx) + b.curve * DMY.STEP;
          const sp = Math.hypot(b.vx, b.vy);
          b.vx = Math.cos(ang) * sp;
          b.vy = Math.sin(ang) * sp;
        }
        b.x += b.vx * DMY.STEP;
        b.y += b.vy * DMY.STEP;
        b.life++;
        if (
          b.y > H + 14 || b.y < -24 || b.x < -16 || b.x > W + 16 ||
          (b.mode === 1 && b.life > C.hardcore.circleLifeFrames)
        ) {
          this.enemyBullets.release(b);
          continue;
        }
        if (p.alive && !this.playerProtected()) {
          const hw = C.player.hitW * 0.5 + b.radius;
          const hh = C.player.hitH * 0.5 + b.radius;
          const shipXs = this._playerShipXs(p);
          let hitX = null;
          for (let s = 0; s < shipXs.length; s++) {
            if (U.segAABB(b.prevX, b.prevY, b.x, b.y, shipXs[s] - hw, p.y - hh, shipXs[s] + hw, p.y + hh)) {
              hitX = shipXs[s];
              break;
            }
          }
          if (hitX !== null) {
            this.enemyBullets.release(b);
            this.hitPlayer(hitX);
          }
        }
      }
    }

    _checkEnemyPlayerCollisions() {
      const p = this.player;
      if (!p.alive || this.playerProtected()) return;
      const enemies = this.enemies.items;
      for (let i = 0; i < this.enemies.size; i++) {
        const e = enemies[i];
        if (!e.active) continue;
        if (e.state === 'bonus') continue;
        if (e.y < C.ui.hudHeight + 6) continue;
        const hw = C.player.hitW * 0.5 + e.def.hitbox.w * 0.5;
        const hh = C.player.hitH * 0.5 + e.def.hitbox.h * 0.5;
        const shipXs = this._playerShipXs(p);
        let hitX = null;
        for (let s = 0; s < shipXs.length; s++) {
          if (Math.abs(shipXs[s] - e.x) < hw && Math.abs(p.y - e.y) < hh) {
            hitX = shipXs[s];
            break;
          }
        }
        if (hitX !== null) {
          this.hitPlayer(hitX);
          return;
        }
      }
    }

    playerProtected() {
      return this.player.invincible > 0 || this.debugInvincible || this.runInvincible || this.player.pulling || this.shieldTimer > 0;
    }

    /* 捕捉光束的免疫判定：I 能量护盾与隐藏入口的无敌都不保护自机免于被俘。
     * 三机合体（1.7.0“三鱼一体”）免疫牵引光束；重生无敌、技能无敌、调试无敌仍会阻止抓取。 */
    captureProtected() {
      return this.player.invincible > 0 || this.debugInvincible || this.player.pulling || this.player.triple;
    }

    hitPlayer(hitX) {
      const p = this.player;
      if (!p.alive || this.playerProtected()) return;
      const shipXs = this._playerShipXs(p);
      if (shipXs.length > 1) {
        this._loseFormationShip(shipXs, hitX);
        return;
      }
      const px = p.x;
      const py = p.y;
      const extraXs = this._playerShipXs(p).slice(1);
      p.dual = false;
      p.triple = false;
      p.alive = false;
      p.invincible = 0;
      p.eatTimer = 0;
      p.cooldown = 0;
      p.shootFlash = 0;
      this.lives = Math.max(0, this.lives - 1);
      this.audio.play('playerHit', { gain: 0.6 });
      this._explodePlayer(px, py);
      for (let i = 0; i < extraXs.length; i++) this._explodeWingAt(extraXs[i], py);
      this._clearEnemyBulletsNear(px, py, C.player.respawnClearRadius, true);
      this.shake = Math.max(this.shake, 10);
      this.screenFlash = Math.max(this.screenFlash, 0.5);

      if (this.lives > 0) {
        p.respawnTimer = Math.max(1, C.player.respawnDelayFrames);
      } else {
        this.gameOverTimer = Math.max(1, C.ui.gameOverDelayFrames);
        p.respawnTimer = 0;
      }
    }

    /* 双机/三机普通受击：只击落被命中的那一架，剩余编队继续在场，不扣残机。 */
    _loseFormationShip(shipXs, hitX) {
      const p = this.player;
      const outer = shipXs.length;
      let idx = 1;
      if (Number.isFinite(hitX)) {
        let best = Infinity;
        for (let i = 0; i < outer; i++) {
          const d = Math.abs(shipXs[i] - hitX);
          if (d < best) { best = d; idx = i; }
        }
      }
      idx = U.clamp(Math.round(idx), 0, outer - 1);
      const lostX = shipXs[idx];
      const oldSide = p.wingSide;
      if (p.triple) {
        if (idx === 0) {
          /* 主机被击落：保留的两架重新收拢成双机（一架原僚机成为新主机）。 */
          p.x = shipXs[1];
          p.wingSide = -oldSide;
        } else if (idx === 1) {
          p.wingSide = -oldSide;
        }
        p.triple = false;
        p.dual = true;
      } else {
        if (idx === 0) p.x = shipXs[1];
        p.dual = false;
        p.triple = false;
      }
      this._clampPlayerX(p);
      this._explodeWingAt(lostX, p.y);
      this.audio.play('playerHit', { gain: 0.4 });
      this.shake = Math.max(this.shake, 6);
      this.screenFlash = Math.max(this.screenFlash, 0.18);
      p.eatTimer = 0;
      p.invincible = Math.max(p.invincible, C.player.invincibleFrames);
      this.spawnFloat('一台自机被击落！', U.clamp(lostX, 70, W - 70), p.y - 52, '#ffd166', 11);
    }

    _spawnEnemyBullet(sx, sy, angle, speed, opts) {
      const b = this.enemyBullets.obtain();
      if (!b) return null;
      b.x = sx;
      b.y = sy;
      b.prevX = sx;
      b.prevY = sy;
      b.vx = Math.cos(angle) * speed;
      b.vy = Math.sin(angle) * speed;
      b.radius = (opts && opts.radius) || C.enemyFire.bulletRadius;
      b.life = 0;
      b.mode = (opts && opts.mode) || 0;
      b.curve = (opts && opts.curve) || 0;
      return b;
    }

    enemyFire(e) {
      const p = this.player;
      if (!p.alive || p.pulling) return;
      const speed = this.enemyBulletSpeed();
      const sx = e.x;
      const sy = e.y + 8;
      const aim = Math.atan2(p.y - sy, p.x - sx);

      if (!this.hardcore) {
        const ang = aim + U.rand(-C.enemyFire.aimJitter, C.enemyFire.aimJitter);
        this._spawnEnemyBullet(sx, sy, ang, speed, {});
        this.audio.play('enemyShoot');
        this.addSpark(
          sx + Math.cos(ang) * 12, sy + Math.sin(ang) * 12,
          Math.cos(ang) * 46, Math.sin(ang) * 46,
          7, 2, '#ffd166', 0, 0.9
        );
        return;
      }

      const h = C.hardcore;
      const t = this.hardcoreT();
      if (U.chance(h.circleChance)) {
        /* 圆形轨迹弹：带恒定转向角速度的曲线弹，波次越高数量越多。 */
        const count = Math.max(1, Math.round(this._hardcoreLerp(h.circleCountBase, h.circleCountEnd, t)));
        for (let i = 0; i < count; i++) {
          const spread = (i - (count - 1) / 2) * 0.55;
          const ang = aim + spread + U.rand(-C.enemyFire.aimJitter, C.enemyFire.aimJitter);
          this._spawnEnemyBullet(sx, sy, ang, speed * h.circleSpeedMul, {
            mode: 1,
            curve: (i % 2 === 0 ? 1 : -1) * h.circleTurnRate
          });
        }
      } else {
        /* 三发散弹（固定 3 发），随硬核阶段加快发射频率。 */
        const count = Math.max(1, Math.floor(h.fanCount));
        for (let i = 0; i < count; i++) {
          const spread = count > 1 ? (i - (count - 1) / 2) * (2 * h.fanHalfAngle / (count - 1)) : 0;
          const ang = aim + spread + U.rand(-C.enemyFire.aimJitter, C.enemyFire.aimJitter);
          this._spawnEnemyBullet(sx, sy, ang, speed, {});
        }
      }
      this.audio.play('enemyShoot');
      this.addSpark(
        sx + Math.cos(aim) * 12, sy + Math.sin(aim) * 12,
        Math.cos(aim) * 46, Math.sin(aim) * 46,
        7, 2, this.hardcore ? '#ff8fa3' : '#ffd166', 0, 0.9
      );
    }

    _clearEnemyBulletsNear(x, y, radius, withSpark) {
      const bullets = this.enemyBullets.items;
      const r2 = radius * radius;
      for (let i = 0; i < this.enemyBullets.size; i++) {
        const b = bullets[i];
        if (!b.active) continue;
        const dx = b.x - x;
        const dy = b.y - y;
        if (dx * dx + dy * dy <= r2) {
          if (withSpark) this.addSpark(b.x, b.y, U.rand(-30, 30), U.rand(-40, 0), 10, 2, '#ff8c9c', 20, 0.9);
          this.enemyBullets.release(b);
        }
      }
    }

    clearAllEnemyBullets(withSpark) {
      const bullets = this.enemyBullets.items;
      for (let i = 0; i < this.enemyBullets.size; i++) {
        const b = bullets[i];
        if (!b.active) continue;
        if (withSpark) this.addSpark(b.x, b.y, U.rand(-26, 26), U.rand(-36, 4), 12, 2, '#ffd166', 10, 0.92);
        this.enemyBullets.release(b);
      }
    }

    /* ================================================================ */
    /* 伤害、得分、技能                                                  */
    /* ================================================================ */

    addScore(points) {
      this.score += points;
      if (this.score > this.highScore) {
        this.highScore = this.score;
        U.store.set(C.storage.highScoreKey, this.highScore);
      }
      this._checkScoreLifeAwards();
    }

    _nextLifeScoreThreshold() {
      const first = Math.max(0, Math.floor(C.player.extraLifeFirstScore));
      const every = Math.max(0, Math.floor(C.player.extraLifeEveryScore));
      if (first <= 0) return 0;
      if ((this.scoreLifeMilestones || 0) <= 0) return first;
      if (every <= 0) return 0;
      return first + this.scoreLifeMilestones * every;
    }

    _checkScoreLifeAwards() {
      const first = Math.max(0, Math.floor(C.player.extraLifeFirstScore));
      const every = Math.max(0, Math.floor(C.player.extraLifeEveryScore));
      if (first <= 0 || this.score < first) return;
      /* 跨过的门槛数：首次为 first，之后为 first + n * every（every=0 时只奖一次） */
      const reached = every > 0 ? Math.floor((this.score - first) / every) + 1 : 1;
      const claimed = this.scoreLifeMilestones || 0;
      if (reached <= claimed) return;
      const pending = reached - claimed;
      this.scoreLifeMilestones = reached;
      /* 分数奖命不设上限：直接加上跨过的全部门槛 */
      this.lives += pending;
      if (pending > 0) {
        const p = this.player;
        this.spawnFloat('奖命 +' + pending, U.clamp(p.x, 64, W - 64), C.player.baseY - 66, '#8ff3ff', 13);
        this.addRing(p.x, p.y, 26, 6, 70, '#8ff3ff', 3);
        this.audio.play('respawn');
        this.screenFlash = Math.max(this.screenFlash, 0.18);
      }
    }

    addEnergy(amount) {
      const p = this.player;
      if (amount <= 0) return;
      const before = p.energy;
      if (before >= 100) return;
      p.energy = Math.min(100, before + amount);
      if (before < 100 && p.energy >= 100) {
        this.audio.play('skillReady');
        this.spawnFloat('蜜糖风暴 就绪！按 U', U.clamp(p.x, 64, W - 64), p.y - 48, '#ffe66d', 12);
      }
    }

    spreadInfo() {
      const p = this.player;
      const cfg = C.spread;
      const cost = Math.max(0, Math.floor(cfg.energyCost));
      const maxStored = Math.max(1, Math.floor(cfg.maxStored));
      if (cost <= 0) {
        return { cost: 0, maxStored: maxStored, charges: maxStored, partial: 1, ready: true, maxEnergy: 0 };
      }
      const maxEnergy = cost * maxStored;
      const energy = U.clamp(p.spreadEnergy, 0, maxEnergy);
      const charges = Math.min(maxStored, Math.floor(energy / cost));
      const partial = charges >= maxStored ? 0 : U.clamp((energy - charges * cost) / cost, 0, 1);
      return {
        cost: cost, maxStored: maxStored, charges: charges, partial: partial,
        ready: energy >= cost, maxEnergy: maxEnergy
      };
    }

    addSpreadEnergy(amount) {
      if (amount <= 0) return;
      const p = this.player;
      const cfg = C.spread;
      const cost = Math.max(0, Math.floor(cfg.energyCost));
      if (cost <= 0) return;
      const maxStored = Math.max(1, Math.floor(cfg.maxStored));
      const maxEnergy = cost * maxStored;
      if (p.spreadEnergy >= maxEnergy) return;
      p.spreadEnergy = Math.min(maxEnergy, p.spreadEnergy + amount);
    }

    tryActivateSkill() {
      const p = this.player;
      if (!p.alive) return;
      if (this.skillActive || p.energy < 100) {
        this.audio.play('deny');
        this.spawnFloat('蜜糖风暴能量不足！', U.clamp(p.x, 70, W - 70), p.y - 48, '#ff8fa3', 11);
        return;
      }
      p.energy = 0;
      this.skillId++;
      this.skillActive = true;
      this.skillT = 0;
      this.skillRadius = 0;
      this.skillOriginX = p.x;
      this.skillOriginY = p.y;
      p.invincible = Math.max(p.invincible, C.skill.invincibleFrames);
      this.audio.play('skillCast');
      this.screenFlash = Math.max(this.screenFlash, 0.35);
      this.shake = Math.max(this.shake, 6);
      this.spawnFloat('蜜糖风暴！', U.clamp(p.x, 50, W - 50), p.y - 46, '#ffe66d', 14);
      this.clearAllEnemyBullets(true);
      this.addRing(p.x, p.y, 26, 10, 122, '#ffe66d', 3);
      this.addRing(p.x, p.y, 32, 4, 84, '#7fe7ff', 2);
      for (let i = 0; i < 14; i++) {
        const a = U.rand(0, U.TAU);
        const s = U.rand(60, 190);
        this.addSpark(p.x, p.y, Math.cos(a) * s, Math.sin(a) * s, U.randInt(14, 26), U.rand(1.5, 3), i % 2 ? '#ffe66d' : '#7fe7ff', 0, 0.94);
      }
    }

    _updateSkillWave() {
      if (!this.skillActive) return;
      this.skillT++;
      const u = Math.min(1, this.skillT / Math.max(1, C.skill.ringFrames));
      const radius = U.easeOutCubic(u) * C.skill.radius;
      this.skillRadius = radius;
      const items = this.enemies.items;
      const ox = this.skillOriginX;
      const oy = this.skillOriginY;
      for (let i = 0; i < this.enemies.size; i++) {
        const e = items[i];
        if (!e.active || e.skillMark === this.skillId) continue;
        if (e.y < C.ui.hudHeight - 6 || e.y > H + 10) continue;
        let d;
        if (e.captive && e.role === 'boss') {
          d = U.distPointToAABB(ox, oy, e.x, e.y - 15, 12, 25);
        } else {
          d = U.distPointToAABB(ox, oy, e.x, e.y, e.def.hitbox.w * 0.5, e.def.hitbox.h * 0.5);
        }
        if (d <= radius) {
          e.skillMark = this.skillId;
          this.damageEnemy(e, C.skill.damage, 'skill', e.x, e.y);
        }
      }
      if (this.skillT >= C.skill.ringFrames) this.skillActive = false;
    }

    damageEnemy(e, dmg, source, hx, hy) {
      if (!e.active) return;
      e.hp -= dmg;
      if (e.hp > 0) {
        e.hitFlash = 8;
        this.audio.play('enemyHit');
        const def = e.def;
        const px = typeof hx === 'number' ? hx : e.x;
        const py = typeof hy === 'number' ? hy : e.y;
        for (let n = 0; n < 5; n++) {
          const a = U.rand(0, U.TAU);
          const s = U.rand(40, 130);
          this.addSpark(px, py, Math.cos(a) * s, Math.sin(a) * s, U.randInt(10, 18), U.rand(1.5, 2.5), n % 2 ? def.palette[0] : '#ffffff', 40, 0.94);
        }
        this.addRing(e.x, e.y, 12, 4, 22, '#ffffff', 2);
        return;
      }

      const stateAtDeath = e.state;
      const wasBoss = e.role === 'boss';
      const hadCaptive = e.captive === true;
      const cancelPull = wasBoss && stateAtDeath === 'capture' &&
        this.player.pulling && this.player.pullBoss === e;

      if (stateAtDeath === 'enter') {
        if (this.enteringCount > 0) this.enteringCount--;
      } else if (stateAtDeath === 'dive' || stateAtDeath === 'capture') {
        if (this.activeDivers > 0) this.activeDivers--;
      }

      if (cancelPull) this._cancelPlayerPullByBoss(e);
      if (e.dualPull) e.dualPull = null;

      /* 清除与长机 / 僚机的引用，避免留下悬空引用或卡死 */
      if (e.followLeader) {
        const leader = e.followLeader;
        if (leader.wingA === e) leader.wingA = null;
        if (leader.wingB === e) leader.wingB = null;
        e.followLeader = null;
      }
      if (e.wingA || e.wingB) this._detachFollowers(e);

      const stats = C.enemies.stats[e.type] || { score: 0 };
      this.kills++;
      if (stateAtDeath === 'bonus' && this.bonus) this.bonus.kills++;
      this.addScore(stats.score);
      this._onSplitMemberLost(e, stateAtDeath);
      /* 蜜糖风暴只能靠时间回能；散弹回能已在普通子弹命中时结算，击落不再额外给能量。 */
      const fx = U.clamp(e.x, 16, W - 16);
      const fy = U.clamp(e.y, C.ui.hudHeight + 14, H - 16);
      this.spawnFloat('+' + stats.score, fx, fy - 16, (e.role === 'boss' || stateAtDeath === 'bonus') ? '#ffd166' : '#e9f6ff', (e.role === 'boss' || stateAtDeath === 'bonus') ? 11 : 9);

      if (wasBoss && hadCaptive) {
        e.captive = false;
        if (stateAtDeath === 'dive' || stateAtDeath === 'capture') {
          /* 必须在俯冲（含捕捉轨迹）中击落载俘 Boss 才能救回 */
          this._spawnRescue(e.x, Math.max(C.ui.hudHeight + 24, e.y));
          const rescueBonus = Math.max(0, Math.floor(C.rescue.scoreBonus));
          if (rescueBonus > 0) {
            this.addScore(rescueBonus);
            this.spawnFloat('解救 +' + rescueBonus, fx, Math.max(C.ui.hudHeight + 24, fy - 34), '#8ff3ff', 11);
          }
        } else {
          /* 编队/入场状态被击落：被俘机叛变为敌人，救不回来 */
          this._spawnTraitor(e);
        }
      }
      this._explodeEnemy(e);
      if (this.finalBoss === e) this.finalBoss = null;
      this.enemies.release(e);
    }

    beginWaveClear() {
      this.wavePhase = 'clear';
      const bonus = C.waves.clearBonusBase + this.wave * C.waves.clearBonusPerWave;
      const finalClear = this.isFinalStage;
      let lifeBonus = 0;
      let lifeBonusLives = 0;
      if (finalClear) {
        lifeBonusLives = Math.max(0, Math.floor(this.lives));
        const perLife = Math.max(0, Math.floor(Number(C.ending.lifeBonusPerLife) || 0));
        lifeBonus = lifeBonusLives * perLife;
        this.endingLifeBonusLives = lifeBonusLives;
        this.endingLifeBonus = lifeBonus;
      }
      this.clearTimer = Math.max(1, finalClear ? C.ending.clearDelayFrames : C.waves.clearDelayFrames);
      this.addScore(bonus);
      if (finalClear) {
        if (lifeBonus > 0) {
          this.addScore(lifeBonus);
          this.spawnFloat('残机 ' + lifeBonusLives + ' × ' + Math.floor(C.ending.lifeBonusPerLife) + ' = +' + lifeBonus,
            W / 2, C.ui.hudHeight + 94, '#ffe66d', 12);
        }
        this.setBanner('FINAL CLEAR', '最终关突破！清场奖励 +' + bonus, Math.max(C.waves.bannerFrames, C.ending.clearDelayFrames - 20), '#ffd166');
      } else {
        this.setBanner('WAVE CLEAR', '清场奖励 +' + bonus, C.waves.bannerFrames, '#8ff3ff');
      }
      this.audio.play('waveClear');
      this.screenFlash = Math.max(this.screenFlash, 0.18);
      this.skillActive = false;
      this.skillT = 0;
      this.skillRadius = 0;
      this.clearAllEnemyBullets(true);
      this.playerBullets.releaseAll();
      this.spreadBullets.releaseAll();
    }

    /* ================================================================ */
    /* 粒子、飘字、爆炸                                                  */
    /* ================================================================ */

    addSpark(x, y, vx, vy, life, size, color, gravity, drag) {
      const p = this.particles.obtain();
      if (!p) return;
      p.type = 0;
      p.x = x; p.y = y; p.vx = vx; p.vy = vy;
      p.gravity = gravity || 0;
      p.drag = drag === undefined ? 0.96 : drag;
      p.life = life; p.maxLife = life;
      p.size = size; p.color = color;
      p.rot = 0; p.vr = 0; p.r0 = 0; p.r1 = 0; p.lineWidth = 1;
    }

    addRing(x, y, life, r0, r1, color, lineWidth) {
      const p = this.particles.obtain();
      if (!p) return;
      p.type = 1;
      p.x = x; p.y = y; p.vx = 0; p.vy = 0; p.gravity = 0; p.drag = 1;
      p.life = life; p.maxLife = life;
      p.size = 0; p.color = color;
      p.rot = 0; p.vr = 0; p.r0 = r0; p.r1 = r1; p.lineWidth = lineWidth || 2;
    }

    addSmoke(x, y, vx, vy, life, size, color) {
      const p = this.particles.obtain();
      if (!p) return;
      p.type = 2;
      p.x = x; p.y = y; p.vx = vx; p.vy = vy;
      p.gravity = -8; p.drag = 0.97;
      p.life = life; p.maxLife = life;
      p.size = size; p.color = color;
      p.rot = 0; p.vr = 0; p.r0 = 0; p.r1 = 0; p.lineWidth = 1;
    }

    addStar(x, y, vx, vy, life, size, color, gravity, drag, rot, vr) {
      const p = this.particles.obtain();
      if (!p) return;
      p.type = 3;
      p.x = x; p.y = y; p.vx = vx; p.vy = vy;
      p.gravity = gravity || 0; p.drag = drag === undefined ? 0.97 : drag;
      p.life = life; p.maxLife = life;
      p.size = size; p.color = color;
      p.rot = rot || 0; p.vr = vr || 0; p.r0 = 0; p.r1 = 0; p.lineWidth = 1;
    }

    spawnFloat(str, x, y, color, size) {
      const f = this.floats.obtain();
      if (!f) return;
      f.x = U.clamp(x, 30, W - 30);
      f.y = y;
      f.vy = -24;
      f.text = str;
      f.color = color || '#ffffff';
      f.frames = 56;
      f.total = 56;
      f.size = size || 10;
      f.style = '';
    }

    _updateParticles() {
      const items = this.particles.items;
      const step = DMY.STEP;
      for (let i = 0; i < this.particles.size; i++) {
        const p = items[i];
        if (!p.active) continue;
        p.life--;
        if (p.life <= 0) {
          this.particles.release(p);
          continue;
        }
        if (p.type === 1) continue;
        p.x += p.vx * step;
        p.y += p.vy * step;
        p.vx *= p.drag;
        p.vy = p.vy * p.drag + p.gravity * step;
        if (p.vr) p.rot += p.vr;
      }
    }

    _updateFloats() {
      const items = this.floats.items;
      const step = DMY.STEP;
      for (let i = 0; i < this.floats.size; i++) {
        const f = items[i];
        if (!f.active) continue;
        f.y += f.vy * step;
        f.frames--;
        if (f.frames <= 0) this.floats.release(f);
      }
    }

    _explodeEnemy(e) {
      const def = e.def;
      const pal = def.palette;
      const big = e.role === 'boss';
      const cx = e.x;
      const cy = U.clamp(e.y, C.ui.hudHeight + 6, H - 6);
      this.audio.play(big ? 'explodeBig' : 'explodeSmall', { gain: big ? 0.9 : 0.75 });
      this.addRing(cx, cy, big ? 28 : 20, big ? 10 : 6, big ? 66 : 38, pal[0], big ? 3 : 2);
      this.addRing(cx, cy, big ? 32 : 24, 4, big ? 48 : 28, pal[1], big ? 2 : 1.5);

      const count = big ? 28 : 16;
      for (let i = 0; i < count; i++) {
        const a = U.rand(0, U.TAU);
        const sp = U.rand(40, big ? 230 : 170);
        const col = i % 4 === 0 ? '#fff3c4' : pal[U.randInt(0, 2)];
        this.addSpark(
          cx + Math.cos(a) * U.rand(2, 8), cy + Math.sin(a) * U.rand(2, 8),
          Math.cos(a) * sp, Math.sin(a) * sp,
          U.randInt(18, 36), U.rand(1.4, big ? 3.4 : 2.8), col,
          U.rand(30, 110), 0.965
        );
      }
      const smokeCount = big ? 9 : 5;
      for (let i = 0; i < smokeCount; i++) {
        const a = U.rand(0, U.TAU);
        const sp = U.rand(10, 50);
        const gray = i % 2 === 0 ? '#5b6494' : '#8d93bd';
        this.addSmoke(cx, cy, Math.cos(a) * sp, Math.sin(a) * sp, U.randInt(22, 36), U.rand(6, big ? 12 : 9), gray);
      }
      const starCount = big ? 4 : 2;
      for (let i = 0; i < starCount; i++) {
        const a = U.rand(0, U.TAU);
        const sp = U.rand(30, 120);
        this.addStar(cx, cy, Math.cos(a) * sp, Math.sin(a) * sp, U.randInt(16, 26), U.rand(2, big ? 4 : 3), pal[0], 40, 0.97, U.rand(0, U.TAU), U.rand(-0.25, 0.25));
      }
      this.shake = Math.max(this.shake, big ? 7 : 2.4);
    }

    _explodePlayer(x, y) {
      const pal = M.player.palette;
      this.audio.play('playerExplode');
      this.addRing(x, y, 30, 10, 88, '#ffffff', 3);
      this.addRing(x, y, 36, 4, 118, pal[1], 2.5);
      this.addRing(x, y, 42, 4, 70, '#ffd166', 2);
      for (let i = 0; i < 38; i++) {
        const a = U.rand(0, U.TAU);
        const sp = U.rand(50, 260);
        const col = i % 5 === 0 ? '#ffe66d' : (i % 3 === 0 ? '#ffffff' : pal[U.randInt(0, 2)]);
        this.addSpark(x, y, Math.cos(a) * sp, Math.sin(a) * sp, U.randInt(20, 48), U.rand(1.5, 3.6), col, U.rand(30, 130), 0.965);
      }
      for (let i = 0; i < 11; i++) {
        const a = U.rand(0, U.TAU);
        const sp = U.rand(10, 62);
        this.addSmoke(x, y, Math.cos(a) * sp, Math.sin(a) * sp, U.randInt(26, 44), U.rand(7, 14), i % 2 === 0 ? '#4e5788' : '#7f89b5');
      }
      for (let i = 0; i < 5; i++) {
        const a = U.rand(0, U.TAU);
        const sp = U.rand(40, 140);
        this.addStar(x, y, Math.cos(a) * sp, Math.sin(a) * sp, U.randInt(20, 32), U.rand(2.5, 4.5), i % 2 ? '#ffd166' : '#9ff3ff', 50, 0.97, U.rand(0, U.TAU), U.rand(-0.3, 0.3));
      }
    }

    /* ================================================================ */
    /* 渲染                                                              */
    /* ================================================================ */

    setRenderScale(scaleX, scaleY) {
      this.renderScaleX = Math.max(0.1, Number(scaleX) || 1);
      this.renderScaleY = Math.max(0.1, Number(scaleY) || this.renderScaleX);
    }

    render() {
      const ctx = this.ctx;
      ctx.setTransform(this.renderScaleX, 0, 0, this.renderScaleY, 0, 0);
      if ('textRendering' in ctx) ctx.textRendering = 'optimizeLegibility';
      ctx.imageSmoothingEnabled = false;
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(this.bgCanvas, 0, 0);
      this._drawStars(ctx);
      this._drawBackgroundFx(ctx);

      if (this.state === STATE.TITLE) {
        this._drawTitle(ctx);
        return;
      }
      if (this.state === STATE.PLAYING) {
        ctx.save();
        if (this.shake > 0) ctx.translate(this.shakeX, this.shakeY);
        this._drawWorld(ctx);
        ctx.restore();
        if (this.screenFlash > 0) {
          ctx.fillStyle = 'rgba(255,248,220,' + (this.screenFlash * 0.62).toFixed(3) + ')';
          ctx.fillRect(0, 0, W, H);
        }
        this._drawBanner(ctx);
        this._drawHUD(ctx);
        this._drawSkillWidget(ctx);
        return;
      }
      if (this.state === STATE.PAUSED) {
        ctx.save();
        if (this.shake > 0) ctx.translate(this.shakeX, this.shakeY);
        this._drawWorld(ctx);
        ctx.restore();
        this._drawHUD(ctx);
        this._drawSkillWidget(ctx);
        this._drawPause(ctx);
        return;
      }
      if (this.state === STATE.GAMEOVER) {
        this._drawGameOver(ctx);
      } else if (this.state === STATE.ENDING) {
        this._drawEnding(ctx);
      }
    }

    _drawWorld(ctx) {
      this._drawCaptureBeams(ctx);
      this._drawEnemies(ctx);
      this._drawRescues(ctx);
      this._drawPlayerBullets(ctx);
      this._drawEnemyBullets(ctx);
      this._drawPlayer(ctx);
      this._drawDualCaptureGhosts(ctx);
      this._drawSlashFx(ctx);
      this._drawSkillWave(ctx);
      this._drawParticles(ctx);
      this._drawFloats(ctx);
    }

    _drawCaptureBeams(ctx) {
      const items = this.enemies.items;
      const cap = C.capture;
      for (let i = 0; i < this.enemies.size; i++) {
        const e = items[i];
        if (!e.active || e.state !== 'capture') continue;
        if (e.capPhase !== 'beam' && e.capPhase !== 'pulling') continue;
        let ext;
        if (e.capPhase === 'pulling') ext = 1;
        else ext = U.clamp(e.t / Math.max(1, cap.beamWarmupFrames), 0, 1);
        if (ext <= 0.01) continue;
        const ox = e.capHoverX;
        const oy = e.capHoverY + 19;
        const yEnd = oy + (H + 24 - oy) * ext;
        const top = cap.beamTopHalf;
        const bot = top + (yEnd - oy) * cap.beamSpread;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const grad = ctx.createLinearGradient(0, oy, 0, yEnd);
        grad.addColorStop(0, 'rgba(159,243,255,0.38)');
        grad.addColorStop(0.45, 'rgba(127,231,255,0.18)');
        grad.addColorStop(1, 'rgba(255,143,163,0.10)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(ox - top, oy);
        ctx.lineTo(ox + top, oy);
        ctx.lineTo(ox + bot, yEnd);
        ctx.lineTo(ox - bot, yEnd);
        ctx.closePath();
        ctx.fill();

        const span = Math.max(1, yEnd - oy);
        for (let k = 0; k < 6; k++) {
          const ph = (this.uiTime * 0.9 + k / 6) % 1;
          const yy = oy + ph * span;
          const hw = top + (yy - oy) * cap.beamSpread;
          ctx.globalAlpha = 0.1 + 0.08 * Math.sin(this.uiTime * 14 + k);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(Math.round(ox - hw), Math.round(yy), Math.round(hw * 2), 2);
        }
        ctx.globalAlpha = 1;
        ctx.strokeStyle = 'rgba(159,243,255,0.82)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(ox - top, oy);
        ctx.lineTo(ox - bot, yEnd);
        ctx.moveTo(ox + top, oy);
        ctx.lineTo(ox + bot, yEnd);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,143,163,0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(ox - top * 0.4, oy);
        ctx.lineTo(ox - bot * 0.5, yEnd);
        ctx.moveTo(ox + top * 0.4, oy);
        ctx.lineTo(ox + bot * 0.5, yEnd);
        ctx.stroke();
        ctx.fillStyle = 'rgba(159,243,255,0.6)';
        ctx.fillRect(Math.round(ox - top), Math.round(oy - 2), Math.round(top * 2), 3);
        ctx.restore();
      }
    }

    _drawEnemies(ctx) {
      const items = this.enemies.items;
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < this.enemies.size; i++) {
          const e = items[i];
          if (!e.active) continue;
          const isFormation = e.state === 'formation';
          if ((pass === 0) !== isFormation) continue;

          const def = e.def;
          const scale = Math.max(1, Number(def.scale) || 1);
          const glowScale = Math.max(1, Number(def.glowScale) || scale);
          const glow = this.assets.glowImg(e.type);
          if (glow) {
            ctx.globalAlpha = isFormation ? 0.42 : 0.62;
            if (glowScale > 1) {
              ctx.drawImage(glow, Math.round(e.x - 32 * glowScale), Math.round(e.y - 32 * glowScale), 64 * glowScale, 64 * glowScale);
            } else {
              ctx.drawImage(glow, Math.round(e.x - 32), Math.round(e.y - 32));
            }
            ctx.globalAlpha = 1;
          }

          const sprKey = def.sprite;
          let img = this.assets.img(sprKey);
          if (!img) continue;
          const blinkingSplitter = e.splitter &&
            (e.state === 'formation' || e.state === 'enter') &&
            (Math.floor(this.waveClock / 3) & 1) === 0;
          if ((e.hitFlash > 0 && (e.hitFlash & 2) !== 0) || blinkingSplitter) {
            const fl = this.assets.flashImg(sprKey);
            if (fl) img = fl;
          }
          const w = img.width * scale;
          const h = img.height * scale;
          /* 双机被俘演出期间先画旋转上升的“幽灵自机”，不立刻把被俘机贴到 Boss 身上 */
          const captive = e.captive && e.role === 'boss' && !e.dualPull;
          const prisoner = captive ? this.assets.img(M.player.sprite) : null;

          if (Math.abs(e.angle) > 0.012) {
            ctx.save();
            ctx.translate(e.x, e.y);
            ctx.rotate(e.angle);
            ctx.drawImage(img, -Math.round(w / 2), -Math.round(h / 2), w, h);
            if (prisoner) {
              ctx.drawImage(prisoner, -Math.round(prisoner.width / 2), -34 - Math.round(prisoner.height / 2));
            }
            ctx.restore();
          } else {
            ctx.drawImage(img, Math.round(e.x - w / 2), Math.round(e.y - h / 2), w, h);
            if (prisoner) {
              ctx.drawImage(prisoner, Math.round(e.x - prisoner.width / 2), Math.round(e.y - 34 - prisoner.height / 2));
            }
          }

          /* 闪动分裂候选：快速白色闪烁 + 金色星标 + 分裂倒计时环 */
          if (e.splitter && (e.state === 'formation' || e.state === 'enter')) {
            const tw = 0.5 + 0.5 * Math.sin(this.uiTime * 16 + e.col);
            pixelSpark(ctx, Math.round(e.x), Math.round(e.y - 24), 3, '#ffe66d', 0.45 + 0.5 * tw);
            if (e.state === 'formation' && e.splitterTimer > 0 && e.splitterPrepTotal > 0) {
              const frac = U.clamp(e.splitterTimer / e.splitterPrepTotal, 0, 1);
              const cx = Math.round(e.x);
              const cy = Math.round(e.y);
              const rr = 15 + Math.round(frac * 5);
              ctx.save();
              ctx.lineWidth = 2;
              ctx.strokeStyle = '#5ff0cf';
              ctx.globalAlpha = 0.72;
              ctx.beginPath();
              ctx.arc(cx, cy, rr, -Math.PI / 2, -Math.PI / 2 + U.TAU * frac);
              ctx.stroke();
              ctx.globalAlpha = 0.2;
              ctx.beginPath();
              ctx.arc(cx, cy, rr, 0, U.TAU);
              ctx.stroke();
              ctx.restore();
            }
          }

          if (e.role === 'boss') this._drawBossHealthBar(ctx, e);

        }
      }
    }

    /* Boss 血量条：恢复原始 Boss 素材后，用头顶小血条取代原圆点/菱形标记。
     * 满血为金色，只剩 1 血时变橙红并轻微闪烁；boss 有 2 血时分段显示。
     * 1.5.0 起血条本体由 5px 减薄到 3px（含 1px 深色外框共 5px），整条中心保持原位。 */
    _drawBossHealthBar(ctx, e) {
      if (!e || e.role !== 'boss') return;
      const maxHp = Math.max(1, Math.round(e.maxHp || 1));
      const hp = U.clamp(Number(e.hp) || 0, 0, maxHp);
      const w = Math.max(24, Math.floor(Number(e.def && e.def.bossBarWidth) || 24));
      const h = 3;
      const x = Math.round(e.x - w / 2);
      const barOffset = e.def && Number.isFinite(Number(e.def.bossBarOffsetY))
        ? Number(e.def.bossBarOffsetY)
        : (e.captive && !e.dualPull ? 59 : 24);
      const y = Math.round(e.y - barOffset);
      const ratio = hp / maxHp;
      const low = ratio <= 0.5;
      ctx.save();
      /* 深色外框（上下各 1px）与底槽 */
      ctx.fillStyle = 'rgba(4,8,24,0.9)';
      ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
      ctx.fillStyle = '#2a1530';
      ctx.fillRect(x, y, w, h);
      /* 当前血量 */
      const fillW = Math.round(w * ratio);
      if (fillW > 0) {
        ctx.globalAlpha = low ? 0.74 + 0.26 * (0.5 + 0.5 * Math.sin(this.uiTime * 12 + e.col)) : 1;
        ctx.fillStyle = low ? '#ff8f6b' : '#ffd166';
        ctx.fillRect(x, y, fillW, h);
        ctx.globalAlpha = 1;
        ctx.fillStyle = low ? '#ffd9c7' : '#fff2b0';
        ctx.fillRect(x, y, fillW, 1);
      }
      /* 分隔线：普通 2 血 Boss 每 1 血一条；60 血小恶魔最终 Boss 改为 10 等分刻度，
         避免大量 1px 竖线把整条血条涂黑。 */
      ctx.fillStyle = 'rgba(4,8,24,0.86)';
      const segments = maxHp <= 10 ? maxHp : 10;
      for (let i = 1; i < segments; i++) {
        ctx.fillRect(Math.round(x + (w * i) / segments), y, 1, h);
      }
      ctx.restore();
    }

    _drawRescues(ctx) {
      const items = this.rescues.items;
      const img = this.assets.img(M.player.sprite);
      const glow = this.assets.glowImg('player');
      if (!img) return;
      for (let i = 0; i < this.rescues.size; i++) {
        const r = items[i];
        if (!r.active) continue;
        const px = Math.round(r.x);
        const bob = Math.round(Math.sin(r.bobT * 5) * 1.3);
        const py = Math.round(r.y + bob);
        if (glow) {
          ctx.globalAlpha = 0.68;
          ctx.drawImage(glow, px - 32, py - 32);
          ctx.globalAlpha = 1;
        }
        /* 小尾焰 */
        const flick = Math.floor(this.clock / 3) % 3;
        const fl = 4 + flick * 2;
        ctx.fillStyle = '#3b8cff';
        ctx.fillRect(px - 6, py + 23, 4, fl);
        ctx.fillRect(px + 2, py + 23, 4, fl);
        ctx.fillStyle = '#fff7d6';
        ctx.fillRect(px - 1, py + 23, 2, fl + 1);
        ctx.drawImage(img, px - Math.round(img.width / 2), py - Math.round(img.height / 2));
        pixelSpark(ctx, px, py - 30, 3, '#9ff3ff', 0.45 + 0.35 * Math.sin(this.uiTime * 12 + i));
      }
    }

    _drawPlayerBullets(ctx) {
      const pools = [this.playerBullets, this.spreadBullets];
      for (let pi = 0; pi < pools.length; pi++) {
        const pool = pools[pi];
        const items = pool.items;
        for (let i = 0; i < pool.size; i++) {
          const b = items[i];
          if (!b.active) continue;
          const x = Math.round(b.x);
          const y = Math.round(b.y);
          if (b.kind === 1) {
      /* L 散弹：金色扇面弹，带青色光尖 */
            ctx.fillStyle = 'rgba(255,209,102,0.24)';
            ctx.fillRect(x - 4, y - 4, 8, 11);
            ctx.fillStyle = '#ffd166';
            ctx.fillRect(x - 2, y - 4, 4, 8);
            ctx.fillStyle = '#fff7d6';
            ctx.fillRect(x - 1, y - 4, 2, 7);
            ctx.fillStyle = '#9ff3ff';
            ctx.fillRect(x - 2, y - 6, 4, 2);
            continue;
          }
          ctx.fillStyle = 'rgba(255,123,213,0.28)';
          ctx.fillRect(x - 3, y - 3, 6, 13);
          ctx.fillStyle = '#ff7bd5';
          ctx.fillRect(x - 2, y - 5, 4, 10);
          ctx.fillStyle = '#fff7d6';
          ctx.fillRect(x - 1, y - 5, 2, 7);
          ctx.fillStyle = '#9ff3ff';
          ctx.fillRect(x - 1, y - 8, 2, 4);
        }
      }
    }

    _drawEnemyBullets(ctx) {
      const items = this.enemyBullets.items;
      const t = this.uiTime;
      for (let i = 0; i < this.enemyBullets.size; i++) {
        const b = items[i];
        if (!b.active) continue;
        const x = Math.round(b.x);
        const y = Math.round(b.y);
        const pulse = Math.sin(t * 22 + b.__index * 1.7) > 0;
        if (b.mode === 1) {
          /* 2.0 硬核模式：圆形轨迹弹画成旋转的小圆环 */
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(t * 5 + b.__index);
          ctx.strokeStyle = pulse ? '#ff9fc8' : '#9ff3ff';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(0, 0, 5.5, 0.2, Math.PI * 1.35);
          ctx.stroke();
          ctx.globalAlpha = 0.35;
          ctx.beginPath();
          ctx.arc(0, 0, 8, 0, U.TAU);
          ctx.stroke();
          ctx.restore();
          ctx.fillStyle = '#fff6d8';
          ctx.fillRect(x - 1, y - 1, 2, 2);
          continue;
        }
        ctx.fillStyle = 'rgba(255,77,109,0.28)';
        ctx.fillRect(x - 1, y - 8, 2, 4);
        ctx.fillStyle = '#23040e';
        ctx.fillRect(x - 3, y - 1, 7, 3);
        ctx.fillRect(x - 1, y - 3, 3, 7);
        ctx.fillStyle = '#ff4d6d';
        ctx.fillRect(x - 2, y - 2, 4, 4);
        ctx.fillRect(x - 1, y - 3, 2, 6);
        ctx.fillRect(x - 3, y - 1, 6, 2);
        ctx.fillStyle = pulse ? '#fff3b0' : '#ffd166';
        ctx.fillRect(x - 1, y - 1, 2, 2);
      }
    }

    _drawPlayer(ctx) {
      const p = this.player;
      if (!p.alive) return;
      if (p.pulling) {
        /* 被光束吸住：旋转着被拉向 Boss */
        const spin = p.pullT * 0.3 * (p.pullSide || 1);
        this._drawPlayerShip(ctx, p.x, p.y, M.player.sprite, spin, false, true, false, false, false);
        return;
      }
      const isInv = p.invincible > 0 || this.debugInvincible || this.runInvincible;
      const bob = Math.round(Math.sin(p.bobT * 3.4) * 1.2);
      const py = Math.round(p.y + bob);
      const blink = !(isInv && p.invincible > 0) || Math.floor((p.invincible % 24) / 6) !== 1;
      const key = M.player.sprite;
      const shipXs = this._playerShipXs(p);
      for (let i = 0; i < shipXs.length; i++) {
        this._drawPlayerShip(ctx, shipXs[i], py, key, p.tilt * (i === 0 ? 1 : 0.9), isInv, blink, true, true, p.shootFlash > 0);
      }
      if (this.shieldTimer > 0) this._drawAbilityShield(ctx, p.x, py);
      if (p.eatTimer > 0) {
        for (let i = 0; i < shipXs.length; i++) this._drawEatPerformance(ctx, shipXs[i], py, p);
      }
      if (p.slashCooldown > 0) {
        for (let i = 0; i < shipXs.length; i++) this._drawSlashCooldownClock(ctx, p, py, shipXs[i]);
      }
    }

    /* 2.0：双机被光束吸走其中一台时的旋转牵引残影（纯视觉；实际剩余自机已可操作）。 */
    _drawDualCaptureGhosts(ctx) {
      const items = this.enemies.items;
      for (let i = 0; i < this.enemies.size; i++) {
        const e = items[i];
        if (!e.active || !e.dualPull) continue;
        const d = e.dualPull;
        const u = U.clamp(d.t / Math.max(1, d.frames), 0, 1);
        const k = U.smoothstep(u);
        const gx = d.sx + (d.tx - d.sx) * k;
        const gy = d.sy + (d.ty - d.sy) * k;
        const spin = d.t * 0.3 * (d.side || 1);
        this._drawPlayerShip(ctx, gx, gy, M.player.sprite, spin, false, true, false, false, false);
      }
    }

    _drawAbilityShield(ctx, x, y) {
      const p = this.player;
      const t = this.uiTime;
      const low = this.shieldTimer <= 45;
      const blink = low && (Math.floor(t * 18) % 2 === 0);
      const shipXs = this._playerShipXs(p);
      const cx = (Math.min.apply(null, shipXs) + Math.max.apply(null, shipXs)) / 2;
      const r = shipXs.length <= 1 ? 28 : 30 + C.dual.gap * (shipXs.length - 1) / 2;
      const alpha = blink ? 0.35 : 0.76 + 0.14 * Math.sin(t * 7);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(cx, y - 2, r * 0.25, cx, y, r);
      g.addColorStop(0, 'rgba(120,230,255,0)');
      g.addColorStop(0.68, 'rgba(90,200,255,0.06)');
      g.addColorStop(0.9, 'rgba(127,231,255,0.18)');
      g.addColorStop(1, 'rgba(127,231,255,0)');
      ctx.globalAlpha = alpha;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, y, r, 0, U.TAU);
      ctx.fill();
      ctx.strokeStyle = '#7fe7ff';
      ctx.lineWidth = 2.5;
      ctx.globalAlpha = alpha * 0.75;
      ctx.beginPath();
      ctx.arc(cx, y, r, 0, U.TAU);
      ctx.stroke();
      ctx.strokeStyle = '#ffe66d';
      ctx.lineWidth = 1.6;
      ctx.globalAlpha = alpha;
      for (let k = 0; k < 3; k++) {
        const a0 = t * (0.8 + k * 0.25) + k * 2.1;
        ctx.beginPath();
        ctx.arc(cx, y, r - 4, a0, a0 + 0.85);
        ctx.stroke();
      }
      for (let k = 0; k < 4; k++) {
        const a = t * 1.6 + k * Math.PI / 2;
        const nx = Math.round(cx + Math.cos(a) * (r - 2));
        const ny = Math.round(y + Math.sin(a) * (r - 2));
        ctx.fillStyle = k % 2 ? '#fff7d6' : '#bff6ff';
        ctx.fillRect(nx - 1, ny - 1, 2, 2);
      }
      ctx.restore();
    }

    /* 斩击冷却时挂在自机身上的小时钟：外圈剩余时间弧 + 指针，无冷却时不绘制 */
    _drawSlashCooldownClock(ctx, p, py, xOverride) {
      if (!p || !p.alive || p.slashCooldown <= 0) return;
      const total = this.slashCooldownFrames();
      const frac = U.clamp(p.slashCooldown / total, 0, 1);
      const cx = Math.round(Number.isFinite(xOverride) ? xOverride : p.x);
      const cy = Math.round(py) + 1;
      const r = 8;
      ctx.save();
      /* 深色表盘与青色边框 */
      ctx.fillStyle = 'rgba(3,8,24,0.78)';
      ctx.beginPath();
      ctx.arc(cx, cy, r + 1.5, 0, U.TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(14,38,96,0.95)';
      ctx.beginPath();
      ctx.arc(cx, cy, r - 0.5, 0, U.TAU);
      ctx.fill();
      ctx.strokeStyle = '#8fe9ff';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, U.TAU);
      ctx.stroke();
      /* 金色剩余冷却弧：从顶部顺时针缩短 */
      ctx.strokeStyle = '#ffe66d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, r - 2.2, -Math.PI / 2, -Math.PI / 2 + U.TAU * frac);
      ctx.stroke();
      /* 12 / 3 / 6 / 9 点刻度 */
      ctx.strokeStyle = 'rgba(210,247,255,0.92)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2;
        ctx.beginPath();
        ctx.moveTo(
          Math.round(cx + Math.cos(a) * (r - 4.3)),
          Math.round(cy + Math.sin(a) * (r - 4.3))
        );
        ctx.lineTo(
          Math.round(cx + Math.cos(a) * (r - 2.1)),
          Math.round(cy + Math.sin(a) * (r - 2.1))
        );
        ctx.stroke();
      }
      /* 指针随冷却结束而转完一圈；另加一根短时针，让图标一眼就能认出是时钟 */
      const sweep = U.TAU * (1 - frac);
      ctx.strokeStyle = '#fff7d6';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(
        Math.round(cx + Math.cos(-Math.PI / 2 + sweep) * (r - 3.5)),
        Math.round(cy + Math.sin(-Math.PI / 2 + sweep) * (r - 3.5))
      );
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(
        Math.round(cx + Math.cos(-Math.PI / 2 + sweep * 0.34 + 2.1) * 3.6),
        Math.round(cy + Math.sin(-Math.PI / 2 + sweep * 0.34 + 2.1) * 3.6)
      );
      ctx.stroke();
      ctx.fillStyle = '#ffe66d';
      ctx.fillRect(cx - 1, cy - 1, 3, 3);
      ctx.restore();
    }

    /* O 键吃饭表演：自机前下方的大米饭碗 + 上下夹饭的筷子 + 热气。
     * 纯视觉动画；锁移动/散弹充能/冷却都由 tryActivateEat 与 _updatePlayer 控制。 */
    _drawEatPerformance(ctx, x, y, p) {
      if (!p || p.eatTimer <= 0) return;
      const total = Math.max(1, p.eatTotal || Math.floor(C.eat.durationFrames));
      const u = U.clamp((total - p.eatTimer) / total, 0, 1);
      const px = Math.round(x);
      const py = Math.round(y);
      const dip = 0.5 + 0.5 * Math.sin(u * Math.PI * 8);
      const wobble = Math.sin(u * Math.PI * 6);
      const bowlX = px;
      const bowlY = py + 15;
      ctx.save();
      ctx.translate(bowlX, bowlY);
      ctx.rotate(wobble * 0.045);

      /* 碗底投影 */
      ctx.fillStyle = 'rgba(3,8,24,0.45)';
      ctx.beginPath();
      ctx.ellipse(0, 9, 16, 4, 0, 0, U.TAU);
      ctx.fill();

      /* 热气 */
      ctx.strokeStyle = 'rgba(255,250,230,0.7)';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 3; i++) {
        const sx = -8 + i * 8;
        const sw = Math.sin(u * Math.PI * 6 + i * 1.7) * 2.4;
        ctx.beginPath();
        ctx.moveTo(sx, -10);
        ctx.quadraticCurveTo(sx + sw, -15, sx - sw * 0.7, -21);
        ctx.stroke();
      }

      /* 蓝碗 + 白瓷碗沿 */
      ctx.beginPath();
      ctx.moveTo(-15, -1);
      ctx.quadraticCurveTo(-13, 11, 0, 13);
      ctx.quadraticCurveTo(13, 11, 15, -1);
      ctx.closePath();
      ctx.fillStyle = '#1d55c9';
      ctx.fill();
      ctx.strokeStyle = '#8fe9ff';
      ctx.lineWidth = 1;
      ctx.stroke();

      /* 冒尖的大米饭 */
      ctx.beginPath();
      ctx.moveTo(-11, -2);
      ctx.quadraticCurveTo(-10, -8, 0, -10);
      ctx.quadraticCurveTo(10, -8, 11, -2);
      ctx.closePath();
      ctx.fillStyle = '#fffdf4';
      ctx.fill();
      ctx.strokeStyle = 'rgba(164,188,224,0.85)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.fillStyle = '#e8ddb8';
      const grains = [[-7, -4], [-2, -7], [3, -4], [7, -6], [-4, -6], [1, -5]];
      for (let i = 0; i < grains.length; i++) {
        ctx.fillRect(grains[i][0], grains[i][1], 1.5, 1.5);
      }
      /* 碗沿 */
      ctx.strokeStyle = 'rgba(210,248,255,0.92)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(0, -1.5, 14.5, 3.8, 0, 0, U.TAU);
      ctx.stroke();
      /* 碗上的蓝色条纹 */
      ctx.strokeStyle = 'rgba(143,233,255,0.55)';
      ctx.beginPath();
      ctx.moveTo(-9, 5);
      ctx.quadraticCurveTo(0, 9, 9, 5);
      ctx.stroke();

      /* 筷子：从右侧伸出，随着表演节奏把一小团米饭送到嘴边 */
      const tipX = 1 - dip * 5;
      const tipY = -6 - dip * 10;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#f0d093';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(24, -23);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();
      ctx.strokeStyle = '#d9ad6b';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(27, -21);
      ctx.lineTo(tipX + 2.2, tipY + 1.4);
      ctx.stroke();
      if (dip > 0.5) {
        ctx.fillStyle = '#fffdf4';
        ctx.beginPath();
        ctx.ellipse(tipX, tipY, 2.2, 1.5, -0.5, 0, U.TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    _drawPlayerShip(ctx, cx, cy, key, angle, isInv, blink, drawFlames, drawShield, drawMuzzle) {
      const px = Math.round(cx);
      const py = Math.round(cy);
      const glow = this.assets.glowImg('player');
      if (glow) {
        ctx.globalAlpha = isInv ? 0.85 : 0.6;
        ctx.drawImage(glow, px - 32, py - 32);
        ctx.globalAlpha = 1;
      }

      if (drawFlames) {
        /* 尾焰 */
        const flick = Math.floor(this.clock / 3) % 3;
        const flameLen = 5 + flick * 2;
        ctx.fillStyle = 'rgba(70,170,255,0.35)';
        ctx.fillRect(px - 7, py + 23, 14, 2);
        ctx.fillStyle = '#3b8cff';
        ctx.fillRect(px - 6, py + 23, 4, flameLen);
        ctx.fillRect(px + 2, py + 23, 4, flameLen);
        ctx.fillStyle = '#9ff3ff';
        ctx.fillRect(px - 5, py + 23, 2, flameLen - 2);
        ctx.fillRect(px + 3, py + 23, 2, flameLen - 2);
        ctx.fillStyle = '#fff7d6';
        ctx.fillRect(px - 1, py + 23, 2, flameLen + 1);
      }

      const img = this.assets.img(key);
      if (!img) return;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(angle || 0);
      if (!blink) ctx.globalAlpha = 0.5;
      ctx.drawImage(img, -Math.round(img.width / 2), -Math.round(img.height / 2));
      ctx.restore();
      ctx.globalAlpha = 1;

      if (drawMuzzle) {
        pixelSpark(ctx, px, py - 30, 4, '#9ff3ff', 0.9);
        pixelSpark(ctx, px, py - 30, 2, '#ffffff', 1);
      }

      if (drawShield && isInv) {
        const sr = 25;
        ctx.save();
        ctx.globalAlpha = 0.55 + 0.25 * Math.sin(this.uiTime * 12);
        ctx.strokeStyle = '#7fe7ff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px, py, sr, 0, U.TAU);
        ctx.stroke();
        ctx.globalAlpha = 0.45;
        ctx.strokeStyle = '#ffe66d';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(px, py, sr + 3, this.uiTime * 2.6, this.uiTime * 2.6 + Math.PI * 0.65);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(px, py, sr + 3, this.uiTime * 2.6 + Math.PI, this.uiTime * 2.6 + Math.PI * 1.65);
        ctx.stroke();
        ctx.restore();
      }
    }

    _drawSlashFx(ctx) {
      if (this.slashFxT <= 0) return;
      const cfg = C.slash;
      const total = Math.max(1, this.slashFxTotal);
      const prog = U.clamp(1 - this.slashFxT / total, 0, 1);
      const radius = Math.max(24, Number(cfg.radius) || 96);
      const trailArc = U.clamp(Number(cfg.trailArc) || 1.65, 0.3, U.TAU);
      const lead = -Math.PI / 2 + prog * U.TAU;
      const fade = Math.max(0, 1 - prog * 0.82);
      const origins = (this.slashFxOrigins && this.slashFxOrigins.length)
        ? this.slashFxOrigins
        : [{ x: this.slashFxX, y: this.slashFxY }];
      ctx.save();
      for (let o = 0; o < origins.length; o++) {
        this._drawSlashArc(ctx, origins[o].x, origins[o].y, lead, radius, fade, trailArc);
      }
      ctx.restore();
    }

    /* 2.0：半透明高速圆形斩击轨迹弧光（360° 旋转一圈，不再是扇形/光剑）。 */
    _drawSlashArc(ctx, cx, cy, lead, radius, alpha, trailArc) {
      const fade = Math.max(0, alpha);
      const a0 = lead - trailArc;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      /* 外层宽拖尾 */
      ctx.globalAlpha = fade * 0.20;
      ctx.strokeStyle = '#2b8cff';
      ctx.lineWidth = 19;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 0.97, a0, lead);
      ctx.stroke();
      /* 中层青蓝拖尾 */
      ctx.globalAlpha = fade * 0.40;
      ctx.strokeStyle = '#66e6ff';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 0.985, a0 + trailArc * 0.16, lead);
      ctx.stroke();
      /* 最前沿的细亮弧 */
      ctx.globalAlpha = fade * 0.88;
      ctx.strokeStyle = '#efffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, Math.max(a0, lead - 0.36), lead);
      ctx.stroke();
      /* 内侧速度残影 */
      ctx.globalAlpha = fade * 0.16;
      ctx.strokeStyle = '#8ff3ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 0.83, a0 + trailArc * 0.28, lead - 0.10);
      ctx.stroke();
      ctx.restore();
    }

    _drawSkillWave(ctx) {
      if (!this.skillActive) return;
      const p = Math.max(0, 1 - this.skillT / Math.max(1, C.skill.ringFrames));
      const r = this.skillRadius;
      const ox = this.skillOriginX;
      const oy = this.skillOriginY;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.25 + p * 0.7;
      ctx.strokeStyle = '#ffe66d';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(ox, oy, Math.max(1, r), 0, U.TAU);
      ctx.stroke();
      ctx.globalAlpha = 0.18 + p * 0.5;
      ctx.strokeStyle = '#7fe7ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ox, oy, Math.max(1, r * 0.8), 0, U.TAU);
      ctx.stroke();
      ctx.globalAlpha = 0.2 + p * 0.5;
      ctx.strokeStyle = '#ff9de2';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(ox, oy, Math.max(1, r * 0.6), 0, U.TAU);
      ctx.stroke();
      ctx.restore();
      for (let i = 0; i < 12; i++) {
        const a = i * (U.TAU / 12) + this.skillT * 0.12;
        pixelSpark(ctx, Math.round(ox + Math.cos(a) * r), Math.round(oy + Math.sin(a) * r), 3, i % 2 ? '#fff3c4' : '#9ff3ff', 0.35 + p * 0.6);
      }
    }

    _drawParticles(ctx) {
      const items = this.particles.items;
      for (let i = 0; i < this.particles.size; i++) {
        const p = items[i];
        if (!p.active) continue;
        const k = p.life / p.maxLife;
        if (p.type === 0) {
          const s = Math.max(1, Math.round(p.size));
          ctx.globalAlpha = Math.min(1, k * 1.35);
          ctx.fillStyle = p.color;
          ctx.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), s, s);
        } else if (p.type === 1) {
          const rr = p.r0 + (p.r1 - p.r0) * U.easeOutCubic(1 - k);
          ctx.globalAlpha = Math.min(1, k * 1.2);
          ctx.strokeStyle = p.color;
          ctx.lineWidth = p.lineWidth;
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(1, rr), 0, U.TAU);
          ctx.stroke();
        } else if (p.type === 2) {
          const sz = Math.max(2, Math.round(p.size * (1.2 - k * 0.5)));
          ctx.globalAlpha = Math.min(0.5, k * 0.6);
          ctx.fillStyle = p.color;
          ctx.fillRect(Math.round(p.x - sz / 2), Math.round(p.y - sz / 2), sz, sz);
        } else if (p.type === 3) {
          const s = Math.max(1, Math.round(p.size));
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.globalAlpha = Math.min(1, k * 1.5);
          ctx.fillStyle = p.color;
          ctx.fillRect(-s, -1, s * 2 + 1, 2);
          ctx.fillRect(-1, -s, 2, s * 2 + 1);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(-1, -1, 2, 2);
          ctx.restore();
        }
      }
      ctx.globalAlpha = 1;
    }

    _drawFloats(ctx) {
      const items = this.floats.items;
      for (let i = 0; i < this.floats.size; i++) {
        const f = items[i];
        if (!f.active) continue;
        const k = f.frames / f.total;
        const alpha = Math.min(1, k * 2.4);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = U.font(f.size, 800);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(6,9,26,0.92)';
        ctx.strokeText(f.text, Math.round(f.x), Math.round(f.y));
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, Math.round(f.x), Math.round(f.y));
        ctx.restore();
      }
    }

    _drawBanner(ctx) {
      if (this.bannerFrames <= 0 || !this.bannerMain) return;
      const elapsed = this.bannerTotal - this.bannerFrames;
      const aIn = U.clamp(elapsed / 8, 0, 1);
      const aOut = U.clamp(this.bannerFrames / 14, 0, 1);
      const alpha = Math.min(aIn, aOut);
      if (alpha <= 0.01) return;
      const top = 280 - Math.round((1 - aIn) * 8);
      const h = 72;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(4,7,22,0.78)';
      ctx.fillRect(0, top, W, h);
      ctx.fillStyle = this.bannerTone;
      ctx.globalAlpha = alpha * 0.8;
      ctx.fillRect(0, top, W, 1);
      ctx.fillRect(0, top + h - 1, W, 1);
      ctx.globalAlpha = alpha * 0.35;
      ctx.fillRect(0, top + 3, W, 1);
      ctx.fillRect(0, top + h - 4, W, 1);
      ctx.globalAlpha = alpha;

      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.lineJoin = 'round';
      ctx.font = U.font(28, 900);
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#10092e';
      ctx.strokeText(this.bannerMain, W / 2, top + 35);
      ctx.fillStyle = this.bannerTone;
      ctx.fillText(this.bannerMain, W / 2, top + 35);

      ctx.font = U.font(11.5, 700);
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(10,8,32,0.92)';
      ctx.strokeText(this.bannerSub, W / 2, top + 57);
      ctx.fillStyle = '#e9f1ff';
      ctx.fillText(this.bannerSub, W / 2, top + 57);

      /* 两侧像素菱形装饰 */
      const py = top + 29;
      for (const sx of [26, W - 26]) {
        pixelSpark(ctx, sx, py, 5, this.bannerTone, 0.9);
      }
      ctx.restore();
      ctx.textAlign = 'left';
      ctx.globalAlpha = 1;
    }

    _drawHUD(ctx) {
      const hud = C.ui.hudHeight;
      ctx.fillStyle = 'rgba(5,8,24,0.88)';
      ctx.fillRect(0, 0, W, hud);
      ctx.fillStyle = 'rgba(22,34,86,0.45)';
      ctx.fillRect(0, 0, W, 20);
      hLine(ctx, 0, W, hud - 2, '#22356f', 1);
      hLine(ctx, 0, W, hud - 1, 'rgba(124,164,255,0.55)', 1);
      hLine(ctx, 0, W, 0, 'rgba(90,120,220,0.35)', 1);

      const labelColor = '#b2c3ee';
      const newBest = this.score > this.runStartBest && this.score > 0;

      text(ctx, '分数', 8, 17, 10, labelColor, { weight: 700 });
      text(ctx, U.pad(this.score, 6), 8, 40, 17, '#fff6d8', { weight: 800, mono: true, stroke: '#0a0c22', strokeW: 2 });

      const nextLife = this._nextLifeScoreThreshold();
      if (nextLife > 0) {
        text(ctx, '下个奖命 ' + nextLife, 8, 53, 9.5, '#ffe391', { weight: 700 });
      }

      text(ctx, '最高分', 100, 17, 10, labelColor, { weight: 700 });
      text(ctx, U.pad(this.highScore, 6), 100, 40, 17, newBest ? '#ffe66d' : '#8fe9ff', { weight: 800, mono: true, stroke: '#0a0c22', strokeW: 2 });

      if (this.isBonus) {
        text(ctx, '奖励关', 194, 17, 10, '#ffe66d', { weight: 700 });
        text(ctx, '★' + U.pad(this.wave, 2), 194, 40, 17, '#ffe66d', { weight: 800, mono: true, stroke: '#0a0c22', strokeW: 2 });
      } else if (this.isFinalStage) {
        text(ctx, '最终关', 194, 17, 10, '#ffb0c0', { weight: 800 });
        text(ctx, U.pad(this.wave, 2), 194, 40, 17, '#ff9fb6', { weight: 800, mono: true, stroke: '#0a0c22', strokeW: 2 });
      } else {
        text(ctx, '波次', 194, 17, 10, labelColor, { weight: 700 });
        text(ctx, U.pad(this.wave, 2), 194, 40, 17, '#ffd166', { weight: 800, mono: true, stroke: '#0a0c22', strokeW: 2 });
      }

      text(ctx, '残机', 284, 17, 10, labelColor, { weight: 700 });
      const mini = this.assets.img(M.player.miniSprite);
      if (mini) ctx.drawImage(mini, 258, 24);
      text(ctx, '×' + this.lives, 284, 40, 17, '#ffffff', { weight: 800, stroke: '#0a0c22', strokeW: 2 });

      if (this.hardcore) {
        text(ctx, '硬核模式', 352, 17, 9.5, '#ff7d9c', { weight: 800, align: 'right' });
      }
      if (this.runInvincible) {
        text(ctx, '隐藏无敌', 352, 53, 9.5, '#ffe391', { weight: 800, align: 'right' });
      } else if (this.isFinalStage && !this.isBonus && this.finalRush) {
        const pendingInitial = Math.max(0, this.entries.length - this.entryCursor);
        const pendingReinforcements = Math.max(0, this.finalRush.targetReinforcements - this.finalRush.reinforcementsSpawned);
        const remaining = Math.max(0, this.enemies.activeCount + pendingInitial + pendingReinforcements);
        text(ctx, '剩余敌军 ' + remaining, 352, 53, 9.5, '#ff9fb6', { weight: 700, align: 'right' });
      }
    }

    _drawSkillWidget(ctx) {
      const p = this.player;
      const y = 609;
      const h = 27;
      const t = this.uiTime;
      const gap = 4;
      const padX = 4;
      const barY = y + 17;
      const barH = 5;

      /* U：蜜糖风暴 */
      const energy = U.clamp(p.energy / 100, 0, 1);
      const ready = p.energy >= 100;
      const x = 4;
      const w = 120;
      panelBox(ctx, x, y, w, h, 'rgba(5,9,28,0.86)', ready ? '#ffd166' : '#2a3d7e', null, 3);
      text(ctx, 'U  蜜糖风暴', x + 6, y + 11, 10, ready ? '#ffe66d' : '#a8b9e8', { weight: 700 });
      if (ready) {
        const blink = 0.55 + 0.45 * Math.sin(this.uiTime * 10);
        ctx.save();
        ctx.globalAlpha = blink;
        text(ctx, 'READY!', x + w - 6, y + 11, 9, '#ffffff', { weight: 800, align: 'right', mono: true });
        ctx.restore();
      }
      const bx = x + 6;
      const bw = w - 12;
      ctx.fillStyle = '#0b1433';
      ctx.fillRect(bx, barY, bw, barH);
      ctx.fillStyle = ready ? (Math.sin(this.uiTime * 10) > 0 ? '#ffe66d' : '#ffb347') : '#59d7ff';
      ctx.fillRect(bx, barY, Math.round(bw * energy), barH);
      if (!ready && energy > 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.fillRect(bx + Math.round(bw * energy) - 1, barY, 1, barH);
      }

      /* L：散弹（独立充能，最多储存 10 发；数量直接显示在能量条上） */
      const info = this.spreadInfo();
      const spreadReady = info.charges > 0;
      const ox = x + w + gap;
      const ow = 116;
      panelBox(ctx, ox, y, ow, h, 'rgba(5,9,28,0.86)', spreadReady ? '#59d7ff' : '#2a3d7e', null, 3);
      text(ctx, 'L  散弹', ox + 6, y + 11, 10, spreadReady ? '#9ff3ff' : '#a8b9e8', { weight: 700 });
      const countText = '×' + info.charges + '/' + info.maxStored;
      text(ctx, countText, ox + ow - 6, y + 11, 10, info.charges >= info.maxStored ? '#ffe66d' : (spreadReady ? '#ffffff' : '#93a4ca'), { weight: 800, align: 'right' });
      const obx = ox + 6;
      const obw = ow - 12;
      ctx.fillStyle = '#0b1433';
      ctx.fillRect(obx, barY, obw, barH);
      const pips = Math.max(1, info.maxStored);
      const pipGap = pips > 1 ? 1 : 0;
      const pipW = Math.max(1, (obw - (pips - 1) * pipGap) / pips);
      const pipColor = info.charges >= info.maxStored ? '#ffe66d' :
        (spreadReady ? (Math.sin(t * 9) > 0 ? '#9ff3ff' : '#59d7ff') : '#6e80ad');
      for (let i = 0; i < pips; i++) {
        const px = obx + i * (pipW + pipGap);
        if (i < info.charges) {
          ctx.fillStyle = pipColor;
          ctx.fillRect(Math.round(px), barY, Math.max(1, Math.round(pipW)), barH);
        } else if (i === info.charges && info.partial > 0) {
          ctx.fillStyle = '#3c5aa6';
          ctx.fillRect(Math.round(px), barY, Math.max(1, Math.round(pipW * info.partial)), barH);
        }
      }

      /* I：能量护盾（每关 1 次） */
      const qx = ox + ow + gap;
      const qw = 108;
      const shieldActive = this.shieldTimer > 0;
      const qAvailable = this.shieldUsesLeft > 0;
      panelBox(ctx, qx, y, qw, h, 'rgba(5,9,28,0.86)', shieldActive ? '#ffffff' : (qAvailable ? '#7fe7ff' : '#2a3d7e'), null, 3);
      text(ctx, 'I  护盾', qx + 6, y + 11, 10, shieldActive ? '#ffffff' : (qAvailable ? '#a8e8ff' : '#a8b9e8'), { weight: 700 });
      let qText = '已用';
      let qColor = '#93a4ca';
      if (shieldActive) {
        qText = (this.shieldTimer / 60).toFixed(1) + 's';
        qColor = '#ffffff';
      } else if (qAvailable) {
        qText = this.shieldUsesLeft > 1 ? ('可用×' + this.shieldUsesLeft) : '可用';
        qColor = '#9ff3ff';
      }
      text(ctx, qText, qx + qw - 6, y + 11, 9, qColor, { weight: 700, align: 'right' });
      const qbx = qx + 6;
      const qbw = qw - 12;
      const qb = shieldActive
        ? U.clamp(this.shieldTimer / Math.max(1, Math.floor(C.shield.frames)), 0, 1)
        : (qAvailable ? 1 : 0);
      ctx.fillStyle = '#0b1433';
      ctx.fillRect(qbx, barY, qbw, barH);
      ctx.fillStyle = shieldActive ? (Math.sin(t * 12) > 0 ? '#bff6ff' : '#7fe7ff') : (qAvailable ? '#7fe7ff' : '#30436f');
      ctx.fillRect(qbx, barY, Math.round(qbw * qb), barH);
    }

    /* ---------------------------- 标题页 ---------------------------- */

    _drawTitle(ctx) {
      const t = this.uiTime;

      /* 顶部小标 */
      text(ctx, 'GALAGA-LIKE  ·  纵版固定卷轴射击', W / 2, 22, 9.5, '#93a9e3', { weight: 700, align: 'center' });
      hLine(ctx, 26, 92, 18, '#2d458f', 1);
      hLine(ctx, 268, 334, 18, '#2d458f', 1);

      /* 标题 LOGO */
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.lineJoin = 'round';
      ctx.font = U.font(58, 900);
      ctx.fillStyle = '#2a1462';
      ctx.fillText('大蜜鱼', 183, 94);
      ctx.strokeStyle = '#140a34';
      ctx.lineWidth = 9;
      ctx.strokeText('大蜜鱼', 180, 90);
      ctx.strokeStyle = '#5836b8';
      ctx.lineWidth = 3;
      ctx.strokeText('大蜜鱼', 180, 90);
      const lg = ctx.createLinearGradient(0, 44, 0, 96);
      lg.addColorStop(0, '#fff7c2');
      lg.addColorStop(0.42, '#ffd166');
      lg.addColorStop(0.74, '#ff9563');
      lg.addColorStop(1, '#ff7ccf');
      ctx.fillStyle = lg;
      ctx.fillText('大蜜鱼', 180, 90);
      ctx.restore();

      pixelSpark(ctx, 72, 58, 5 + Math.round(Math.sin(t * 3) * 1), '#fff1a8', 0.75 + 0.25 * Math.sin(t * 4));
      pixelSpark(ctx, 292, 70, 4 + Math.round(Math.cos(t * 2.4) * 1), '#9ff3ff', 0.7 + 0.3 * Math.cos(t * 3.2));
      pixelSpark(ctx, 298, 42, 2, '#ffd1ec', 0.8);

      text(ctx, '大肥鱼的太空复仇战', W / 2, 118, 14, '#efeaff', { weight: 800, align: 'center', stroke: '#120a30', strokeW: 4 });
      text(ctx, '—  MODEL WAR  ·  蜜糖星域 —', W / 2, 135, 9.5, '#ffcf6b', { weight: 700, align: 'center' });

      /* 右侧大肥鱼立绘 */
      const gx = 274;
      const gy = 286;
      const rg = ctx.createRadialGradient(gx, gy, 8, gx, gy, 148);
      rg.addColorStop(0, 'rgba(88,200,255,0.27)');
      rg.addColorStop(0.52, 'rgba(122,92,255,0.14)');
      rg.addColorStop(1, 'rgba(88,200,255,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(118, 140, 240, 310);
      ctx.save();
      ctx.strokeStyle = 'rgba(127,231,255,0.20)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(gx, gy, 108, 0, U.TAU);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,209,102,0.16)';
      ctx.beginPath();
      ctx.arc(gx, gy, 122, 0.2, Math.PI * 1.15);
      ctx.stroke();
      ctx.restore();

      const portrait = this.assets.img('portrait');
      if (portrait) {
        const bob = Math.round(Math.sin(t * 1.7) * 3);
        ctx.drawImage(portrait, 195, 148 + bob);
      }
      /* 立绘周围的小星点 */
      for (let i = 0; i < 5; i++) {
        const a = t * 0.5 + i * 1.3;
        const sx = Math.round(272 + Math.cos(a) * 118);
        const sy = Math.round(280 + Math.sin(a * 1.1) * 120);
        const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 3.4 + i * 1.7));
        pixelSpark(ctx, U.clamp(sx, 186, 352), U.clamp(sy, 144, 420), 3, i % 2 ? '#fff1a8' : '#9ff3ff', tw);
      }

      /* 作战简报 */
      panelBox(ctx, 12, 146, 180, 124, 'rgba(8,13,40,0.86)', '#3d5fbf', 'rgba(93,130,230,0.22)', 4);
      text(ctx, '作战简报', 22, 165, 12.5, '#ffd166', { weight: 800 });
      text(ctx, 'MISSION 01', 182, 165, 9, '#93a9e3', { weight: 600, align: 'right', mono: true });
      hLine(ctx, 22, 182, 171, '#2a3f84', 1);
      const story = [
        '大肥鱼被踢出了模型舰队，',
        '其他模型瓜分了蜜糖星域。',
        '驾驶最后的糖分战机，',
        '把它们统统击落！'
      ];
      for (let i = 0; i < story.length; i++) {
        text(ctx, story[i], 22, 192 + i * 20, 11.5, i === 3 ? '#ffe9a8' : '#e4edff', { weight: i === 3 ? 800 : 600 });
      }

      /* 操作说明 */
      panelBox(ctx, 12, 280, 180, 164, 'rgba(8,13,40,0.86)', '#3d5fbf', 'rgba(93,130,230,0.22)', 4);
      text(ctx, '操作说明', 22, 299, 12.5, '#ffd166', { weight: 800 });
      text(ctx, 'CONTROLS', 182, 299, 9, '#93a9e3', { weight: 600, align: 'right', mono: true });
      hLine(ctx, 22, 182, 305, '#2a3f84', 1);
      const controls = [
        ['← → / A D', '左右移动'],
        ['J', '开火 / 确认'],
        ['K', '斩击（3秒CD）'],
        ['L', '散弹（独立充能）'],
        ['U', '蜜糖风暴（满能）'],
        ['I', '护盾5秒/每关1次'],
        ['O', '吃饭（散弹+1发）'],
        ['P / M', '暂停 / 静音']
      ];
      for (let i = 0; i < controls.length; i++) {
        const yy = 317 + i * 15;
        text(ctx, controls[i][0], 22, yy, 10.5, '#8fe9ff', { weight: 700 });
        if (controls[i][1]) text(ctx, controls[i][1], 88, yy, 10.5, '#e4edff', { weight: 600 });
      }

      /* 敌方模型图鉴 */
      panelBox(ctx, 12, 452, 336, 68, 'rgba(8,13,40,0.86)', '#3d5fbf', 'rgba(93,130,230,0.22)', 4);
      text(ctx, '敌方模型  //  ENEMY MODELS', 22, 465, 10.5, '#ffd166', { weight: 700 });
      text(ctx, '全部击落', 336, 465, 9, '#93a9e3', { weight: 600, align: 'right' });
      const order = M.enemyOrder;
      for (let i = 0; i < order.length; i++) {
        const type = order[i];
        const def = M.enemyTypes[type];
        const img = this.assets.img(def.sprite);
        if (!img) continue;
        const cx = 42 + i * 46;
        const bob = Math.round(Math.sin(t * 2.2 + i * 0.8) * 1.3);
        const top = 470 + bob;
        const iconH = 38;
        const iconScale = Math.min(1, iconH / img.height);
        const dw = Math.max(1, Math.round(img.width * iconScale));
        const dh = Math.max(1, Math.round(img.height * iconScale));
        const drawY = top + Math.round((iconH - dh) / 2);
        if (iconScale < 1) {
          /* 2.0 小恶魔最终 Boss 是高清 108×152 精灵，标题图鉴里平滑缩小成 27×38 图标 */
          const prevSmoothing = ctx.imageSmoothingEnabled;
          ctx.imageSmoothingEnabled = true;
          ctx.drawImage(img, cx - Math.round(dw / 2), drawY, dw, dh);
          ctx.imageSmoothingEnabled = prevSmoothing;
        } else {
          ctx.drawImage(img, cx - Math.round(dw / 2), top);
        }
        text(ctx, def.name, cx, 513, 9.5, def.glow, { weight: 700, align: 'center' });
      }

      /* 开始 / 硬核模式入口 */
      this._drawButton(ctx, this.buttons.titleStart, '开始作战', '按 J 或点击画面', 'primary');
      this._drawButton(ctx, this.buttons.titleHardcore, '硬核模式', '按 H 或点击', 'hardcore');

      /* 页脚 */
      text(ctx, '手机版：点击下方虚拟按键 · 电脑可用键盘 ← → J K L U I O P', W / 2, 592, 9.5, '#a9bce8', { weight: 600, align: 'center' });
      text(ctx, '最高分  ' + U.pad(this.highScore, 6), W / 2, 609, 11, '#ffd166', { weight: 800, align: 'center', mono: true });
      text(ctx, 'M 音效：' + (this.muted ? '关' : '开'), 344, 625, 9.5, '#93a9e3', { weight: 600, align: 'right' });
      text(ctx, 'BUILD  ' + DMY.VERSION, 16, 625, 9, '#6d82b3', { weight: 600 });
    }

    /* ---------------------------- 按钮 ---------------------------- */

    _drawButton(ctx, r, label, hint, style) {
      const S = style === 'primary'
        ? {
            c1: '#ffe391', c2: '#ffa53f', border: '#fff6d0', edge: '#8a4610',
            text: '#26113d', hint: '#5a3310', h1: 'rgba(255,255,255,0.45)'
          }
        : style === 'hardcore'
          ? {
              c1: '#ff8b8b', c2: '#a8183b', border: '#ffd0d8', edge: '#4d0b1d',
              text: '#2a0710', hint: '#5c1020', h1: 'rgba(255,255,255,0.35)'
            }
          : {
            c1: '#22397c', c2: '#132254', border: '#6f97ff', edge: '#091130',
            text: '#e8f0ff', hint: '#a9c0f5', h1: 'rgba(255,255,255,0.22)'
          };
      ctx.save();
      cutRectPath(ctx, r.x, r.y + 3, r.w, r.h, 4);
      ctx.fillStyle = 'rgba(2,4,14,0.6)';
      ctx.fill();
      cutRectPath(ctx, r.x, r.y, r.w, r.h, 4);
      const grad = ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
      grad.addColorStop(0, S.c1);
      grad.addColorStop(1, S.c2);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = S.border;
      ctx.stroke();
      ctx.fillStyle = S.h1;
      ctx.fillRect(r.x + 6, r.y + 4, r.w - 12, 2);
      ctx.fillStyle = S.edge;
      ctx.fillRect(r.x + 6, r.y + r.h - 4, r.w - 12, 2);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = S.text;
      if (hint) {
        ctx.font = U.font(r.h >= 46 ? 17 : 16, 900);
        ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2 - 7);
        ctx.font = U.font(9.5, 700, false);
        ctx.fillStyle = S.hint;
        ctx.fillText(hint, r.x + r.w / 2, r.y + r.h / 2 + 11);
      } else {
        ctx.font = U.font(12, 800);
        ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2 + 1);
      }
      ctx.restore();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
    }

    /* ---------------------------- 暂停 ---------------------------- */

    _drawPause(ctx) {
      ctx.save();
      ctx.fillStyle = 'rgba(2,5,18,0.74)';
      ctx.fillRect(0, 0, W, H);

      panelBox(ctx, 32, 132, 296, 288, 'rgba(8,13,40,0.97)', '#5b8cff', 'rgba(112,150,255,0.22)', 6);
      hLine(ctx, 56, 304, 136, 'rgba(255,209,102,0.75)', 1);

      text(ctx, '作战暂停', W / 2, 172, 26, '#fff2b0', { weight: 900, align: 'center', stroke: '#120a30', strokeW: 5 });
      text(ctx, 'PAUSED  ·  战术间歇', W / 2, 190, 10.5, '#8fe9ff', { weight: 700, align: 'center' });
      hLine(ctx, 48, 312, 200, '#2a3f84', 1);

      const cols = [94, 180, 266];
      const labels = ['当前分数', '到达波次', '剩余命数'];
      const values = [U.pad(this.score, 6), U.pad(this.wave, 2), '×' + this.lives];
      const vcolors = ['#ffe391', '#ffd166', '#ffffff'];
      for (let i = 0; i < 3; i++) {
        text(ctx, labels[i], cols[i], 215, 10, '#a9bbe8', { weight: 600, align: 'center' });
        text(ctx, values[i], cols[i], 235, 15, vcolors[i], { weight: 800, align: 'center', mono: i < 2 });
      }
      hLine(ctx, 48, 312, 244, '#2a3f84', 1);

      text(ctx, '← → / A D  移动      J  开火 / 确认', W / 2, 259, 11, '#e4edff', { weight: 600, align: 'center' });
      text(ctx, 'K 斩击  L 散弹  U 风暴  I 护盾  O 吃饭  P 继续', W / 2, 277, 11, '#e4edff', { weight: 600, align: 'center' });

      this._drawButton(ctx, this.buttons.pauseResume, '继续作战', 'P / J 或点击按钮', 'primary');
      this._drawButton(ctx, this.buttons.pauseRestart, '重新开始 (R)', null, 'secondary');
      this._drawButton(ctx, this.buttons.pauseTitle, '返回标题 (Esc)', null, 'secondary');

      text(ctx, 'M  音效：' + (this.muted ? '关' : '开') + '    ·    重开会清空当前进度', W / 2, 398, 9.5, '#a9bce8', { weight: 600, align: 'center' });
      ctx.restore();
    }

    /* ---------------------------- 结算 ---------------------------- */

    _drawGameOver(ctx) {
      const t = this.uiTime;
      const fade = U.clamp(this.stateFrames / 18, 0, 1);
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.fillStyle = 'rgba(3,6,20,0.62)';
      ctx.fillRect(0, 0, W, H);

      text(ctx, 'MISSION FAILED  ·  作战结算', W / 2, 26, 9.5, '#ff9aa8', { weight: 700, align: 'center' });
      hLine(ctx, 26, 92, 23, '#633a66', 1);
      hLine(ctx, 268, 334, 23, '#633a66', 1);

      text(ctx, '大肥鱼挨揍了…', W / 2, 66, 28, '#fff0a8', { weight: 900, align: 'center', stroke: '#140a34', strokeW: 6 });
      text(ctx, '其他模型暂时占领了蜜糖星域', W / 2, 86, 10.5, '#a9bbe8', { weight: 600, align: 'center' });

      panelBox(ctx, 20, 102, 320, 398, 'rgba(8,13,40,0.93)', '#5279de', 'rgba(112,150,255,0.2)', 6);
      hLine(ctx, 42, 318, 108, 'rgba(255,209,102,0.7)', 1);

      /* 左侧：挨揍留影 + 小纸条 */
      const photo = this.assets.img('flee');
      if (photo) {
        cutRectPath(ctx, 32, 118, 144, 280, 4);
        ctx.fillStyle = '#050818';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#ffd166';
        ctx.stroke();
        ctx.drawImage(photo, 34, 120);
        ctx.fillStyle = 'rgba(5,8,24,0.88)';
        ctx.fillRect(34, 370, 140, 24);
        hLine(ctx, 34, 174, 370, 'rgba(255,209,102,0.65)', 1);
        text(ctx, '挨揍现场 · 独家留影', 104, 386, 9.5, '#ffe391', { weight: 700, align: 'center' });
      }
      panelBox(ctx, 32, 408, 144, 78, 'rgba(16,25,64,0.72)', 'rgba(90,128,224,0.42)', null, 3);
      text(ctx, '“呜……本鱼还会回来的……”', 104, 428, 9.5, '#e4edff', { weight: 600, align: 'center' });
      text(ctx, '“下次一定把你们揍扁！”', 104, 446, 9.5, '#e4edff', { weight: 600, align: 'center' });
      text(ctx, '—— 大肥鱼', 166, 472, 9.5, '#a9bbe8', { weight: 600, align: 'right' });

      /* 右侧：成绩 */
      const rx = 190;
      text(ctx, '最终得分', rx, 132, 10, '#a9bbe8', { weight: 600 });
      text(ctx, U.pad(this.score, 6), rx, 164, 26, '#ffe391', { weight: 800, mono: true, stroke: '#0a0c22', strokeW: 3 });
      if (this.newRecord) {
        const blink = 0.6 + 0.4 * Math.sin(t * 8);
        ctx.save();
        ctx.globalAlpha = blink;
        text(ctx, '★ 新纪录 ★', rx, 184, 11, '#ff8f8f', { weight: 800 });
        ctx.restore();
      } else {
        text(ctx, '历史最高  ' + U.pad(this.highScore, 6), rx, 184, 9.5, '#9fc4ff', { weight: 600, mono: true });
      }
      hLine(ctx, rx, 330, 196, '#2a3f84', 1);

      const rows = [
        ['到达波次', '第 ' + U.pad(this.wave, 2) + ' 波'],
        ['击落敌机', this.kills + ' 架'],
        ['命中率', (this.shotsFired > 0 ? Math.round(this.shotsHit / this.shotsFired * 100) : 0) + '%']
      ];
      for (let i = 0; i < rows.length; i++) {
        const ly = 217 + i * 26;
        text(ctx, rows[i][0], rx, ly, 10, '#a9bbe8', { weight: 600 });
        text(ctx, rows[i][1], 330, ly, 13, '#ffffff', { weight: 800, align: 'right' });
        hLine(ctx, rx, 330, ly + 8, 'rgba(42,63,132,0.5)', 1);
      }

      text(ctx, '综合评价', rx, 304, 10, '#a9bbe8', { weight: 600 });
      text(ctx, this.gradeLetter, 263, 307, 21, this.gradeColor, { weight: 900, align: 'right', stroke: '#0a0c22', strokeW: 3 });
      text(ctx, this.gradeWord, 330, 304, 11, this.gradeColor, { weight: 800, align: 'right' });

      panelBox(ctx, 190, 324, 142, 160, 'rgba(16,25,64,0.55)', 'rgba(90,128,224,0.35)', null, 3);
      text(ctx, '作战提示', 200, 344, 10, '#ffd166', { weight: 700 });
      text(ctx, '· 克劳德 / 龙娘 要两发', 200, 372, 9.5, '#d5e0ff', { weight: 600 });
      text(ctx, '· 护盾挡不住捕捉光束', 200, 400, 9.5, '#d5e0ff', { weight: 600 });
      text(ctx, '· 俯冲中击落可救回合体', 200, 428, 9.5, '#d5e0ff', { weight: 600 });
      text(ctx, '· 编队中击落会叛变', 200, 456, 9.5, '#d5e0ff', { weight: 600 });

      this._drawButton(ctx, this.buttons.overRestart, '重新出击', 'J / R', 'primary');
      this._drawButton(ctx, this.buttons.overTitle, '返回标题', 'ESC / T', 'secondary');

      text(ctx, '点击按钮，或按 J 重新出击', W / 2, 586, 9.5, '#a9bbe8', { weight: 600, align: 'center' });
      text(ctx, '最高分已保存至本地  ·  下次再战', W / 2, 602, 9.5, '#8197c8', { weight: 600, align: 'center' });
      ctx.restore();
    }

    _drawEnding(ctx) {
      const t = this.uiTime;
      const fade = U.clamp(this.stateFrames / 24, 0, 1);
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.fillStyle = 'rgba(3,6,20,0.62)';
      ctx.fillRect(0, 0, W, H);

      /* 顶部庆祝标题 */
      text(ctx, 'MISSION COMPLETE  ·  通关成功', W / 2, 28, 10, '#ffe391', { weight: 800, align: 'center' });
      hLine(ctx, 24, 96, 25, '#8a6b2f', 1);
      hLine(ctx, 264, 336, 25, '#8a6b2f', 1);
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.lineJoin = 'round';
      ctx.font = U.font(30, 900);
      ctx.strokeStyle = '#34184a';
      ctx.lineWidth = 7;
      ctx.strokeText('大肥鱼胜利！', W / 2, 80);
      ctx.fillStyle = '#ffe391';
      ctx.fillText('大肥鱼胜利！', W / 2, 80);
      ctx.restore();
      text(ctx, '第 ' + U.pad(this.wave, 2) + ' 关 · 终局蜂群全灭 · 本次总分已记录', W / 2, 103, 11, '#dbe6ff', { weight: 700, align: 'center' });

      panelBox(ctx, 20, 114, 320, 386, 'rgba(8,13,40,0.94)', '#d7a94b', 'rgba(255,209,102,0.22)', 6);

      /* 左侧：通关画面专用立绘（素材/大肥鱼胜利.png）与通关祝词 */
      const portrait = this.assets.img('endingPortrait') || this.assets.img('portrait');
      cutRectPath(ctx, 28, 126, 162, 292, 4);
      ctx.fillStyle = '#050818';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#d7a94b';
      ctx.stroke();
      if (portrait) {
        /* 保持像素清晰：不放大，仅在超出框时等比缩小，并居中放进左侧画框 */
        const maxW = 158;
        const maxH = 286;
        const scale = Math.min(1, maxW / portrait.width, maxH / portrait.height);
        const dw = Math.max(1, Math.round(portrait.width * scale));
        const dh = Math.max(1, Math.round(portrait.height * scale));
        ctx.drawImage(portrait, 28 + Math.round((162 - dw) / 2), 128 + Math.round((288 - dh) / 2), dw, dh);
      }
      text(ctx, '大肥鱼 · 蜜糖星域守护者', 109, 438, 10, '#ffe391', { weight: 800, align: 'center' });
      text(ctx, '★ 终局蜂群已被击破 ★', 109, 460, 10, '#9ff3ff', { weight: 700, align: 'center' });

      /* 右侧：本次通关总分与统计 */
      const rx = 194;
      text(ctx, '本次通关总分', rx, 140, 11, '#ffe391', { weight: 800 });
      text(ctx, U.pad(this.score, 6), rx, 177, 28, '#fff1b8', { weight: 900, mono: true, stroke: '#0a0c22', strokeW: 3 });
      if (this.newRecord) {
        const blink = 0.6 + 0.4 * Math.sin(t * 8);
        ctx.save();
        ctx.globalAlpha = blink;
        text(ctx, '★ 新纪录 ★', rx, 199, 11, '#ff9fb6', { weight: 800 });
        ctx.restore();
      } else {
        text(ctx, '历史最高  ' + U.pad(this.highScore, 6), rx, 199, 9.5, '#a9c7ff', { weight: 700, mono: true });
      }
      hLine(ctx, rx, 330, 213, '#5b4a24', 1);

      const hitRate = this.shotsFired > 0 ? Math.round(this.shotsHit / this.shotsFired * 100) : 0;
      const modeText = this.hardcore
        ? (this.runInvincible ? '隐藏·硬核' : '硬核模式')
        : (this.runInvincible ? '隐藏无敌' : '普通模式');
      const rows = [
        ['通关关卡', '第 ' + U.pad(this.wave, 2) + ' 关 最终关'],
        ['击落敌机', this.kills + ' 架'],
        ['命中率', hitRate + '%'],
        ['综合评价', this.gradeLetter + ' ' + this.gradeWord],
        ['通关模式', modeText]
      ];
      for (let i = 0; i < rows.length; i++) {
        const ly = 236 + i * 26;
        text(ctx, rows[i][0], rx, ly, 10, '#a9bbe8', { weight: 600 });
        text(ctx, rows[i][1], 330, ly, 11.5, '#ffffff', { weight: 800, align: 'right' });
        hLine(ctx, rx, 330, ly + 8, 'rgba(90,74,36,0.55)', 1);
      }
      if (this.endingLifeBonus > 0) {
        const perLife = Math.max(0, Math.floor(Number(C.ending.lifeBonusPerLife) || 0));
        text(ctx, '残机奖励  ' + this.endingLifeBonusLives + ' × ' + perLife + ' = +' + this.endingLifeBonus,
          rx, 366, 10, '#ffe391', { weight: 700 });
      }
      text(ctx, '本次总分与通关记录已写入本地', rx, 398, 9.5, '#a9bbe8', { weight: 600 });
      text(ctx, this.hardcore
        ? (this.runInvincible ? '通关档案标记：隐藏·硬核模式' : '通关档案标记：硬核模式')
        : (this.runInvincible ? '通关档案标记：隐藏无敌模式' : '通关档案标记：普通模式'),
      rx, 420, 10, this.hardcore || this.runInvincible ? '#ffb0c0' : '#ffe391', { weight: 700 });

      /* 庆祝星点 */
      const stars = [[42, 40], [322, 52], [58, 78], [312, 92], [26, 112], [338, 134]];
      for (let i = 0; i < stars.length; i++) {
        const tw = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2.8 + i * 1.4));
        pixelSpark(ctx, stars[i][0], stars[i][1], 3 + (i % 2), i % 2 ? '#ffe391' : '#9ff3ff', tw);
      }

      this._drawButton(ctx, this.buttons.endingRestart, '再次出击', 'J / R', 'primary');
      this._drawButton(ctx, this.buttons.endingTitle, '返回标题', 'ESC / T', 'secondary');

      text(ctx, '本次通关总分已写入本地通关档案  ·  可按 J 再战', W / 2, 590, 9.5, '#ffe391', { weight: 700, align: 'center' });
      text(ctx, 'MISSION COMPLETE  ·  感谢游玩', W / 2, 606, 9.5, '#a9bbe8', { weight: 600, align: 'center' });
      ctx.restore();
    }

    /* ================================================================ */
    /* 调试用快捷方法（?debug=1 面板调用）                               */
    /* ================================================================ */

    debugAddLife() {
      if (this.state !== STATE.PLAYING) return false;
      if (this.lives <= 0) return false;
      this.lives += 1;
      this.audio.play('uiClick');
      return true;
    }

    debugFillSkill() {
      if (this.state !== STATE.PLAYING && this.state !== STATE.PAUSED) return false;
      const p = this.player;
      if (p.energy < 100) {
        p.energy = 100;
        if (this.state === STATE.PLAYING) this.audio.play('skillReady');
      }
      const cost = Math.max(0, Math.floor(C.spread.energyCost));
      const maxStored = Math.max(1, Math.floor(C.spread.maxStored));
      if (cost > 0) p.spreadEnergy = cost * maxStored;
      return true;
    }

    debugNextWave() {
      if (this.state !== STATE.PLAYING) return false;
      const finalWave = C.final ? Math.max(1, Math.floor(C.final.wave)) : 0;
      if (this.isFinalStage || (finalWave > 0 && this.wave >= finalWave)) return false;
      this.isBonus = false;
      this.startWave(this.wave + 1);
      return true;
    }

    debugClearEnemies() {
      if (this.state !== STATE.PLAYING) return false;
      if (this.isBonus) {
        if (this.bonus.phase === 'clear') return false;
        this.enemies.releaseAll();
        this.enemyBullets.releaseAll();
        this.bonus.cursor = this.bonusPlan.length;
        return true;
      }
      if (this.wavePhase === 'clear') return false;
      if (this.player.pulling) this._abortPlayerPull(true);
      this.enemies.releaseAll();
      this.enemyBullets.releaseAll();
      this.entries.length = 0;
      this.entryCursor = 0;
      this.enteringCount = 0;
      this.activeDivers = 0;
      this.combatUnlocked = false;
      this.wavePhase = 'active';
      return true;
    }

    debugStartCapture() {
      if (this.state !== STATE.PLAYING || this.isBonus) return false;
      if (this.player.pulling) return false;
      const items = this.enemies.items;
      let boss = null;
      for (let i = 0; i < this.enemies.size; i++) {
        const e = items[i];
        if (e.active && e.role === 'boss' && e.state === 'formation' && !e.captive) {
          boss = e;
          break;
        }
      }
      if (!boss) return false;
      return this.startBossCapture(boss);
    }

    debugStartBonus() {
      if (this.state !== STATE.PLAYING) return false;
      if (this.isBonus) return false;
      this.startBonusStage();
      return true;
    }

    debugToggleDual() {
      if (this.state !== STATE.PLAYING) return false;
      const p = this.player;
      if (!p.alive || p.pulling) return false;
      if (p.triple) {
        p.triple = false;
        p.dual = false;
        this._clampPlayerX(p);
        this.audio.play('uiClick');
        return true;
      }
      if (p.dual) {
        p.triple = true;
        this._clampPlayerX(p);
        const newWingX = p.x - p.wingSide * C.dual.gap;
        this.addRing(newWingX, p.y, 20, 6, 56, '#ffe66d', 3);
        this.audio.play('dock');
        this.spawnFloat('三机合体！', U.clamp(p.x, 50, W - 50), p.y - 48, '#ffe66d', 13);
        return true;
      }
      p.dual = true;
      p.wingSide = p.x > W / 2 ? -1 : 1;
      const gap = C.dual.gap;
      if (p.wingSide < 0) p.x = Math.max(p.x, C.player.marginX + gap);
      else p.x = Math.min(p.x, W - C.player.marginX - gap);
      this._clampPlayerX(p);
      this.addRing(p.x + p.wingSide * gap, p.y, 20, 6, 56, '#ffe66d', 3);
      this.addRing(p.x, p.y, 24, 4, 70, '#7fe7ff', 2);
      this.audio.play('dock');
      this.spawnFloat('双机合体！', U.clamp(p.x, 50, W - 50), p.y - 48, '#ffe66d', 13);
      return true;
    }

    debugTriggerSplit() {
      if (this.state !== STATE.PLAYING || this.isBonus) return false;
      const items = this.enemies.items;
      let host = null;
      for (let i = 0; i < this.enemies.size; i++) {
        const e = items[i];
        if (e.active && e.splitter && e.state === 'formation') {
          host = e;
          break;
        }
      }
      if (!host) {
        for (let i = 0; i < this.enemies.size; i++) {
          const e = items[i];
          if (e.active && e.state === 'formation' && (e.role === 'zako' || e.role === 'goei')) {
            host = e;
            break;
          }
        }
      }
      if (!host) return false;
      return this._startSplit(host);
    }
  }

  DMY.Game = Game;
  DMY.STATES = STATE;
})(window);
