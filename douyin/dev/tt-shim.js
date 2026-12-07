// 浏览器里模拟抖音小游戏的 tt 运行时，仅用于本地预览调试
(() => {
  const root = document.createElement('div');
  root.style.cssText = 'position:fixed;inset:0;overflow:hidden;background:#05070f';
  document.body.appendChild(root);

  let mainCanvas = null;
  const listeners = { start: [], end: [] };

  const toTouch = (e) => ({ clientX: e.clientX, clientY: e.clientY, identifier: 0 });

  window.tt = {
    createCanvas() {
      const canvas = document.createElement('canvas');
      if (!mainCanvas) {
        mainCanvas = canvas;
        canvas.style.cssText = 'display:block;width:100%;height:100%';
        root.appendChild(canvas);
      }
      return canvas;
    },
    getSystemInfoSync() {
      return {
        windowWidth: root.clientWidth || window.innerWidth,
        windowHeight: root.clientHeight || window.innerHeight,
        pixelRatio: Math.min(2, window.devicePixelRatio || 1),
      };
    },
    setStorageSync(key, value) {
      localStorage.setItem(key, JSON.stringify(value));
    },
    getStorageSync(key) {
      const raw = localStorage.getItem(key);
      if (raw === null) return '';
      try {
        return JSON.parse(raw);
      } catch {
        return raw;
      }
    },
    onTouchStart(cb) {
      listeners.start.push(cb);
    },
    onTouchEnd(cb) {
      listeners.end.push(cb);
    },
    onShow() {},
    onHide() {},
    vibrateShort() {},
  };

  const emit = (type, touch) => {
    const event = { touches: type === 'end' ? [] : [touch], changedTouches: [touch] };
    listeners[type].forEach((cb) => cb(event));
  };

  root.addEventListener(
    'touchstart',
    (e) => {
      e.preventDefault();
      emit('start', toTouch(e.touches[0]));
    },
    { passive: false },
  );
  root.addEventListener(
    'touchend',
    (e) => {
      e.preventDefault();
      emit('end', toTouch(e.changedTouches[0]));
    },
    { passive: false },
  );

  // 桌面浏览器用鼠标模拟点按与滑动
  let pressed = false;
  root.addEventListener('mousedown', (e) => {
    pressed = true;
    emit('start', toTouch(e));
  });
  window.addEventListener('mouseup', (e) => {
    if (!pressed) return;
    pressed = false;
    emit('end', toTouch(e));
  });

  // 自动化调试用：?tap=x,y@800 或 ?swipe=x1,y1,x2,y2@1200
  const params = new URLSearchParams(location.search);
  const fireAt = (raw, run) => {
    const [body, delay] = raw.split('@');
    const nums = body.split(',').map(Number);
    if (nums.some((n) => !Number.isFinite(n))) return;
    setTimeout(() => run(...nums), Number(delay) || 800);
  };
  params.getAll('tap').forEach((raw) => {
    fireAt(raw, (x, y) => {
      const touch = { clientX: x, clientY: y, identifier: 0 };
      emit('start', touch);
      emit('end', touch);
    });
  });
  params.getAll('swipe').forEach((raw) => {
    fireAt(raw, (x1, y1, x2, y2) => {
      emit('start', { clientX: x1, clientY: y1, identifier: 0 });
      emit('end', { clientX: x2, clientY: y2, identifier: 0 });
    });
  });
})();
