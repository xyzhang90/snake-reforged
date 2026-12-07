/**
 * 无头冒烟测试：在没有 window / document 的 Node 里加载 douyin/game.js 构建产物，
 * 用桩件模拟 tt 运行时，验证「能启动 → 菜单能绘制 → 点开游戏 → 滑动转向」全程不抛错。
 *
 * 跑之前先 npm run build:douyin。只依赖 node 内置模块，可放进 CI。
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const bundle = readFileSync(resolve(root, 'game.js'), 'utf8');

/** 记录所有 fillText 的文本，用来判断当前画的是哪一屏 */
const texts = [];
let lastPaint = [];

function makeGradient() {
  return { addColorStop() {} };
}

function makeCtx() {
  const state = Object.create(null);
  return new Proxy(state, {
    get(target, key) {
      if (key in target) return target[key];
      if (typeof key === 'symbol') return undefined;
      return (...args) => {
        if (key === 'fillText') {
          texts.push(String(args[0]));
          lastPaint.push(String(args[0]));
        }
        if (key === 'createLinearGradient' || key === 'createRadialGradient' || key === 'createPattern') {
          return makeGradient();
        }
        if (key === 'measureText') return { width: 12 };
        if (key === 'getImageData') return { data: new Uint8ClampedArray(4) };
        return undefined;
      };
    },
    set(target, key, value) {
      target[key] = value;
      return true;
    },
  });
}

const canvases = [];

function makeCanvas() {
  const ctx = makeCtx();
  const canvas = { width: 1, height: 1, getContext: () => ctx };
  canvases.push(canvas);
  return canvas;
}

const storage = new Map();
const handlers = { touchStart: null, touchEnd: null, hide: null };
let pendingFrame = null;
let vibrated = 0;

const tt = {
  getSystemInfoSync: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 3 }),
  createCanvas: () => makeCanvas(),
  getStorageSync: (key) => storage.get(key),
  setStorageSync: (key, value) => storage.set(key, value),
  vibrateShort: () => {
    vibrated += 1;
  },
  // 故意不提供 createWebAudioContext：验证宿主没 WebAudio 时能静音降级
  onTouchStart: (fn) => (handlers.touchStart = fn),
  onTouchEnd: (fn) => (handlers.touchEnd = fn),
  onHide: (fn) => (handlers.hide = fn),
};

const sandbox = {
  tt,
  console,
  performance,
  setTimeout,
  clearTimeout,
  Math,
  Date,
  JSON,
  requestAnimationFrame: (cb) => {
    pendingFrame = cb;
  },
};

vm.createContext(sandbox);
assert.equal(typeof sandbox.window, 'undefined');
assert.equal(typeof sandbox.document, 'undefined');

vm.runInContext(bundle, sandbox, { filename: 'douyin/game.js' });

function pump(frames) {
  lastPaint = [];
  for (let i = 0; i < frames; i++) {
    const cb = pendingFrame;
    pendingFrame = null;
    assert.equal(typeof cb, 'function', '主循环没有继续请求下一帧');
    cb();
    assert.ok(pendingFrame !== null || i === frames - 1, '主循环中断');
  }
  return lastPaint;
}

function tap(x, y) {
  handlers.touchStart({ touches: [{ clientX: x, clientY: y }] });
  handlers.touchEnd({ changedTouches: [{ clientX: x, clientY: y }] });
}

function swipe(x1, y1, x2, y2) {
  handlers.touchStart({ touches: [{ clientX: x1, clientY: y1 }] });
  handlers.touchEnd({ changedTouches: [{ clientX: x2, clientY: y2 }] });
}

const results = [];
function check(name, fn) {
  fn();
  results.push(`  ✓ ${name}`);
}

// 1. 启动 + 菜单
pump(90);
check('启动后绘制菜单标题', () => assert.ok(texts.includes('蛇行重铸'), '菜单没画出来'));
check('启动后绘制难度与开始按钮', () => {
  assert.ok(texts.includes('开始游戏'));
  assert.ok(texts.includes('难度'));
});

// 2. 点「开始游戏」（390×844 竖屏下按钮中心约 195,584）
tap(195, 584);
const playPaint = pump(40);
check('点开始后切到游戏画面', () => {
  assert.ok(!playPaint.includes('蛇行重铸'), '还停在菜单');
  assert.ok(playPaint.length > 0, '游戏画面没有任何文字');
});

// 3. 游戏中滑动转向 + 连点，不应抛错
swipe(120, 420, 240, 420);
pump(20);
swipe(120, 420, 120, 300);
pump(20);
tap(195, 300);
check('滑动/点按不抛错', () => assert.ok(true));

// 4. 触发切后台：应自动暂停而不是崩溃
handlers.hide();
pump(30);
check('切后台自动暂停', () => assert.ok(lastPaint.includes('已暂停'), '没进入暂停界面'));

// 5. 首个画布按 390×844、dpr 3 申请像素尺寸
check('画布按 dpr 申请像素尺寸', () => {
  assert.equal(canvases[0].width, 390 * 3);
  assert.equal(canvases[0].height, 844 * 3);
  assert.ok(canvases.length >= 2, '应创建屏幕画布与离屏画布');
});

console.log('抖音小游戏无头冒烟：');
console.log(results.join('\n'));
console.log(`  存储写入 ${storage.size} 个 key，震动 ${vibrated} 次`);
console.log('全部通过');
