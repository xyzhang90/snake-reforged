// 固定 390×844 视口的预览运行时，仅用于导出截图/素材（软著说明书、商店图）
// 与 tt-shim.js 的区别：不依赖真实窗口尺寸，页面永远按 390×844 的竖屏手机来排版
(() => {
  const W = 390;
  const H = 844;

  document.documentElement.style.cssText = 'margin:0;height:100%;background:#0b0f18';
  document.body.style.cssText = `margin:0;padding:0;width:${W}px;height:${H}px;overflow:hidden;background:#05070f`;

  const root = document.createElement('div');
  root.style.cssText = `position:relative;width:${W}px;height:${H}px;overflow:hidden;background:#05070f`;
  document.body.appendChild(root);

  let mainCanvas = null;
  const listeners = { start: [], end: [] };
  const toTouch = (e) => ({ clientX: e.clientX, clientY: e.clientY, identifier: 0 });

  window.tt = {
    createCanvas() {
      const canvas = document.createElement('canvas');
      if (!mainCanvas) {
        mainCanvas = canvas;
        canvas.style.cssText = `display:block;width:${W}px;height:${H}px`;
        root.appendChild(canvas);
      }
      return canvas;
    },
    getSystemInfoSync() {
      return { windowWidth: W, windowHeight: H, pixelRatio: 2 };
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

  root.addEventListener('touchstart', (e) => {
    e.preventDefault();
    emit('start', toTouch(e.touches[0]));
  }, { passive: false });
  root.addEventListener('touchend', (e) => {
    e.preventDefault();
    emit('end', toTouch(e.changedTouches[0]));
  }, { passive: false });

  let pressed = false;
  root.addEventListener('mousedown', (e) => {
    pressed = true;
    const r = root.getBoundingClientRect();
    emit('start', { clientX: e.clientX - r.left, clientY: e.clientY - r.top, identifier: 0 });
  });
  window.addEventListener('mouseup', (e) => {
    if (!pressed) return;
    pressed = false;
    const r = root.getBoundingClientRect();
    emit('end', { clientX: e.clientX - r.left, clientY: e.clientY - r.top, identifier: 0 });
  });

  const params = new URLSearchParams(location.search);

  // 截图用：?seed=1 预置一份带历史成绩的存档，方便导出「排行榜」界面
  if (params.get('seed')) {
    const day = 86400000;
    const now = Date.now();
    localStorage.setItem(
      'snakeReforged.douyin.v1',
      JSON.stringify({
        best: 860,
        games: 42,
        difficulty: 'hard',
        wrap: false,
        muted: false,
        scores: [
          { score: 860, difficulty: 'hell', at: now - day * 1 },
          { score: 640, difficulty: 'hard', at: now - day * 2 },
          { score: 520, difficulty: 'hard', at: now - day * 3 },
          { score: 410, difficulty: 'normal', at: now - day * 6 },
          { score: 300, difficulty: 'normal', at: now - day * 9 },
          { score: 220, difficulty: 'easy', at: now - day * 12 },
        ],
      }),
    );
  }
  const fireAt = (raw, run) => {
    const [body, delay] = raw.split('@');
    const nums = body.split(',').map(Number);
    if (nums.some((n) => !Number.isFinite(n))) return;
    setTimeout(() => run(...nums), Number(delay) || 800);
  };
  params.getAll('tap').forEach((raw) => {
    fireAt(raw, (x, y) => {
      emit('start', { clientX: x, clientY: y, identifier: 0 });
      emit('end', { clientX: x, clientY: y, identifier: 0 });
    });
  });
  params.getAll('swipe').forEach((raw) => {
    fireAt(raw, (x1, y1, x2, y2) => {
      emit('start', { clientX: x1, clientY: y1, identifier: 0 });
      emit('end', { clientX: x2, clientY: y2, identifier: 0 });
    });
  });
})();
