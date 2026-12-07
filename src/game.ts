// 游戏核心逻辑：与渲染、DOM 完全解耦，便于单元测试
export const COLS = 40;
export const ROWS = 20;

export type DifficultyId = 'easy' | 'normal' | 'hard' | 'hell';

export interface DifficultyConfig {
  id: DifficultyId;
  label: string;
  tickMs: number;
  obstacles: boolean;
  points: number;
  hint: string;
}

export const DIFFICULTIES: readonly DifficultyConfig[] = [
  { id: 'easy', label: '简单', tickMs: 150, obstacles: false, points: 1, hint: '慢速热身，场地干净' },
  { id: 'normal', label: '普通', tickMs: 105, obstacles: false, points: 2, hint: '接近原版节奏' },
  { id: 'hard', label: '困难', tickMs: 78, obstacles: true, points: 3, hint: '提速 + 4 处障碍' },
  { id: 'hell', label: '地狱', tickMs: 55, obstacles: true, points: 4, hint: '极速 + 障碍' },
];

export const COMBO_WINDOW = 3500;
export const BONUS_LIFETIME = 7000;
export const BONUS_SCORE_MULTIPLIER = 5;
export const MAX_COMBO = 5;

export interface Point {
  x: number;
  y: number;
}

export type Dir = Point;
export type Status = 'ready' | 'running' | 'paused' | 'dead';
export type DeathReason = 'wall' | 'self' | 'obstacle';
export type EatenKind = 'normal' | 'bonus';

export interface TickEvent {
  moved: boolean;
  ate: EatenKind | null;
  died: DeathReason | null;
  gained: number;
  combo: number;
}

export interface GameOptions {
  difficulty: DifficultyId;
  wrap: boolean;
  /** 网格列数，默认 40（网页横屏） */
  cols?: number;
  /** 网格行数，默认 20（网页横屏） */
  rows?: number;
  /** 注入随机源，测试时可确定性 */
  rng?: () => number;
  /** 初始食物位置，测试时可指定 */
  firstFood?: Point;
}

export interface BonusFood extends Point {
  expiresAt: number;
}

const cellKey = (x: number, y: number): string => `${x},${y}`;
const samePoint = (a: Point, b: Point): boolean => a.x === b.x && a.y === b.y;

/** 4 处 2×2 障碍，按场地比例摆放（40×20 时恰好是 10/28 与 4/13） */
function buildObstacles(cols: number, rows: number): Point[] {
  const anchors: readonly Point[] = [
    { x: Math.round(cols * 0.25), y: Math.round(rows * 0.2) },
    { x: Math.round(cols * 0.25), y: Math.round(rows * 0.65) },
    { x: Math.round(cols * 0.7), y: Math.round(rows * 0.2) },
    { x: Math.round(cols * 0.7), y: Math.round(rows * 0.65) },
  ];
  const cells: Point[] = [];
  for (const anchor of anchors) {
    for (let dy = 0; dy < 2; dy++) {
      for (let dx = 0; dx < 2; dx++) {
        cells.push({ x: anchor.x + dx, y: anchor.y + dy });
      }
    }
  }
  return cells;
}

export const UP: Dir = { x: 0, y: -1 };
export const DOWN: Dir = { x: 0, y: 1 };
export const LEFT: Dir = { x: -1, y: 0 };
export const RIGHT: Dir = { x: 1, y: 0 };

export class SnakeGame {
  readonly difficulty: DifficultyConfig;
  readonly wrap: boolean;
  readonly cols: number;
  readonly rows: number;
  readonly obstacles: readonly Point[];

  snake: Point[];
  /** 上一次 tick 的蛇身快照，渲染用于插值 */
  prev: Point[];
  dir: Dir = RIGHT;
  food: Point;
  bonus: BonusFood | null = null;

  status: Status = 'ready';
  score = 0;
  combo = 1;
  maxCombo = 1;
  eaten = 0;
  deathReason: DeathReason | null = null;

  private readonly rng: () => number;
  private readonly obstacleSet: Set<string>;
  private readonly queue: Dir[] = [];
  private growPending = 0;
  private lastEatAt = Number.NEGATIVE_INFINITY;

  constructor(options: GameOptions) {
    this.difficulty = DIFFICULTIES.find((d) => d.id === options.difficulty) ?? DIFFICULTIES[0];
    this.wrap = options.wrap;
    this.cols = Math.max(8, Math.floor(options.cols ?? COLS));
    this.rows = Math.max(8, Math.floor(options.rows ?? ROWS));
    this.rng = options.rng ?? Math.random;
    this.obstacles = this.difficulty.obstacles ? buildObstacles(this.cols, this.rows) : [];
    this.obstacleSet = new Set(this.obstacles.map((p) => cellKey(p.x, p.y)));

    const cx = Math.floor(this.cols / 2);
    const cy = Math.floor(this.rows / 2);
    this.snake = [
      { x: cx, y: cy },
      { x: cx - 1, y: cy },
      { x: cx - 2, y: cy },
    ];
    this.prev = this.snake.map((p) => ({ ...p }));
    this.food = options.firstFood ?? this.pickCell();
  }

  /** 速度随进食逐步提升，最低为基础速度的 60% */
  get tickMs(): number {
    const factor = Math.max(0.6, 1 - this.eaten * 0.018);
    return Math.max(45, Math.round(this.difficulty.tickMs * factor));
  }

  start(): this {
    this.status = 'running';
    return this;
  }

  pause(): void {
    if (this.status === 'running') this.status = 'paused';
  }

  resume(): void {
    if (this.status === 'paused') this.status = 'running';
  }

  /** 把转向指令排队，最多缓存 2 次，避免快速连按被吞掉 */
  queueDirection(dir: Dir): void {
    if (this.status === 'ready' || this.status === 'dead') return;
    const last = this.queue.length ? this.queue[this.queue.length - 1] : this.dir;
    if (samePoint(dir, last)) return;
    if (dir.x === -last.x && dir.y === -last.y) return;
    if (this.queue.length >= 2) return;
    this.queue.push(dir);
  }

  tick(now: number): TickEvent {
    const idle: TickEvent = { moved: false, ate: null, died: null, gained: 0, combo: this.combo };
    if (this.status !== 'running') return idle;

    if (this.bonus && now >= this.bonus.expiresAt) this.bonus = null;
    if (now - this.lastEatAt > COMBO_WINDOW) this.combo = 1;

    const queued = this.queue.shift();
    if (queued) this.dir = queued;

    this.prev = this.snake.map((p) => ({ ...p }));

    const head = this.snake[0];
    let nx = head.x + this.dir.x;
    let ny = head.y + this.dir.y;

    if (this.wrap) {
      nx = (nx + this.cols) % this.cols;
      ny = (ny + this.rows) % this.rows;
    } else if (nx < 0 || nx >= this.cols || ny < 0 || ny >= this.rows) {
      return this.die('wall', idle);
    }

    const target = { x: nx, y: ny };
    if (this.obstacleSet.has(cellKey(nx, ny))) return this.die('obstacle', idle);

    const ateNormal = samePoint(target, this.food);
    const ateBonus = this.bonus !== null && samePoint(target, this.bonus);
    const grow = ateNormal || ateBonus ? (ateBonus ? 2 : 1) : 0;

    // 尾巴会在这一步移开，所以不增长时允许进入原尾巴格
    const tailMoves = this.growPending === 0 && grow === 0;
    const body = tailMoves ? this.snake.slice(0, -1) : this.snake;
    if (body.some((segment) => samePoint(segment, target))) return this.die('self', idle);

    this.snake.unshift(target);
    this.growPending += grow;
    if (this.growPending > 0) this.growPending -= 1;
    else this.snake.pop();

    let gained = 0;
    if (ateNormal) {
      const chained = now - this.lastEatAt <= COMBO_WINDOW;
      this.combo = chained ? Math.min(this.combo + 1, MAX_COMBO) : 1;
      gained = this.difficulty.points * this.combo;
      this.eaten += 1;
      this.food = this.pickCell(target);
      if (this.eaten % 5 === 0) this.spawnBonus(now);
    }
    if (ateBonus) {
      gained += this.difficulty.points * BONUS_SCORE_MULTIPLIER;
      this.bonus = null;
    }

    this.score += gained;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    if (ateNormal || ateBonus) this.lastEatAt = now;

    return {
      moved: true,
      ate: ateNormal ? 'normal' : ateBonus ? 'bonus' : null,
      died: null,
      gained,
      combo: this.combo,
    };
  }

  private die(reason: DeathReason, base: TickEvent): TickEvent {
    this.status = 'dead';
    this.deathReason = reason;
    return { ...base, died: reason };
  }

  private spawnBonus(now: number): void {
    if (this.bonus) return;
    const cell = this.pickCell(this.food);
    this.bonus = { ...cell, expiresAt: now + BONUS_LIFETIME };
  }

  private pickCell(exclude?: Point): Point {
    const occupied = new Set(this.obstacleSet);
    for (const segment of this.snake) occupied.add(cellKey(segment.x, segment.y));
    if (this.bonus) occupied.add(cellKey(this.bonus.x, this.bonus.y));
    if (exclude) occupied.add(cellKey(exclude.x, exclude.y));

    const free: Point[] = [];
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        if (!occupied.has(cellKey(x, y))) free.push({ x, y });
      }
    }
    if (free.length === 0) return { x: 0, y: 0 };
    return free[Math.min(free.length - 1, Math.floor(this.rng() * free.length))];
  }
}
