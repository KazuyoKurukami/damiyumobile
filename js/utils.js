/* 通用工具：数学、贝塞尔、碰撞检测、本地存储、字体 */
(function (global) {
  'use strict';
  const DMY = (global.DMY = global.DMY || {});

  const U = {};

  U.TAU = Math.PI * 2;

  U.clamp = function (v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  };

  U.lerp = function (a, b, t) {
    return a + (b - a) * t;
  };

  U.rand = function (lo, hi) {
    return lo + Math.random() * (hi - lo);
  };

  U.randInt = function (lo, hi) {
    return Math.floor(lo + Math.random() * (hi - lo + 1));
  };

  U.chance = function (p) {
    return Math.random() < p;
  };

  U.easeOutCubic = function (t) {
    const u = 1 - t;
    return 1 - u * u * u;
  };

  U.smoothstep = function (t) {
    const u = t < 0 ? 0 : t > 1 ? 1 : t;
    return u * u * (3 - 2 * u);
  };

  U.pad = function (n, width) {
    let s = String(Math.max(0, Math.floor(n)));
    while (s.length < width) s = '0' + s;
    return s;
  };

  /* 三次贝塞尔：写入 out.x / out.y，避免热路径临时对象 */
  U.bezier = function (p0x, p0y, p1x, p1y, p2x, p2y, p3x, p3y, t, out) {
    const u = 1 - t;
    const uu = u * u;
    const tt = t * t;
    const a = uu * u;
    const b = 3 * uu * t;
    const c = 3 * u * tt;
    const d = tt * t;
    out.x = a * p0x + b * p1x + c * p2x + d * p3x;
    out.y = a * p0y + b * p1y + c * p2y + d * p3y;
  };

  /* 线段与 AABB 相交（slab 法）：用于高速子弹扫掠碰撞，防穿模 */
  U.segAABB = function (x0, y0, x1, y1, minx, miny, maxx, maxy) {
    let tmin = 0;
    let tmax = 1;
    const dx = x1 - x0;
    const dy = y1 - y0;

    if (Math.abs(dx) < 1e-9) {
      if (x0 < minx || x0 > maxx) return false;
    } else {
      let a = (minx - x0) / dx;
      let b = (maxx - x0) / dx;
      if (a > b) { const tmp = a; a = b; b = tmp; }
      if (a > tmin) tmin = a;
      if (b < tmax) tmax = b;
      if (tmin > tmax) return false;
    }

    if (Math.abs(dy) < 1e-9) {
      if (y0 < miny || y0 > maxy) return false;
    } else {
      let a = (miny - y0) / dy;
      let b = (maxy - y0) / dy;
      if (a > b) { const tmp = a; a = b; b = tmp; }
      if (a > tmin) tmin = a;
      if (b < tmax) tmax = b;
      if (tmin > tmax) return false;
    }
    return true;
  };

  /* 线段与圆相交：用于玩家子弹击破硬核模式可破坏的圆形轨迹弹 */
  U.segCircle = function (x0, y0, x1, y1, cx, cy, r) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len2 = dx * dx + dy * dy;
    let t = len2 > 1e-9 ? ((cx - x0) * dx + (cy - y0) * dy) / len2 : 0;
    t = t < 0 ? 0 : (t > 1 ? 1 : t);
    const px = x0 + dx * t;
    const py = y0 + dy * t;
    const ex = cx - px;
    const ey = cy - py;
    return ex * ex + ey * ey <= r * r;
  };

  U.aabbOverlap = function (ax, ay, aw, ah, bx, by, bw, bh) {
    return Math.abs(ax - bx) * 2 < aw + bw && Math.abs(ay - by) * 2 < ah + bh;
  };

  U.distPointToAABB = function (px, py, cx, cy, halfW, halfH) {
    const dx = Math.max(Math.abs(px - cx) - halfW, 0);
    const dy = Math.max(Math.abs(py - cy) - halfH, 0);
    return Math.sqrt(dx * dx + dy * dy);
  };

  /* localStorage 安全封装：file:// 或隐私模式下失败也不抛错 */
  U.store = {
    get: function (key, fallback) {
      try {
        const raw = global.localStorage.getItem(key);
        return raw === null ? fallback : raw;
      } catch (err) {
        return fallback;
      }
    },
    set: function (key, value) {
      try {
        global.localStorage.setItem(key, String(value));
        return true;
      } catch (err) {
        return false;
      }
    },
    getInt: function (key, fallback) {
      const raw = this.get(key, null);
      if (raw === null) return fallback;
      const n = parseInt(raw, 10);
      return Number.isFinite(n) && n >= 0 ? n : fallback;
    }
  };

  U.getPath = function (obj, path) {
    const parts = path.split('.');
    let cur = obj;
    for (let i = 0; i < parts.length; i++) {
      if (cur === null || cur === undefined) return undefined;
      cur = cur[parts[i]];
    }
    return cur;
  };

  U.setPath = function (obj, path, value) {
    const parts = path.split('.');
    let cur = obj;
    for (let i = 0; i < parts.length - 1; i++) {
      if (cur[parts[i]] === undefined) cur[parts[i]] = {};
      cur = cur[parts[i]];
    }
    cur[parts[parts.length - 1]] = value;
  };

  U.deepClone = function (obj) {
    return JSON.parse(JSON.stringify(obj));
  };

  U.FONT = '"Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", "Source Han Sans SC", "Heiti SC", "SimHei", sans-serif';
  U.MONO = '"Consolas", "SFMono-Regular", "Menlo", "Courier New", monospace';
  U.font = function (size, weight, mono) {
    return (weight || 700) + ' ' + size + 'px ' + (mono ? U.MONO : U.FONT);
  };

  DMY.Utils = U;
})(window);
