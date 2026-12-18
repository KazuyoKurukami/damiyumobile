/* 定长对象池：运行期不新建子弹/敌机/粒子对象，避免频繁 GC */
(function (global) {
  'use strict';
  const DMY = (global.DMY = global.DMY || {});

  class Pool {
    constructor(size, factory) {
      this.size = size;
      this.items = new Array(size);
      this.free = new Array(size);
      this.activeCount = 0;
      for (let i = 0; i < size; i++) {
        const item = factory(i);
        item.__index = i;
        item.active = false;
        this.items[i] = item;
        this.free[i] = i;
      }
    }

    obtain() {
      if (this.free.length === 0) return null;
      const idx = this.free.pop();
      const item = this.items[idx];
      item.active = true;
      this.activeCount++;
      return item;
    }

    release(item) {
      if (!item || !item.active) return;
      item.active = false;
      this.activeCount--;
      this.free.push(item.__index);
    }

    releaseAll() {
      for (let i = 0; i < this.size; i++) {
        const item = this.items[i];
        if (item.active) {
          item.active = false;
          this.free.push(i);
        }
      }
      this.activeCount = 0;
    }
  }

  DMY.Pool = Pool;
})(window);
