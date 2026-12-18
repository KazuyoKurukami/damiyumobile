/* 键盘 + 指针 + 手机虚拟按键输入
 * 动作映射集中在这里；菜单/按钮点击使用画布内的逻辑坐标。
 * 虚拟按键（#touch-controls 内带 data-dmy-action 的按钮）复用同一套动作名，
 * 因此游戏逻辑无需区分输入来自键盘还是触屏。
 */
(function (global) {
  'use strict';
  const DMY = (global.DMY = global.DMY || {});

  const CODE_TO_ACTION = {
    ArrowLeft: 'left',
    KeyA: 'left',
    ArrowRight: 'right',
    KeyD: 'right',
    KeyJ: 'fire',
    KeyK: 'slash',
    KeyL: 'spread',
    KeyU: 'skill',
    KeyI: 'shield',
    KeyO: 'eat',
    KeyP: 'pause',
    KeyR: 'restart',
    KeyH: 'hardcore',
    Escape: 'back',
    KeyT: 'back',
    KeyM: 'mute'
  };

  const ACTION_CODES = {};
  Object.keys(CODE_TO_ACTION).forEach(function (code) {
    const action = CODE_TO_ACTION[code];
    if (!ACTION_CODES[action]) ACTION_CODES[action] = [];
    ACTION_CODES[action].push(code);
  });

  function isEditableTarget(target) {
    if (!target || !target.tagName) return false;
    const tag = target.tagName.toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || tag === 'button') return true;
    return !!target.isContentEditable;
  }

  class Input {
    constructor(canvas, width, height) {
      this.canvas = canvas;
      this.width = width;
      this.height = height;
      this.downCodes = new Set();
      /* 左右同时按下（或某个方向键的 keyup 丢失）时的最后有效方向，避免自机被互相抵消而卡住 */
      this.lastMoveDir = 0;
      this.pressed = Object.create(null);
      this.pointer = { x: 0, y: 0 };
      this.onGesture = null;
      /* 手机虚拟按键：virtualHeld 保存当前按住的虚拟动作，_virtualPointers 记录每个触点对应的动作 */
      this.virtualHeld = new Set();
      this._virtualPointers = new Map();
      this._bind();
      this._bindVirtualControls();
      this._bindStick();
    }

    _bind() {
      const self = this;

      global.addEventListener('keydown', function (e) {
        if (isEditableTarget(e.target)) return;
        const action = CODE_TO_ACTION[e.code];
        if (!action) return;
        if (e.code === 'Space' || e.code === 'ArrowLeft' || e.code === 'ArrowRight' ||
            e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'Tab') {
          e.preventDefault();
        }
        const alreadyDown = self.downCodes.has(e.code);
        self.downCodes.add(e.code);
        if ((action === 'left' || action === 'right') && (!alreadyDown || self.lastMoveDir === 0)) {
          self.lastMoveDir = action === 'left' ? -1 : 1;
        }
        if (!e.repeat) {
          self.pressed[action] = true;
          if (self.onGesture) self.onGesture();
        }
      }, { passive: false });

      global.addEventListener('keyup', function (e) {
        self.downCodes.delete(e.code);
        const action = CODE_TO_ACTION[e.code];
        if (action === 'left' || action === 'right') self._resolveMoveDir();
      });

      global.addEventListener('blur', function () {
        self.clearHeld();
      });

      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', function () {
          if (document.hidden) self.clearHeld();
        });
      }

      this.canvas.addEventListener('pointerdown', function (e) {
        if (e.button !== undefined && e.button !== 0) return;
        e.preventDefault();
        /* 从调参输入框点回画面时，把焦点还给画布，保证方向键 / J 立刻生效 */
        const active = document.activeElement;
        if (active && active !== self.canvas && isEditableTarget(active) && active.blur) active.blur();
        try { self.canvas.focus({ preventScroll: true }); } catch (err) { /* 忽略旧浏览器 */ }
        const rect = self.canvas.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        self.pointer.x = (e.clientX - rect.left) * self.width / rect.width;
        self.pointer.y = (e.clientY - rect.top) * self.height / rect.height;
        self.pressed.pointer = true;
        if (self.onGesture) self.onGesture();
      }, { passive: false });

      this.canvas.addEventListener('contextmenu', function (e) {
        e.preventDefault();
      });
    }

    _bindVirtualControls() {
      const self = this;
      if (typeof document === 'undefined') return;
      const buttons = document.querySelectorAll('[data-dmy-action]');
      if (!buttons.length) return;

      function releasePointer(pointerId) {
        const action = self._virtualPointers.get(pointerId);
        if (action === undefined) return;
        self._virtualPointers.delete(pointerId);
        let stillHeld = false;
        self._virtualPointers.forEach(function (a) {
          if (a === action) stillHeld = true;
        });
        if (!stillHeld) {
          self.virtualHeld.delete(action);
          if (action === 'left' || action === 'right') self._resolveMoveDir();
        }
        /* 同动作还有别的触点按着时保持按下样式，否则全部取消 */
        buttons.forEach(function (b) {
          if (b.getAttribute('data-dmy-action') === action) b.classList.toggle('is-pressed', stillHeld);
        });
      }

      buttons.forEach(function (btn) {
        const action = btn.getAttribute('data-dmy-action');
        btn.addEventListener('pointerdown', function (e) {
          if (e.pointerType === 'mouse' && e.button !== undefined && e.button !== 0) return;
          e.preventDefault();
          const alreadyHeld = self.virtualHeld.has(action);
          self.virtualHeld.add(action);
          self._virtualPointers.set(e.pointerId, action);
          btn.classList.add('is-pressed');
          try { btn.setPointerCapture(e.pointerId); } catch (err) { /* 旧浏览器忽略 */ }
          if ((action === 'left' || action === 'right') && (!alreadyHeld || self.lastMoveDir === 0)) {
            self.lastMoveDir = action === 'left' ? -1 : 1;
          }
          if (!alreadyHeld) {
            self.pressed[action] = true;
            if (self.onGesture) self.onGesture();
          }
        }, { passive: false });

        btn.addEventListener('pointerup', function (e) { releasePointer(e.pointerId); });
        btn.addEventListener('pointercancel', function (e) { releasePointer(e.pointerId); });
        btn.addEventListener('lostpointercapture', function (e) { releasePointer(e.pointerId); });
        btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      });

      /* 兜底：触点在任何位置抬起都释放，避免按键卡住 */
      document.addEventListener('pointerup', function (e) { releasePointer(e.pointerId); });
      document.addEventListener('pointercancel', function (e) { releasePointer(e.pointerId); });
    }

    /* 横向类比摇杆：按住不放、左右滑动即可持续改变移动方向（无需抬手切换左右） */
    _bindStick() {
      const self = this;
      if (typeof document === 'undefined') return;
      const stick = document.getElementById('touch-stick');
      if (!stick) return;
      const knob = document.getElementById('touch-stick-knob');
      this._stick = stick;
      this._stickKnob = knob;
      this._stickPointer = null;
      this._stickStartX = 0;
      this._stickMax = 24;
      this._stickDead = 10;
      this._stickDir = 0;

      function setDir(dir) {
        if (dir === self._stickDir) return;
        self._stickDir = dir;
        self.virtualHeld.delete('left');
        self.virtualHeld.delete('right');
        if (dir < 0) self.virtualHeld.add('left');
        else if (dir > 0) self.virtualHeld.add('right');
        self._resolveMoveDir();
        stick.classList.toggle('dir-left', dir < 0);
        stick.classList.toggle('dir-right', dir > 0);
        stick.setAttribute('aria-valuenow', String(dir));
      }

      function setKnob(dx) {
        stick.style.setProperty('--stick-x', dx.toFixed(1) + 'px');
      }

      function updateFromX(clientX) {
        const dx = clientX - self._stickStartX;
        const clamped = Math.max(-self._stickMax, Math.min(self._stickMax, dx));
        setKnob(clamped);
        setDir(clamped <= -self._stickDead ? -1 : (clamped >= self._stickDead ? 1 : 0));
      }

      function release(pointerId) {
        if (self._stickPointer === null || pointerId !== self._stickPointer) return;
        self._stickPointer = null;
        setDir(0);
        setKnob(0);
        stick.classList.remove('is-active');
      }

      stick.addEventListener('pointerdown', function (e) {
        if (e.pointerType === 'mouse' && e.button !== undefined && e.button !== 0) return;
        e.preventDefault();
        if (self._stickPointer !== null) return;
        const rect = stick.getBoundingClientRect();
        const knobW = knob ? knob.getBoundingClientRect().width : 44;
        self._stickPointer = e.pointerId;
        self._stickStartX = e.clientX;
        self._stickMax = Math.max(6, rect.width / 2 - knobW / 2 - 8);
        self._stickDead = Math.max(8, Math.min(18, rect.width * 0.085));
        stick.classList.add('is-active');
        try { stick.setPointerCapture(e.pointerId); } catch (err) { /* 旧浏览器忽略 */ }
        setKnob(0);
        setDir(0);
        if (self.onGesture) self.onGesture();
      }, { passive: false });

      stick.addEventListener('pointermove', function (e) {
        if (e.pointerId !== self._stickPointer) return;
        e.preventDefault();
        updateFromX(e.clientX);
      }, { passive: false });

      stick.addEventListener('pointerup', function (e) { release(e.pointerId); });
      stick.addEventListener('pointercancel', function (e) { release(e.pointerId); });
      stick.addEventListener('lostpointercapture', function (e) { release(e.pointerId); });
      stick.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      /* 兜底：触点移出摇杆或在别处抬起时也能持续跟踪 / 释放 */
      document.addEventListener('pointermove', function (e) {
        if (e.pointerId === self._stickPointer) updateFromX(e.clientX);
      });
      document.addEventListener('pointerup', function (e) { release(e.pointerId); });
      document.addEventListener('pointercancel', function (e) { release(e.pointerId); });
    }

    isDown(action) {
      return this._anyDown(action);
    }

    _anyDown(action) {
      if (this.virtualHeld && this.virtualHeld.has(action)) return true;
      const codes = ACTION_CODES[action];
      if (!codes) return false;
      for (let i = 0; i < codes.length; i++) {
        if (this.downCodes.has(codes[i])) return true;
      }
      return false;
    }

    _resolveMoveDir() {
      const left = this._anyDown('left');
      const right = this._anyDown('right');
      if (!left && !right) this.lastMoveDir = 0;
      else if (!right) this.lastMoveDir = -1;
      else if (!left) this.lastMoveDir = 1;
      /* 两边都还按着时保留最后按下的方向 */
    }

    moveDir() {
      const left = this._anyDown('left');
      const right = this._anyDown('right');
      if (left && right) return this.lastMoveDir !== 0 ? this.lastMoveDir : 1;
      if (left) return -1;
      if (right) return 1;
      return 0;
    }

    wasPressed(action) {
      return !!this.pressed[action];
    }

    consumePointer() {
      if (!this.pressed.pointer) return null;
      this.pressed.pointer = false;
      return this.pointer;
    }

    endFrame() {
      for (const k in this.pressed) {
        if (this.pressed[k]) this.pressed[k] = false;
      }
    }

    clearHeld() {
      this.downCodes.clear();
      if (this.virtualHeld) this.virtualHeld.clear();
      if (this._virtualPointers) this._virtualPointers.clear();
      if (typeof document !== 'undefined') {
        const pressedBtns = document.querySelectorAll('[data-dmy-action].is-pressed');
        for (let i = 0; i < pressedBtns.length; i++) pressedBtns[i].classList.remove('is-pressed');
      }
      /* 摇杆复位，避免切后台 / 失焦后圆点停在一边或方向卡住 */
      if (this._stick) {
        this._stickPointer = null;
        this._stickDir = 0;
        this._stick.style.setProperty('--stick-x', '0px');
        this._stick.setAttribute('aria-valuenow', '0');
        this._stick.classList.remove('is-active', 'dir-left', 'dir-right');
      }
      this.lastMoveDir = 0;
    }
  }

  Input.CODE_TO_ACTION = CODE_TO_ACTION;
  DMY.Input = Input;
})(window);
