/* 页面两侧空白区域的动态氛围层
 * - 独立于游戏画布，铺满视口并位于 #stage 之下，只会在主画面两侧/外缘露出来
 * - 星屑、极光光团、数据流、轨道环、上升箭头与透视网格全部 Canvas 程序化绘制
 * - 由 DMY.Config.sideFx 控制开关/强度；不依赖 fetch / ESM，file:// 可用
 */
(function (global) {
  'use strict';
  const DMY = (global.DMY = global.DMY || {});
  const U = DMY.Utils;

  class AmbientFX {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.w = 0;
      this.h = 0;
      this.dpr = 1;
      this.cab = null;
      this.t = 0;
      this.lastTime = 0;
      this.lastRender = -1e9;
      this.stars = [];
      this.streaks = [];
      this.hexes = [];
      this.off = false;
      this.layout();
    }

    layout() {
      const w = Math.max(1, global.innerWidth || 1);
      const h = Math.max(1, global.innerHeight || 1);
      const dpr = Math.min(1.5, global.devicePixelRatio || 1);
      if (this.w !== w || this.h !== h || this.dpr !== dpr) {
        this.w = w;
        this.h = h;
        this.dpr = dpr;
        this.canvas.width = Math.max(1, Math.round(w * dpr));
        this.canvas.height = Math.max(1, Math.round(h * dpr));
        this._seed();
      }
      const cab = document.getElementById('cabinet');
      this.cab = cab ? cab.getBoundingClientRect() : null;
    }

    _seed() {
      const w = this.w;
      const h = this.h;
      const colors = ['#ffffff', '#9ff3ff', '#ffd1ec', '#ffe391', '#b4b9ff', '#8fe9ff'];
      const count = Math.min(240, Math.max(60, Math.round(w * h / 6500)));
      this.stars = [];
      for (let i = 0; i < count; i++) {
        this.stars.push({
          x: U.rand(0, w), y: U.rand(0, h),
          r: U.rand(0.6, 2.1),
          speed: U.rand(4, 22),
          phase: U.rand(0, U.TAU),
          tw: U.rand(1.0, 3.0),
          color: colors[U.randInt(0, colors.length - 1)]
        });
      }
      this.streaks = [];
      for (let i = 0; i < 76; i++) {
        this.streaks.push({
          side: i % 2 === 0 ? -1 : 1,
          u: Math.random(),
          y: U.rand(-h * 0.2, h),
          len: U.rand(10, 44),
          speed: U.rand(28, 128),
          color: i % 5 === 0 ? '#ffe391' : (i % 3 === 0 ? '#ff9fe0' : '#8fe9ff'),
          alpha: U.rand(0.26, 0.72)
        });
      }
      this.hexes = [];
      for (let i = 0; i < 14; i++) {
        this.hexes.push({
          side: i % 2 === 0 ? -1 : 1,
          u: Math.random(),
          size: U.rand(7, 16),
          speed: U.rand(18, 46),
          offset: Math.random(),
          rotSpeed: U.rand(-0.8, 0.8),
          rot0: U.rand(0, U.TAU),
          color: i % 4 === 0 ? '#ffd166' : (i % 3 === 0 ? '#ff9fe0' : '#8fe9ff'),
          alpha: U.rand(0.22, 0.46)
        });
      }
    }

    render(now) {
      const cfg = (DMY.Config && DMY.Config.sideFx) || {};
      const ctx = this.ctx;
      const enabled = cfg.enabled === undefined ? true : !!cfg.enabled;
      if (!enabled) {
        if (!this.off) {
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
          this.off = true;
        }
        return;
      }
      this.off = false;
      if (now - this.lastRender < 30) return;
      const dt = this.lastTime ? Math.min(0.08, (now - this.lastTime) / 1000) : 0;
      if (this.lastTime && now - this.lastTime > 250) this.lastTime = now;
      this.lastTime = now;
      this.lastRender = now;
      this.t += dt;

      const w = this.w;
      const h = this.h;
      const t = this.t;
      const dpr = this.dpr;
      const cab = this.cab;
      const glow = U.clamp(cfg.glowAlpha === undefined ? 0.5 : Number(cfg.glowAlpha), 0, 1.5);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.save();

      let cabL = w * 0.25;
      let cabR = w * 0.75;
      let cabT = h * 0.1;
      let cabB = h * 0.9;
      if (cab) {
        cabL = cab.left;
        cabR = cab.right;
        cabT = cab.top;
        cabB = cab.bottom;
      }
      const leftZone = Math.max(0, cabL);
      const rightZone = Math.max(0, w - cabR);
      const sideOpen = leftZone > 24 || rightZone > 24;

      /* 1. 两侧漂移的彩色光团 */
      if (sideOpen && glow > 0.01) {
        ctx.globalCompositeOperation = 'lighter';
        const orbs = [
          { side: -1, fy: 0.28, r: 250, color: '72,122,255', a: 0.24 },
          { side: 1, fy: 0.68, r: 270, color: '190,80,255', a: 0.22 },
          { side: -1, fy: 0.76, r: 220, color: '255,110,190', a: 0.18 },
          { side: 1, fy: 0.22, r: 210, color: '70,205,255', a: 0.20 }
        ];
        for (let i = 0; i < orbs.length; i++) {
          const o = orbs[i];
          const margin = o.side < 0 ? leftZone : rightZone;
          if (margin < 30) continue;
          const edge = o.side < 0 ? cabL : cabR;
          const drift = Math.sin(t * 0.23 + i * 1.7) * Math.min(44, margin * 0.3);
          const cx = edge + o.side * (margin * 0.55) + drift;
          const cy = h * o.fy + Math.cos(t * 0.17 + i * 1.1) * 46;
          const rr = Math.max(90, Math.min(o.r, margin * 2.2));
          const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, rr);
          rg.addColorStop(0, 'rgba(' + o.color + ',' + (o.a * glow).toFixed(3) + ')');
          rg.addColorStop(0.55, 'rgba(' + o.color + ',' + (o.a * glow * 0.35).toFixed(3) + ')');
          rg.addColorStop(1, 'rgba(' + o.color + ',0)');
          ctx.fillStyle = rg;
          ctx.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
        }
        ctx.globalCompositeOperation = 'source-over';
      }

      /* 2. 星屑（整屏铺底，中间部分被游戏画面盖住） */
      for (let i = 0; i < this.stars.length; i++) {
        const s = this.stars[i];
        s.y += s.speed * dt;
        if (s.y > h + 3) {
          s.y = -3;
          s.x = U.rand(0, w);
        }
        const tw = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * s.tw + s.phase));
        ctx.globalAlpha = 0.26 + tw * 0.7;
        ctx.fillStyle = s.color;
        const x = Math.round(s.x);
        const y = Math.round(s.y);
        const size = s.r > 1.65 ? 2 : 1;
        ctx.fillRect(x, y, size, size);
        if (s.r > 1.85) {
          ctx.globalAlpha = ctx.globalAlpha * 0.35;
          ctx.fillRect(x - 2, y, 5, 1);
          ctx.fillRect(x, y - 2, 1, 5);
        }
      }
      ctx.globalAlpha = 1;

      /* 3. 两侧数据流 */
      if (sideOpen) {
        for (let i = 0; i < this.streaks.length; i++) {
          const s = this.streaks[i];
          const margin = s.side < 0 ? leftZone : rightZone;
          if (margin < 18) continue;
          s.y += s.speed * dt;
          if (s.y > h + s.len) {
            s.y = -s.len - U.rand(0, 80);
            s.u = Math.random();
          }
          const edge = s.side < 0 ? 0 : cabR;
          const usable = Math.max(1, margin - 16);
          const x = edge + 8 + s.u * usable;
          const alpha = s.alpha * (0.55 + 0.45 * Math.sin(t * 1.8 + s.u * 9));
          ctx.globalAlpha = Math.max(0.05, alpha);
          ctx.fillStyle = s.color;
          ctx.fillRect(Math.round(x), Math.round(s.y), 1, Math.round(s.len));
          ctx.globalAlpha = Math.max(0.08, alpha * 0.8);
          ctx.fillRect(Math.round(x), Math.round(s.y + s.len * 0.62), 2, Math.round(s.len * 0.38));
        }
        ctx.globalAlpha = 1;
      }

      /* 3.5 漂浮的全息六边形 */
      if (sideOpen) {
        for (let i = 0; i < this.hexes.length; i++) {
          const h = this.hexes[i];
          const margin = h.side < 0 ? leftZone : rightZone;
          if (margin < 34) continue;
          const edge = h.side < 0 ? 0 : cabR;
          const x = edge + 12 + h.u * Math.max(1, margin - 24);
          const span = this.h + 90;
          const y = this.h + 34 - ((t * h.speed + h.offset * span) % span);
          const rot = t * h.rotSpeed + h.rot0;
          const rr = h.size;
          const alpha = Math.max(0.04, h.alpha * glow * (0.65 + 0.35 * Math.sin(t * 1.4 + i * 1.9)));
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(rot);
          ctx.beginPath();
          for (let k = 0; k < 6; k++) {
            const a = k * Math.PI / 3;
            const px = Math.cos(a) * rr;
            const py = Math.sin(a) * rr;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.strokeStyle = h.color;
          ctx.globalAlpha = alpha * 0.26;
          ctx.lineWidth = 4;
          ctx.stroke();
          ctx.globalAlpha = alpha;
          ctx.lineWidth = 1.3;
          ctx.stroke();
          ctx.globalAlpha = alpha * 0.8;
          ctx.fillStyle = h.color;
          ctx.fillRect(-1, -1, 2, 2);
          ctx.restore();
        }
        ctx.globalAlpha = 1;
      }

      /* 4. 画面附近的轨道环 / 边缘光柱 / 上升箭头 */
      if (cab && sideOpen) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const cx = cab.left + cab.width / 2;
        const cy = cab.top + cab.height / 2;
        const rx = cab.width / 2 + 30;
        const ry = cab.height / 2 + 22;

        for (let ring = 0; ring < 2; ring++) {
          ctx.strokeStyle = 'rgba(112,172,255,' + ((0.30 - ring * 0.09) * Math.min(1.4, glow + 0.15)).toFixed(3) + ')';
          ctx.lineWidth = ring === 0 ? 1.8 : 1.2;
          ctx.setLineDash([ring === 0 ? 7 : 3, ring === 0 ? 13 : 10]);
          ctx.lineDashOffset = -t * (14 + ring * 8) * (ring === 0 ? 1 : -1);
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx + ring * 24, ry + ring * 20, 0, 0, U.TAU);
          ctx.stroke();
        }
        ctx.setLineDash([]);
        ctx.strokeStyle = 'rgba(255,209,102,' + (0.09 * Math.min(1.4, glow + 0.15)).toFixed(3) + ')';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx + 58, ry + 46, 0, 0, U.TAU);
        ctx.stroke();

        for (let side = -1; side <= 1; side += 2) {
          const margin = side < 0 ? leftZone : rightZone;
          if (margin < 24) continue;
          const edgeX = side < 0 ? cab.left - 9 : cab.right + 9;
          const rail = ctx.createLinearGradient(0, cab.top - 30, 0, cab.bottom + 30);
          rail.addColorStop(0, 'rgba(127,231,255,0)');
          rail.addColorStop(0.35, 'rgba(127,231,255,' + (0.42 * Math.min(1.2, glow + 0.1)).toFixed(3) + ')');
          rail.addColorStop(0.7, 'rgba(255,209,102,' + (0.24 * Math.min(1.2, glow + 0.1)).toFixed(3) + ')');
          rail.addColorStop(1, 'rgba(127,231,255,0)');
          ctx.strokeStyle = rail;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(edgeX, cab.top - 30);
          ctx.lineTo(edgeX, cab.bottom + 30);
          ctx.stroke();

          for (let k = 0; k < 5; k++) {
            const ph = ((t * 0.16 + k / 5) % 1);
            const yy = cab.bottom + 26 - ph * (cab.height + 52);
            const a = Math.sin(Math.PI * ph) * 0.55 * Math.min(1.2, glow + 0.2);
            if (a <= 0.01) continue;
            const bx = side < 0 ? Math.max(9, edgeX - 19) : Math.min(w - 9, edgeX + 19);
            ctx.strokeStyle = k % 2 === 0 ? 'rgba(159,243,255,' + a.toFixed(3) + ')' : 'rgba(255,209,102,' + a.toFixed(3) + ')';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(bx - 6, yy + 5);
            ctx.lineTo(bx, yy - 2);
            ctx.lineTo(bx + 6, yy + 5);
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      /* 5. 两侧底部的透视能量网格 */
      if (sideOpen) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const vx = w / 2;
        const vy = cabB - (cabB - cabT) * 0.18;
        ctx.lineWidth = 1;
        for (let i = -8; i <= 8; i++) {
          ctx.strokeStyle = 'rgba(90,140,255,0.045)';
          ctx.beginPath();
          ctx.moveTo(vx, vy);
          ctx.lineTo(vx + i * (w / 15), h + 40);
          ctx.stroke();
        }
        for (let k = 0; k < 6; k++) {
          const yy = h - (h - vy) * (0.16 + k * 0.155) * 1.0;
          if (yy > h) continue;
          ctx.strokeStyle = 'rgba(120,180,255,' + (0.055 - k * 0.006).toFixed(3) + ')';
          ctx.beginPath();
          ctx.moveTo(0, yy);
          ctx.lineTo(w, yy);
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.restore();
    }
  }

  DMY.AmbientFX = AmbientFX;
})(window);
