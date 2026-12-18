/* 资源加载器：按 Manifest.images 的相对路径加载 PNG，并生成白闪帧与柔光贴图 */
(function (global) {
  'use strict';
  const DMY = (global.DMY = global.DMY || {});

  function hexToRgb(hex) {
    let h = String(hex || '#ffffff').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const n = parseInt(h, 16);
    if (!Number.isFinite(n)) return [255, 255, 255];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  class AssetStore {
    constructor(manifest) {
      this.manifest = manifest;
      this.images = {};
      this.flash = {};
      this.glow = {};
      this.failed = [];
      this.warnings = [];
      this.loadedCount = 0;
      this.total = Object.keys(manifest.images).length;
    }

    load(onProgress) {
      const self = this;
      const keys = Object.keys(this.manifest.images);
      return new Promise(function (resolve) {
        if (keys.length === 0) {
          resolve(self);
          return;
        }
        let remaining = keys.length;

        function done() {
          remaining--;
          if (onProgress) onProgress(self.loadedCount, self.total);
          if (remaining === 0) {
            self._buildDerived();
            resolve(self);
          }
        }

        keys.forEach(function (key) {
          const def = self.manifest.images[key];
          const img = new Image();
          img.onload = function () {
            if (img.naturalWidth !== def.w || img.naturalHeight !== def.h) {
              self.warnings.push(
                key + ': expected ' + def.w + 'x' + def.h + ', got ' + img.naturalWidth + 'x' + img.naturalHeight
              );
            }
            self.images[key] = img;
            self.loadedCount++;
            done();
          };
          img.onerror = function () {
            self.failed.push(key + ' -> ' + def.src);
            done();
          };
          img.src = def.src;
        });
      });
    }

    _buildDerived() {
      const self = this;
      /* 受击/爆炸时的纯白剪影，用于命中闪白 */
      Object.keys(this.images).forEach(function (key) {
        const img = self.images[key];
        if (img.width > 80 || img.height > 80) return;
        const c = document.createElement('canvas');
        c.width = img.width;
        c.height = img.height;
        const g = c.getContext('2d');
        g.imageSmoothingEnabled = false;
        g.drawImage(img, 0, 0);
        g.globalCompositeOperation = 'source-atop';
        g.fillStyle = '#ffffff';
        g.fillRect(0, 0, c.width, c.height);
        self.flash[key] = c;
      });

      function makeGlow(hex) {
        const c = document.createElement('canvas');
        c.width = 64;
        c.height = 64;
        const g = c.getContext('2d');
        const rgb = hexToRgb(hex);
        const grad = g.createRadialGradient(32, 32, 2, 32, 32, 31);
        grad.addColorStop(0, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0.55)');
        grad.addColorStop(0.45, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0.22)');
        grad.addColorStop(1, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, 64, 64);
        return c;
      }

      const manifest = this.manifest;
      this.glow.player = makeGlow(manifest.player.glow);
      Object.keys(manifest.enemyTypes).forEach(function (type) {
        const def = manifest.enemyTypes[type];
        self.glow[type] = makeGlow(def.glow);
      });

    }

    img(key) {
      return this.images[key] || null;
    }

    flashImg(key) {
      return this.flash[key] || null;
    }

    glowImg(key) {
      return this.glow[key] || null;
    }

  }

  DMY.AssetStore = AssetStore;
})(window);
