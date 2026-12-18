/* 启动入口：加载素材 → 创建游戏 → 固定时间步主循环 → 页面自适应 → ?debug=1 面板 */
(function (global) {
  'use strict';
  const DMY = (global.DMY = global.DMY || {});
  const U = DMY.Utils;
  const C = DMY.Config;

  let viewCssWidth = C.canvas.width;
  let viewCssHeight = C.canvas.height;
  let viewScale = 1;
  let viewFallback = false;

  /* 2.1.0：主画布按 CSS 尺寸×devicePixelRatio 重建物理像素，
     逻辑坐标仍是 360×640；高分屏/系统缩放下标清画面，中文与数字不会因低清拉伸而模糊。 */
  function applyCanvasResolution(cw, ch) {
    const canvas = document.getElementById('game');
    const game = DMY.game;
    if (!canvas || !game) return;
    const dpr = Math.max(1, Number(global.devicePixelRatio) || 1);
    const bw = Math.max(1, Math.round(cw * dpr));
    const bh = Math.max(1, Math.round(ch * dpr));
    if (canvas.width !== bw) canvas.width = bw;
    if (canvas.height !== bh) canvas.height = bh;
    if (typeof game.setRenderScale === 'function') {
      game.setRenderScale(bw / C.canvas.width, bh / C.canvas.height);
    }
  }

  /* 手机版布局：主画面与 #touch-controls 虚拟按键是两个独立的 flex 子项，
     竖屏时上下排列、横屏矮窗口时左右排列，永远不重叠。
     先量出按键区高度，再用剩余空间计算主画面的等比缩放尺寸。 */
  function fitStage() {
    const stage = document.getElementById('stage');
    const cabinet = document.getElementById('cabinet');
    const panel = document.getElementById('debug-panel');
    const controls = document.getElementById('touch-controls');
    if (!stage || !cabinet) return;
    const pad = window.innerWidth <= 720 ? 8 : 14;
    const debugOpen = document.body.classList.contains('debug-mode') && panel && !panel.hidden;
    /* 只有足够宽的窗口才为右侧调参面板让出空间，窄屏时面板悬浮覆盖 */
    const reserve = debugOpen && window.innerWidth >= 800 ? 356 : 0;
    stage.style.paddingLeft = pad + 'px';
    stage.style.paddingRight = (pad + reserve) + 'px';

    /* 安全区（刘海屏）由 CSS env() 写入上下内边距，这里按实际计算值扣除 */
    const cs = global.getComputedStyle(stage);
    const padL = parseFloat(cs.paddingLeft) || 0;
    const padR = parseFloat(cs.paddingRight) || 0;
    const padT = parseFloat(cs.paddingTop) || 0;
    const padB = parseFloat(cs.paddingBottom) || 0;
    const availW = Math.max(1, window.innerWidth - padL - padR);
    const availH = Math.max(1, window.innerHeight - padT - padB);
    const W = C.canvas.width;
    const H = C.canvas.height;
    const GAP = 10;
    /* 横屏且很矮（手机横放）时按键区放右侧，避免把主画面压得太小 */
    const side = window.innerWidth > window.innerHeight && window.innerHeight <= 560;
    stage.classList.toggle('side-controls', side);
    let cw;
    let ch;
    let scale;

    if (controls && side) {
      /* 侧边模式：先定按键区宽度并量高度，剩余宽度与可用高度都给主画面 */
      let ctrlW = Math.round(availH * 0.68);
      ctrlW = Math.min(290, Math.max(170, ctrlW));
      ctrlW = Math.min(ctrlW, Math.max(120, availW - 150));
      controls.style.width = ctrlW + 'px';
      const gameW = Math.max(1, availW - ctrlW - GAP);
      scale = Math.min(gameW / W, availH / H);
      cw = Math.max(1, Math.floor(W * scale));
      ch = Math.max(1, Math.min(availH, Math.round(cw * H / W)));
      if (ch >= availH) {
        ch = Math.max(1, Math.floor(availH));
        cw = Math.max(1, Math.floor(ch * W / H));
      }
      viewFallback = scale < 1;
    } else if (controls) {
      /* 竖屏模式：按键区与主画面上下排列 */
      controls.style.width = Math.min(availW, 420) + 'px';
      const ctrlH = controls.offsetHeight;
      const gameH = Math.max(1, availH - ctrlH - GAP);
      scale = Math.min(availW / W, gameH / H);
      scale = Math.min(scale, 1.5);
      cw = Math.max(1, Math.floor(W * scale));
      ch = Math.max(1, Math.min(gameH, Math.round(cw * H / W)));
      if (ch >= gameH) {
        ch = Math.max(1, Math.floor(gameH));
        cw = Math.max(1, Math.min(availW, Math.floor(ch * W / H)));
      }
      /* 按键区与主画面大致等宽（小屏至少 320，且不超出可用宽度） */
      controls.style.width = Math.min(availW, Math.max(cw, 320)) + 'px';
      viewFallback = cw < W;
    } else {
      /* 无虚拟按键时退回原版逻辑：保证完整可见 */
      scale = Math.min(1, availW / W, availH / H);
      cw = Math.max(1, Math.floor(W * scale));
      ch = Math.max(1, Math.min(availH, Math.round(cw * H / W)));
      viewFallback = scale < 1;
    }
    viewScale = cw / W;
    viewCssWidth = cw;
    viewCssHeight = ch;
    cabinet.style.width = cw + 'px';
    cabinet.style.height = ch + 'px';
    applyCanvasResolution(cw, ch);
    if (DMY.ambient) DMY.ambient.layout();
  }

  /* 浏览器缩放 / 跨显示器拖动时 devicePixelRatio 会变化，重新按 DPR 建画布；
     否则画面仍停在旧物理分辨率，中文又会被浏览器拉伸变糊。 */
  let dprMedia = null;
  function onDprChange() {
    bindDprWatcher();
    fitStage();
  }
  function bindDprWatcher() {
    if (!global.matchMedia) return;
    if (dprMedia) {
      if (dprMedia.removeEventListener) dprMedia.removeEventListener('change', onDprChange);
      else if (dprMedia.removeListener) dprMedia.removeListener(onDprChange);
    }
    dprMedia = global.matchMedia('(resolution: ' + (Number(global.devicePixelRatio) || 1) + 'dppx)');
    if (dprMedia.addEventListener) dprMedia.addEventListener('change', onDprChange);
    else if (dprMedia.addListener) dprMedia.addListener(onDprChange);
  }

  function createLoop(game) {
    const cfg = DMY.Config;
    const step = 1 / cfg.canvas.fixedHz;
    const maxSteps = cfg.canvas.maxStepsPerFrame;
    let last = performance.now();
    let acc = 0;
    let fpsFrames = 0;
    let fpsTime = 0;

    const loop = {
      fps: 60,
      updates: 0,
      renders: 0,
      frame: null
    };

    loop.frame = function (now) {
      const raw = Math.max(0, (now - last) / 1000);
      last = now;
      const dt = Math.min(raw, cfg.canvas.maxFrameDt);
      acc += dt;

      let steps = 0;
      while (acc >= step && steps < maxSteps) {
        game.update();
        acc -= step;
        steps++;
        loop.updates++;
      }
      /* 掉帧/切后台回来时，丢弃积压时间，避免一次追帧导致卡顿或跳帧 */
      if (acc > step) acc = step;

      game.render();
      if (DMY.syncTouchUi) DMY.syncTouchUi();
      if (DMY.ambient) DMY.ambient.render(now);
      loop.renders++;

      /* 只统计正常帧间隔；切换后台、调试截图造成的超大间隔不计入 FPS */
      if (raw > 0 && raw < 0.25) {
        fpsFrames++;
        fpsTime += raw;
        if (fpsTime >= 0.5) {
          loop.fps = fpsFrames / fpsTime;
          fpsFrames = 0;
          fpsTime = 0;
        }
      } else if (raw >= 0.25) {
        fpsFrames = 0;
        fpsTime = 0;
      }
      global.requestAnimationFrame(loop.frame);
    };

    return loop;
  }

  function showBootError(assets) {
    const boot = document.getElementById('boot');
    const sub = document.getElementById('boot-sub');
    const list = document.getElementById('boot-error');
    const bar = document.querySelector('.boot-bar');
    const textEl = document.getElementById('boot-text');
    if (sub) sub.textContent = '素材加载失败，游戏无法启动。';
    if (bar) bar.style.display = 'none';
    if (textEl) textEl.textContent = assets.loadedCount + ' / ' + assets.total;
    if (list) {
      list.hidden = false;
      list.textContent = '';
      assets.failed.forEach(function (item) {
        const li = document.createElement('li');
        li.textContent = item;
        list.appendChild(li);
      });
    }
    if (boot) boot.classList.remove('boot-hidden');
  }

  function boot() {
    const canvas = document.getElementById('game');
    const bootEl = document.getElementById('boot');
    const fill = document.getElementById('boot-fill');
    const bootText = document.getElementById('boot-text');
    const assets = new DMY.AssetStore(DMY.Manifest);

    assets.load(function (loaded, total) {
      if (fill) fill.style.width = (total > 0 ? Math.round(loaded / total * 100) : 100) + '%';
      if (bootText) bootText.textContent = loaded + ' / ' + total;
    }).then(function () {
      if (assets.failed.length > 0) {
        showBootError(assets);
        return;
      }

      DMY.assets = assets;
      DMY.bootReport = {
        imagesTotal: assets.total,
        imagesLoaded: assets.loadedCount,
        failed: assets.failed.slice(),
        warnings: assets.warnings.slice()
      };

      try {
        /* AudioContext 只会在首次点击/按键后由 unlock() 创建 */
        const audio = new DMY.AudioEngine(DMY.Manifest, C);
        DMY.audio = audio;

        const input = new DMY.Input(canvas, C.canvas.width, C.canvas.height);
        DMY.input = input;

        const game = new DMY.Game(canvas, assets, audio, input);
        DMY.game = game;

        /* 手机版：同步虚拟按键上的暂停/静音状态文字，只在状态变化时改 DOM */
        let lastMuted = null;
        let lastPaused = null;
        const muteBtn = document.getElementById('btn-mute');
        const pauseBtn = document.getElementById('btn-pause');
        const controlsEl = document.getElementById('touch-controls');
        DMY.syncTouchUi = function () {
          if (game.muted !== lastMuted) {
            lastMuted = game.muted;
            if (controlsEl) controlsEl.classList.toggle('is-muted', !!lastMuted);
            if (muteBtn) muteBtn.textContent = lastMuted ? '🔇 已静音' : '🔊 静音';
          }
          const paused = game.state === DMY.STATES.PAUSED;
          if (paused !== lastPaused) {
            lastPaused = paused;
            if (pauseBtn) pauseBtn.textContent = paused ? '▶ 继续' : '⏸ 暂停';
          }
        };
        DMY.syncTouchUi();

        const ambientCanvas = document.getElementById('ambient');
        if (ambientCanvas && DMY.AmbientFX) {
          DMY.ambient = new DMY.AmbientFX(ambientCanvas);
        }

        function unlockAudio() {
          audio.unlock();
        }
        global.addEventListener('pointerdown', unlockAudio, { passive: true });
        global.addEventListener('keydown', unlockAudio, { passive: true });

        document.addEventListener('visibilitychange', function () {
          if (document.hidden && game.state === DMY.STATES.PLAYING) {
            game.pause();
          }
        });

        DMY.relayout = function () {
          fitStage();
        };
        bindDprWatcher();
        global.addEventListener('resize', fitStage);
        if (global.visualViewport) global.visualViewport.addEventListener('resize', fitStage);
        fitStage();

        /* ?debug=1 时才初始化调参面板 */
        let debugMode = false;
        try {
          const params = new URLSearchParams(global.location.search || '');
          debugMode = params.get('debug') === '1';
        } catch (err) {
          debugMode = false;
        }
        if (debugMode) {
          DMY.Debug.init({ game: game, audio: audio });
          fitStage();
        }

        const loop = createLoop(game);
        DMY.loop = loop;
        global.requestAnimationFrame(loop.frame);

        if (bootEl) {
          bootEl.classList.add('boot-hidden');
          setTimeout(function () {
            if (bootEl && bootEl.parentNode) bootEl.parentNode.removeChild(bootEl);
          }, 420);
        }
      } catch (err) {
        /* 启动失败时把错误展示在加载页，方便定位问题 */
        if (bootEl) bootEl.classList.remove('boot-hidden');
        const sub = document.getElementById('boot-sub');
        if (sub) sub.textContent = '启动出错：' + (err && err.message ? err.message : String(err));
        if (global.console && global.console.error) global.console.error(err);
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  DMY.fitStage = fitStage;
  DMY.Display = {
    nativeWidth: C.canvas.width,
    nativeHeight: C.canvas.height,
    get width() { return viewCssWidth; },
    get height() { return viewCssHeight; },
    get scale() { return viewScale; },
    get fallback() { return viewFallback; },
    fit: fitStage
  };
})(window);
