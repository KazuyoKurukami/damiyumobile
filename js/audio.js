/* WebAudio 合成音效引擎
 * 素材目录没有音频文件，所有音效按 Manifest.audio 的配方实时合成。
 * AudioContext 只在首次点击/按键后由 unlock() 创建，符合浏览器自动播放策略。
 */
(function (global) {
  'use strict';
  const DMY = (global.DMY = global.DMY || {});
  const U = DMY.Utils;

  class AudioEngine {
    constructor(manifest, config) {
      this.recipes = manifest.audio || {};
      this.config = config;
      this.ctx = null;
      this.master = null;
      this.noiseBuffer = null;
      this.muted = false;
      this.disabled = false;
      this.primed = false;
    }

    init() {
      if (this.ctx || this.disabled) return;
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) {
        this.disabled = true;
        return;
      }
      try {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this._targetGain();
        this.master.connect(this.ctx.destination);

        const length = Math.floor(this.ctx.sampleRate * 1.0);
        const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
        this.noiseBuffer = buffer;

        if (this.ctx.state === 'suspended') {
          const p = this.ctx.resume();
          if (p && p.catch) p.catch(function () {});
        }
        /* iOS/Safari：在用户手势内播放一个静音 buffer 解锁音频 */
        if (!this.primed) {
          const src = this.ctx.createBufferSource();
          src.buffer = buffer;
          const zero = this.ctx.createGain();
          zero.gain.value = 0;
          src.connect(zero);
          zero.connect(this.ctx.destination);
          src.start(0);
          src.stop(0.01);
          this.primed = true;
        }
      } catch (err) {
        this.disabled = true;
        this.ctx = null;
        this.master = null;
      }
    }

    unlock() {
      this.init();
      if (this.ctx && this.ctx.state === 'suspended') {
        const p = this.ctx.resume();
        if (p && p.catch) p.catch(function () {});
      }
      this.applyGain();
    }

    _targetGain() {
      if (this.muted) return 0;
      return U.clamp(this.config.audio.masterVolume, 0, 1);
    }

    applyGain() {
      if (!this.ctx || !this.master) return;
      try {
        this.master.gain.setTargetAtTime(this._targetGain(), this.ctx.currentTime, 0.012);
      } catch (err) { /* 忽略音频节点异常，不影响游戏 */ }
    }

    setMuted(muted) {
      this.muted = !!muted;
      this.applyGain();
    }

    isMuted() {
      return this.muted;
    }

    play(name, opts) {
      if (!this.ctx || this.disabled || this.muted) return;
      const recipe = this.recipes[name];
      if (!recipe) return;
      if (this.ctx.state === 'closed') return;
      if (this.ctx.state === 'suspended') {
        const p = this.ctx.resume();
        if (p && p.catch) p.catch(function () {});
      }
      const gainScale = opts && typeof opts.gain === 'number' ? opts.gain : 1;
      const base = this.ctx.currentTime + 0.004;
      for (let i = 0; i < recipe.length; i++) {
        try {
          this._layer(recipe[i], base, gainScale);
        } catch (err) { /* 单个音层失败不影响其他音层 */ }
      }
    }

    _layer(layer, base, gainScale) {
      const ctx = this.ctx;
      const t = base + (layer.delay || 0);
      const dur = Math.max(0.02, layer.dur || 0.1);
      const peak = Math.max(0.0001, (layer.gain || 0.05) * gainScale);

      if (layer.kind === 'tone') {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = layer.wave || 'square';
        const f0 = Math.max(20, layer.f0 || 440);
        const f1 = Math.max(20, layer.f1 || f0);
        osc.frequency.setValueAtTime(f0, t);
        if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(f1, t + dur);
        const atk = Math.min(dur * 0.5, Math.max(0.002, layer.attack || 0.004));
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(peak, t + atk);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(g);
        g.connect(this.master);
        osc.start(t);
        osc.stop(t + dur + 0.03);
      } else if (layer.kind === 'noise') {
        if (!this.noiseBuffer) return;
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        src.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = layer.filter || 'lowpass';
        filter.Q.value = layer.q || 0.8;
        filter.frequency.setValueAtTime(Math.max(30, layer.freq0 || 1200), t);
        filter.frequency.exponentialRampToValueAtTime(Math.max(30, layer.freq1 || 400), t + dur);
        const g = ctx.createGain();
        const atk = Math.min(dur * 0.4, layer.attack || 0.004);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(peak, t + atk);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        src.connect(filter);
        filter.connect(g);
        g.connect(this.master);
        src.start(t);
        src.stop(t + dur + 0.04);
      }
    }
  }

  DMY.AudioEngine = AudioEngine;
})(window);
