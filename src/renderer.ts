import type { BonusFood, Dir, Point, Status } from './game';

export interface RenderState {
  snake: Point[];
  prev: Point[];
  /** 0~1，当前 tick 的进度，用于平滑插值 */
  alpha: number;
  dir: Dir;
  food: Point;
  bonus: BonusFood | null;
  obstacles: readonly Point[];
  combo: number;
  now: number;
  status: Status;
  /** 网格列数 */
  cols: number;
  /** 网格行数 */
  rows: number;
}

/** 自定义画布尺寸，小游戏环境没有 DOM 时使用 */
export interface RenderSize {
  width: number;
  height: number;
  dpr: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
}

interface Ring {
  x: number;
  y: number;
  life: number;
  max: number;
  color: string;
  radius: number;
}

const BODY_HEAD_HUE = 168;
const BODY_TAIL_HUE = 288;

export class Renderer {
  private readonly ctx: CanvasRenderingContext2D;
  private particles: Particle[] = [];
  private rings: Ring[] = [];
  private shakeAmp = 0;
  private flashAlpha = 0;
  private flashColor = '#ef4444';
  private cssW = 0;
  private cssH = 0;
  private dpr = 1;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly sizeProvider?: () => RenderSize,
  ) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('浏览器不支持 Canvas 2D');
    this.ctx = ctx;
  }

  /** 主循环每帧调用 */
  draw(state: RenderState, dt: number): void {
    this.syncSize();
    this.update(dt);

    const ctx = this.ctx;
    const { cssW, cssH } = this;
    const cell = cssW / Math.max(1, state.cols);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    this.drawBackground(cssW, cssH, cell, state.cols, state.rows);

    ctx.save();
    if (this.shakeAmp > 0.2) {
      ctx.translate(
        (Math.random() - 0.5) * this.shakeAmp,
        (Math.random() - 0.5) * this.shakeAmp,
      );
    }

    this.drawObstacles(state.obstacles, cell);
    this.drawFood(state.food, cell, state.now);
    if (state.bonus) this.drawBonus(state.bonus, cell, state.now);
    this.drawSnake(state, cell);
    this.drawParticles(cell);
    this.drawRings(cell);
    ctx.restore();

    this.drawBorder(cssW, cssH, state);

    if (this.flashAlpha > 0.01) {
      ctx.globalAlpha = this.flashAlpha;
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, cssW, cssH);
      ctx.globalAlpha = 1;
    }
  }

  burst(x: number, y: number, color: string, count = 14): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.5 + Math.random() * 4.5;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.45 + Math.random() * 0.35,
        max: 0.8,
        size: 0.8 + Math.random() * 2.2,
        color,
      });
    }
    this.rings.push({ x, y, life: 0.4, max: 0.4, color, radius: 0.2 });
  }

  explosion(x: number, y: number): void {
    this.burst(x, y, '#f87171', 26);
    this.burst(x, y, '#fbbf24', 16);
    this.shakeAmp = 14;
    this.flash('#ef4444', 0.55);
  }

  shake(amount: number): void {
    this.shakeAmp = Math.max(this.shakeAmp, amount);
  }

  flash(color: string, alpha = 0.35): void {
    this.flashColor = color;
    this.flashAlpha = Math.max(this.flashAlpha, alpha);
  }

  clearEffects(): void {
    this.particles = [];
    this.rings = [];
    this.shakeAmp = 0;
    this.flashAlpha = 0;
  }

  private update(dt: number): void {
    const step = Math.min(dt, 60) / 1000;
    this.particles = this.particles.filter((p) => {
      p.life -= step;
      if (p.life <= 0) return false;
      p.x += p.vx * step;
      p.y += p.vy * step;
      p.vx *= 0.94;
      p.vy = p.vy * 0.94 + 1.6 * step;
      return true;
    });
    this.rings = this.rings.filter((r) => {
      r.life -= step;
      r.radius += step * 14;
      return r.life > 0;
    });
    this.shakeAmp *= 0.88;
    this.flashAlpha *= 0.9;
  }

  /** 没有外部尺寸来源时自己量画布；小游戏运行时没有 DOM，退回到画布像素尺寸 */
  private measureCanvas(): RenderSize {
    const hasDom = typeof window !== 'undefined' && typeof this.canvas.getBoundingClientRect === 'function';
    if (!hasDom) {
      return { width: this.canvas.width || 1, height: this.canvas.height || 1, dpr: 1 };
    }
    const rect = this.canvas.getBoundingClientRect();
    return { width: rect.width, height: rect.height, dpr: Math.min(2, window.devicePixelRatio || 1) };
  }

  private syncSize(): void {
    const size = this.sizeProvider ? this.sizeProvider() : this.measureCanvas();
    const dpr = Math.max(1, size.dpr);
    const w = Math.max(1, Math.round(size.width));
    const h = Math.max(1, Math.round(size.height));
    if (this.cssW !== w || this.cssH !== h || this.dpr !== dpr) {
      this.cssW = w;
      this.cssH = h;
      this.dpr = dpr;
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
    }
  }

  private drawBackground(w: number, h: number, cell: number, cols: number, rows: number): void {
    const ctx = this.ctx;
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#080c17');
    bg.addColorStop(0.55, '#0a1120');
    bg.addColorStop(1, '#0d0a1b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(94, 234, 212, 0.06)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 1; x < cols; x++) {
      ctx.moveTo(Math.round(x * cell) + 0.5, 0);
      ctx.lineTo(Math.round(x * cell) + 0.5, h);
    }
    for (let y = 1; y < rows; y++) {
      ctx.moveTo(0, Math.round(y * cell) + 0.5);
      ctx.lineTo(w, Math.round(y * cell) + 0.5);
    }
    ctx.stroke();

    const glow = ctx.createRadialGradient(w * 0.5, h * 0.45, cell, w * 0.5, h * 0.5, w * 0.7);
    glow.addColorStop(0, 'rgba(34, 211, 238, 0.05)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0.25)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
  }

  private drawBorder(w: number, h: number, state: RenderState): void {
    const ctx = this.ctx;
    const alive = state.status !== 'dead';
    ctx.save();
    ctx.lineWidth = 2;
    ctx.strokeStyle = alive ? 'rgba(34, 211, 238, 0.55)' : 'rgba(248, 113, 113, 0.75)';
    ctx.shadowColor = alive ? 'rgba(34, 211, 238, 0.8)' : 'rgba(248, 113, 113, 0.9)';
    ctx.shadowBlur = alive ? 18 : 26;
    this.roundRect(1, 1, w - 2, h - 2, 12);
    ctx.stroke();
    ctx.restore();
  }

  private drawObstacles(cells: readonly Point[], cell: number): void {
    const ctx = this.ctx;
    ctx.save();
    for (const c of cells) {
      const x = c.x * cell;
      const y = c.y * cell;
      const pad = cell * 0.08;
      const grad = ctx.createLinearGradient(x, y, x + cell, y + cell);
      grad.addColorStop(0, '#1c2436');
      grad.addColorStop(1, '#121a2a');
      ctx.fillStyle = grad;
      this.roundRect(x + pad, y + pad, cell - pad * 2, cell - pad * 2, cell * 0.18);
      ctx.fill();
      ctx.strokeStyle = 'rgba(251, 113, 133, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.strokeStyle = 'rgba(251, 113, 133, 0.22)';
      ctx.beginPath();
      ctx.moveTo(x + cell * 0.28, y + cell * 0.72);
      ctx.lineTo(x + cell * 0.72, y + cell * 0.28);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawFood(food: Point, cell: number, now: number): void {
    const ctx = this.ctx;
    const cx = (food.x + 0.5) * cell;
    const cy = (food.y + 0.5) * cell;
    const pulse = 0.34 + Math.sin(now / 220) * 0.035;
    const radius = cell * pulse;

    ctx.save();
    ctx.shadowColor = 'rgba(251, 146, 60, 0.9)';
    ctx.shadowBlur = cell * 0.8;
    const grad = ctx.createRadialGradient(cx - radius * 0.3, cy - radius * 0.3, radius * 0.15, cx, cy, radius);
    grad.addColorStop(0, '#fde68a');
    grad.addColorStop(0.55, '#fb923c');
    grad.addColorStop(1, '#ea580c');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.beginPath();
    ctx.arc(cx - radius * 0.32, cy - radius * 0.34, radius * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawBonus(bonus: BonusFood, cell: number, now: number): void {
    const ctx = this.ctx;
    const cx = (bonus.x + 0.5) * cell;
    const cy = (bonus.y + 0.5) * cell;
    const remaining = Math.max(0, bonus.expiresAt - now);
    const ratio = Math.min(1, remaining / 7000);
    const radius = cell * 0.36;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(now / 700);

    ctx.shadowColor = 'rgba(250, 204, 21, 1)';
    ctx.shadowBlur = cell * 1.1;
    const grad = ctx.createLinearGradient(-radius, -radius, radius, radius);
    grad.addColorStop(0, '#fef9c3');
    grad.addColorStop(0.5, '#facc15');
    grad.addColorStop(1, '#f59e0b');
    ctx.fillStyle = grad;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI / 4) * i;
      const r = i % 2 === 0 ? radius : radius * 0.52;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
    ctx.beginPath();
    ctx.arc(cx, cy, cell * 0.46, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
    ctx.stroke();
    ctx.restore();
  }

  private drawSnake(state: RenderState, cell: number): void {
    const ctx = this.ctx;
    const total = state.snake.length;
    const inset = Math.max(1.2, cell * 0.07);

    for (let i = total - 1; i >= 0; i--) {
      const pos = this.segmentPosition(state, i);
      const t = total > 1 ? i / (total - 1) : 0;
      const hue = BODY_HEAD_HUE + (BODY_TAIL_HUE - BODY_HEAD_HUE) * t;
      const size = cell - inset * 2 - (i === 0 ? 0 : Math.min(cell * 0.16, i * 0.55));
      const x = pos.x * cell + inset + (cell - inset * 2 - size) / 2;
      const y = pos.y * cell + inset + (cell - inset * 2 - size) / 2;

      ctx.save();
      if (i === 0) {
        ctx.shadowColor = 'rgba(45, 212, 191, 0.95)';
        ctx.shadowBlur = cell * 0.9;
      }
      const grad = ctx.createLinearGradient(x, y, x + size, y + size);
      grad.addColorStop(0, `hsl(${hue} 92% ${i === 0 ? 66 : 58}%)`);
      grad.addColorStop(1, `hsl(${hue + 12} 88% ${i === 0 ? 52 : 44}%)`);
      ctx.fillStyle = grad;
      ctx.globalAlpha = i === 0 ? 1 : 0.92;
      this.roundRect(x, y, size, size, size * 0.3);
      ctx.fill();
      ctx.restore();

      if (i === 0) this.drawEyes(pos, cell, state.dir);
      else if (state.combo > 1) {
        // 连击时蛇身带一点高亮呼吸
        ctx.save();
        ctx.globalAlpha = 0.08 + Math.min(state.combo, 5) * 0.035;
        ctx.fillStyle = '#7dd3fc';
        this.roundRect(x, y, size, size, size * 0.3);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  private drawEyes(pos: Point, cell: number, dir: Dir): void {
    const ctx = this.ctx;
    const cx = (pos.x + 0.5) * cell;
    const cy = (pos.y + 0.5) * cell;
    const forward = cell * 0.17;
    const side = cell * 0.16;
    const eye = Math.max(1.4, cell * 0.09);
    const px = dir.x * forward;
    const py = dir.y * forward;

    ctx.save();
    ctx.fillStyle = '#04121a';
    for (const sign of [-1, 1]) {
      const ox = dir.x !== 0 ? 0 : sign * side;
      const oy = dir.y !== 0 ? sign * side : 0;
      ctx.beginPath();
      ctx.arc(cx + px + ox, cy + py + oy, eye, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private segmentPosition(state: RenderState, index: number): Point {
    const current = state.snake[index];
    const prev = state.prev[Math.min(index, state.prev.length - 1)] ?? current;
    const dx = current.x - prev.x;
    const dy = current.y - prev.y;
    // 穿墙或首帧时直接落到格点，避免横穿整屏
    if (Math.abs(dx) > 1 || Math.abs(dy) > 1 || index >= state.prev.length) return current;
    if (state.status !== 'running') return current;
    return { x: prev.x + dx * state.alpha, y: prev.y + dy * state.alpha };
  }

  private drawParticles(cell: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.particles) {
      const alpha = Math.max(0, p.life / p.max);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc((p.x + 0.5) * cell, (p.y + 0.5) * cell, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawRings(cell: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const r of this.rings) {
      const alpha = Math.max(0, r.life / r.max);
      ctx.globalAlpha = alpha * 0.6;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc((r.x + 0.5) * cell, (r.y + 0.5) * cell, r.radius * cell, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private roundRect(x: number, y: number, w: number, h: number, r: number): void {
    const ctx = this.ctx;
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }
}
