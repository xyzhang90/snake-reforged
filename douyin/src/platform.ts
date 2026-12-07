// 抖音小游戏运行时封装：屏幕信息、本地存储、音效
export interface ScreenSize {
  width: number;
  height: number;
  dpr: number;
}

const FALLBACK_SIZE: ScreenSize = { width: 375, height: 667, dpr: 2 };

export function getScreenSize(): ScreenSize {
  try {
    const info = tt.getSystemInfoSync();
    return {
      width: Math.max(240, info.windowWidth),
      height: Math.max(320, info.windowHeight),
      dpr: Math.min(3, Math.max(1, info.pixelRatio || 1)),
    };
  } catch {
    return FALLBACK_SIZE;
  }
}

export function readJson<T extends object>(key: string, fallback: T): T {
  try {
    const raw = tt.getStorageSync(key) as unknown;
    if (!raw) return fallback;
    const parsed = typeof raw === 'string' ? (JSON.parse(raw) as unknown) : raw;
    if (!parsed || typeof parsed !== 'object') return fallback;
    return { ...fallback, ...(parsed as object) } as T;
  } catch {
    return fallback;
  }
}

export function writeJson(key: string, value: unknown): void {
  try {
    tt.setStorageSync(key, value);
  } catch {
    // 存储失败时仅本次会话有效
  }
}

export function vibrate(): void {
  try {
    tt.vibrateShort?.({ type: 'light' });
  } catch {
    // 部分机型不支持震动
  }
}

export type SoundName = 'eat' | 'bonus' | 'die' | 'click' | 'start';

interface Note {
  freq: number;
  to?: number;
  dur: number;
  delay?: number;
  type?: OscillatorType;
  gain?: number;
}

const RECIPES: Record<SoundName, Note[]> = {
  eat: [{ freq: 520, to: 780, dur: 0.09, type: 'square', gain: 0.18 }],
  bonus: [
    { freq: 880, dur: 0.08, type: 'triangle' },
    { freq: 1180, dur: 0.08, delay: 0.07, type: 'triangle' },
    { freq: 1560, dur: 0.14, delay: 0.14, type: 'triangle' },
  ],
  die: [
    { freq: 260, to: 60, dur: 0.5, type: 'sawtooth', gain: 0.22 },
    { freq: 120, to: 40, dur: 0.4, delay: 0.05, type: 'square', gain: 0.14 },
  ],
  click: [{ freq: 420, dur: 0.05, type: 'sine', gain: 0.1 }],
  start: [
    { freq: 440, dur: 0.09, type: 'triangle', gain: 0.16 },
    { freq: 660, dur: 0.12, delay: 0.09, type: 'triangle', gain: 0.16 },
  ],
};

/** 小游戏端不保证有 WebAudio，缺失时静默降级 */
export class TtSfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private muted: boolean;
  private failed = false;

  constructor(muted: boolean) {
    this.muted = muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.55;
  }

  play(name: SoundName): void {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    try {
      for (const note of RECIPES[name]) this.render(ctx, note);
    } catch {
      // 音效失败不影响游戏
    }
  }

  private ensure(): AudioContext | null {
    if (this.failed) return null;
    if (!this.ctx) {
      try {
        if (typeof tt.createWebAudioContext !== 'function') {
          this.failed = true;
          return null;
        }
        this.ctx = tt.createWebAudioContext();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.55;
        this.master.connect(this.ctx.destination);
      } catch {
        this.failed = true;
        this.ctx = null;
        this.master = null;
        return null;
      }
    }
    try {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch {
      // 忽略
    }
    return this.ctx;
  }

  private render(ctx: AudioContext, note: Note): void {
    const start = ctx.currentTime + (note.delay ?? 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = note.type ?? 'square';
    osc.frequency.setValueAtTime(note.freq, start);
    if (note.to !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, note.to), start + note.dur);
    }

    const peak = note.gain ?? 0.16;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + note.dur);

    osc.connect(gain);
    gain.connect(this.master!);
    osc.start(start);
    osc.stop(start + note.dur + 0.05);
  }
}
