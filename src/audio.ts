// 用 WebAudio 现场合成音效，避免引入音频资源文件
export type SoundName = 'eat' | 'bonus' | 'die' | 'click' | 'pause' | 'start';

interface Note {
  freq: number;
  to?: number;
  dur: number;
  delay?: number;
  type?: OscillatorType;
  gain?: number;
}

const RECIPES: Record<SoundName, Note[]> = {
  eat: [{ freq: 520, to: 780, dur: 0.09, type: 'square', gain: 0.22 }],
  bonus: [
    { freq: 880, dur: 0.08, type: 'triangle' },
    { freq: 1180, dur: 0.08, delay: 0.07, type: 'triangle' },
    { freq: 1560, dur: 0.14, delay: 0.14, type: 'triangle' },
  ],
  die: [
    { freq: 260, to: 60, dur: 0.5, type: 'sawtooth', gain: 0.26 },
    { freq: 120, to: 40, dur: 0.4, delay: 0.05, type: 'square', gain: 0.16 },
  ],
  click: [{ freq: 420, dur: 0.05, type: 'sine', gain: 0.12 }],
  pause: [{ freq: 320, dur: 0.07, type: 'triangle', gain: 0.14 }],
  start: [
    { freq: 440, dur: 0.09, type: 'triangle', gain: 0.18 },
    { freq: 660, dur: 0.12, delay: 0.09, type: 'triangle', gain: 0.18 },
  ],
};

export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private muted = false;

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.6, this.ctx.currentTime, 0.02);
    }
  }

  get isMuted(): boolean {
    return this.muted;
  }

  /** 浏览器要求首次交互后才能出声 */
  unlock(): void {
    this.ensure();
  }

  play(name: SoundName): void {
    const ctx = this.ensure();
    if (!ctx || !this.master || this.muted) return;
    for (const note of RECIPES[name]) this.render(ctx, note);
  }

  private ensure(): AudioContext | null {
    if (!this.ctx) {
      const Ctor = window.AudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.6;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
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

    const peak = note.gain ?? 0.2;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + note.dur);

    osc.connect(gain);
    gain.connect(this.master!);
    osc.start(start);
    osc.stop(start + note.dur + 0.05);
  }
}
