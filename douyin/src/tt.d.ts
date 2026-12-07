// 抖音小游戏宿主 API 的最小类型声明，只覆盖本项目用到的部分
interface TtSystemInfo {
  windowWidth: number;
  windowHeight: number;
  pixelRatio: number;
}

interface TtTouch {
  clientX: number;
  clientY: number;
  identifier: number;
}

interface TtTouchEvent {
  touches: TtTouch[];
  changedTouches: TtTouch[];
}

interface TtApi {
  createCanvas(): HTMLCanvasElement;
  getSystemInfoSync(): TtSystemInfo;
  setStorageSync(key: string, data: unknown): void;
  getStorageSync(key: string): unknown;
  onTouchStart(listener: (event: TtTouchEvent) => void): void;
  onTouchEnd(listener: (event: TtTouchEvent) => void): void;
  onShow(listener: () => void): void;
  onHide(listener: () => void): void;
  vibrateShort?(options?: { type?: 'light' | 'medium' | 'heavy' }): void;
  createWebAudioContext?(): AudioContext;
}

declare const tt: TtApi;
