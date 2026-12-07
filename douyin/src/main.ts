// 抖音小游戏入口：竖屏 20×30 网格，全部 UI 用 Canvas 自绘
import {
  DIFFICULTIES,
  DOWN,
  LEFT,
  RIGHT,
  SnakeGame,
  UP,
  type DeathReason,
  type DifficultyId,
  type Dir,
  type TickEvent,
} from '../../src/game';
import { Renderer } from '../../src/renderer';
import { getScreenSize, readJson, TtSfx, vibrate, writeJson } from './platform';

const GRID_COLS = 20;
const GRID_ROWS = 30;
const STORAGE_KEY = 'snakeReforged.douyin.v1';
const FONT = '"PingFang SC", "Microsoft YaHei", sans-serif';

type Screen = 'menu' | 'play' | 'pause' | 'over' | 'board';

interface ScoreRow {
  score: number;
  difficulty: DifficultyId;
  at: number;
}

interface SaveData {
  best: number;
  games: number;
  difficulty: DifficultyId;
  wrap: boolean;
  muted: boolean;
  scores: ScoreRow[];
}

const DEFAULT_SAVE: SaveData = {
  best: 0,
  games: 0,
  difficulty: 'normal',
  wrap: false,
  muted: false,
  scores: [],
};

const DEATH_TEXT: Record<DeathReason, string> = {
  wall: '撞到了场地边界',
  self: '咬到了自己',
  obstacle: '撞上了障碍物',
};

/* ---------- 画布与尺寸 ---------- */

const size = getScreenSize();
const VIEW_W = size.width;
const VIEW_H = size.height;
const DPR = size.dpr;

const HUD_H = Math.round(VIEW_H * 0.14);
const PAD = Math.round(VIEW_W * 0.04);

// 第一个创建的 canvas 是小游戏的屏幕画布
const canvas = tt.createCanvas();
canvas.width = Math.round(VIEW_W * DPR);
canvas.height = Math.round(VIEW_H * DPR);
const screenCtx = canvas.getContext('2d');
if (!screenCtx) throw new Error('当前环境不支持 Canvas 2D');
const g = screenCtx as CanvasRenderingContext2D;

const cell = Math.min((VIEW_W - PAD * 2) / GRID_COLS, (VIEW_H - HUD_H - PAD) / GRID_ROWS);
const BOARD_W = cell * GRID_COLS;
const BOARD_H = cell * GRID_ROWS;
const BOARD_X = (VIEW_W - BOARD_W) / 2;
const BOARD_Y = HUD_H + Math.max(0, (VIEW_H - HUD_H - PAD - BOARD_H) / 2);

// 棋盘画在离屏 canvas 上，再整块贴到屏幕，UI 直接画在主画布
const boardCanvas = tt.createCanvas();
const renderer = new Renderer(boardCanvas, () => ({ width: BOARD_W, height: BOARD_H, dpr: DPR }));

/* ---------- 状态 ---------- */

let save = readJson<SaveData>(STORAGE_KEY, DEFAULT_SAVE);
if (!Array.isArray(save.scores)) save.scores = [];

const sfx = new TtSfx(save.muted);

let screen: Screen = 'menu';
let game: SnakeGame | null = null;
let preview = new SnakeGame(makeOptions());
let accumulator = 0;
let lastFrame = nowMs();
let overAt = 0;
let saved = false;
let lastDeath: DeathReason | null = null;
let floaters: { text: string; x: number; y: number; life: number; color: string }[] = [];
let buttons: { x: number; y: number; w: number; h: number; action: () => void }[] = [];

function makeOptions() {
  return { difficulty: save.difficulty, wrap: save.wrap, cols: GRID_COLS, rows: GRID_ROWS };
}

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

function persist(): void {
  writeJson(STORAGE_KEY, save);
}

function difficultyLabel(id: DifficultyId): string {
  return DIFFICULTIES.find((d) => d.id === id)?.label ?? id;
}

/* ---------- 绘制工具 ---------- */

function pathRound(x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + radius, y);
  g.arcTo(x + w, y, x + w, y + h, radius);
  g.arcTo(x + w, y + h, x, y + h, radius);
  g.arcTo(x, y + h, x, y, radius);
  g.arcTo(x, y, x + w, y, radius);
  g.closePath();
}

function fillRound(
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string | CanvasGradient,
): void {
  pathRound(x, y, w, h, r);
  g.fillStyle = fill;
  g.fill();
}

function strokeRound(
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  color: string,
  width = 1,
): void {
  pathRound(x, y, w, h, r);
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke();
}

function text(
  content: string,
  x: number,
  y: number,
  fontSize: number,
  color: string,
  align: CanvasTextAlign = 'left',
  weight = '600',
): void {
  g.fillStyle = color;
  g.font = `${weight} ${fontSize}px ${FONT}`;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillText(content, x, y);
}

interface ButtonOptions {
  tone?: 'primary' | 'ghost' | 'chip';
  active?: boolean;
  fontSize?: number;
}

function pushButton(
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  action: () => void,
  options: ButtonOptions = {},
): void {
  buttons.push({ x, y, w, h, action });
  const tone = options.tone ?? 'ghost';
  const active = options.active ?? false;
  const radius = tone === 'chip' ? 10 : 14;

  if (tone === 'primary') {
    const grad = g.createLinearGradient(x, y, x + w, y + h);
    grad.addColorStop(0, '#14b8a6');
    grad.addColorStop(1, '#22d3ee');
    fillRound(x, y, w, h, radius, grad);
    text(label, x + w / 2, y + h / 2, options.fontSize ?? 16, '#04121a', 'center', '800');
    return;
  }

  if (tone === 'chip') {
    fillRound(x, y, w, h, radius, active ? 'rgba(34,211,238,0.16)' : 'rgba(17,24,39,0.8)');
    strokeRound(
      x,
      y,
      w,
      h,
      radius,
      active ? 'rgba(34,211,238,0.9)' : 'rgba(100,116,139,0.28)',
      1,
    );
    text(
      label,
      x + w / 2,
      y + h / 2,
      options.fontSize ?? 13,
      active ? '#67e8f9' : '#94a3b8',
      'center',
      '600',
    );
    return;
  }

  fillRound(x, y, w, h, radius, 'rgba(23,32,50,0.9)');
  strokeRound(x, y, w, h, radius, 'rgba(94,234,212,0.28)', 1);
  text(label, x + w / 2, y + h / 2, options.fontSize ?? 14, '#cbd5e1', 'center', '600');
}

function panelRect(preferredHeight: number) {
  const w = Math.min(VIEW_W - PAD * 2, 342);
  const h = Math.min(preferredHeight, Math.max(240, BOARD_H - 16));
  const x = (VIEW_W - w) / 2;
  const y = BOARD_Y + Math.max(6, (BOARD_H - h) / 2);
  fillRound(x, y, w, h, 20, 'rgba(7,11,22,0.93)');
  strokeRound(x, y, w, h, 20, 'rgba(34,211,238,0.28)', 1.5);
  return { x, y, w, h };
}

/* ---------- 流程 ---------- */

function startGame(): void {
  game = new SnakeGame(makeOptions()).start();
  save = { ...save, games: save.games + 1 };
  persist();
  accumulator = 0;
  overAt = 0;
  saved = false;
  lastDeath = null;
  floaters = [];
  renderer.clearEffects();
  screen = 'play';
  sfx.play('start');
}

function pauseGame(): void {
  if (game && game.status === 'running') {
    game.pause();
    screen = 'pause';
    sfx.play('click');
  }
}

function resumeGame(): void {
  if (game && game.status === 'paused') {
    game.resume();
    screen = 'play';
    sfx.play('click');
  }
}

function backToMenu(): void {
  game = null;
  accumulator = 0;
  overAt = 0;
  floaters = [];
  renderer.clearEffects();
  preview = new SnakeGame(makeOptions());
  screen = 'menu';
}

function showBoard(): void {
  screen = 'board';
  sfx.play('click');
}

function setDifficulty(id: DifficultyId): void {
  save = { ...save, difficulty: id };
  persist();
  preview = new SnakeGame(makeOptions());
  sfx.play('click');
}

function toggleWrap(): void {
  save = { ...save, wrap: !save.wrap };
  persist();
  preview = new SnakeGame(makeOptions());
  sfx.play('click');
}

function toggleMute(): void {
  save = { ...save, muted: !save.muted };
  persist();
  sfx.setMuted(save.muted);
  sfx.play('click');
}

function saveCurrentScore(): void {
  if (!game || saved) return;
  const score = game.score;
  if (score <= 0) return;
  save = {
    ...save,
    best: Math.max(save.best, score),
    scores: [...save.scores, { score, difficulty: game.difficulty.id, at: Date.now() }]
      .sort((a, b) => b.score - a.score)
      .slice(0, 10),
  };
  persist();
  saved = true;
  sfx.play('bonus');
  vibrate();
}

function handleTick(event: TickEvent): void {
  if (!game) return;
  if (event.died) {
    onDeath(event.died);
    return;
  }
  if (!event.ate) return;

  const head = game.snake[0];
  const gold = event.ate === 'bonus';
  renderer.burst(head.x, head.y, gold ? '#facc15' : '#fb923c', gold ? 22 : 12);
  if (gold) renderer.shake(6);
  sfx.play(gold ? 'bonus' : 'eat');
  floaters.push({
    text: `+${event.gained}${event.combo > 1 ? ` ×${event.combo}` : ''}`,
    x: BOARD_X + (head.x + 0.5) * cell,
    y: BOARD_Y + (head.y + 0.5) * cell,
    life: 0.9,
    color: gold ? '#facc15' : '#fdba74',
  });
}

function onDeath(reason: DeathReason): void {
  if (!game) return;
  lastDeath = reason;
  sfx.play('die');
  vibrate();
  renderer.explosion(game.snake[0].x, game.snake[0].y);
  overAt = nowMs() + 620;
}

/* ---------- 界面绘制 ---------- */

function drawHud(): void {
  const score = game?.score ?? 0;
  const combo = game?.combo ?? 1;
  const best = Math.max(save.best, ...save.scores.map((row) => row.score), 0);

  text('分数', PAD, HUD_H * 0.3, 12, '#64748b', 'left', '500');
  text(String(score), PAD, HUD_H * 0.64, 30, '#e2e8f0', 'left', '800');

  text('最高', VIEW_W - PAD, HUD_H * 0.3, 12, '#64748b', 'right', '500');
  text(String(best), VIEW_W - PAD, HUD_H * 0.64, 20, '#94a3b8', 'right', '700');

  if (combo > 1) {
    text(`连击 ×${combo}`, VIEW_W / 2, HUD_H * 0.64, 18, '#facc15', 'center', '800');
  } else {
    text(difficultyLabel(save.difficulty), VIEW_W / 2, HUD_H * 0.64, 13, '#475569', 'center', '600');
  }

  if (screen === 'play') {
    const s = Math.round(cell * 1.5);
    const bx = BOARD_X + BOARD_W - s - Math.round(cell * 0.4);
    const by = BOARD_Y + Math.round(cell * 0.4);
    fillRound(bx, by, s, s, s * 0.3, 'rgba(8,13,24,0.66)');
    strokeRound(bx, by, s, s, s * 0.3, 'rgba(94,234,212,0.35)', 1);
    g.fillStyle = '#67e8f9';
    g.fillRect(bx + s * 0.34, by + s * 0.3, s * 0.12, s * 0.4);
    g.fillRect(bx + s * 0.56, by + s * 0.3, s * 0.12, s * 0.4);
    buttons.push({ x: bx - 8, y: by - 8, w: s + 16, h: s + 16, action: pauseGame });
  }
}

function drawMenu(): void {
  const p = panelRect(320);
  const cx = p.x + p.w / 2;
  const innerX = p.x + 18;
  const innerW = p.w - 36;

  text('蛇行重铸', cx, p.y + 30, 26, '#e2e8f0', 'center', '800');
  text('滑动转向 · 连击加分 · 竖屏挑战', cx, p.y + 56, 11, '#64748b', 'center', '500');

  text('难度', innerX, p.y + 82, 11, '#64748b', 'left', '600');
  const gap = 8;
  const chipW = (innerW - gap * 3) / 4;
  DIFFICULTIES.forEach((d, i) => {
    pushButton(
      innerX + i * (chipW + gap),
      p.y + 94,
      chipW,
      34,
      d.label,
      () => setDifficulty(d.id),
      { tone: 'chip', active: save.difficulty === d.id, fontSize: 13 },
    );
  });

  pushButton(innerX, p.y + 140, innerW, 40, `穿墙模式　${save.wrap ? '开' : '关'}`, toggleWrap, {
    tone: 'chip',
    active: save.wrap,
    fontSize: 14,
  });

  const halfW = (innerW - gap) / 2;
  pushButton(innerX, p.y + 190, halfW, 40, `音效　${save.muted ? '关' : '开'}`, toggleMute, {
    fontSize: 13,
  });
  pushButton(innerX + halfW + gap, p.y + 190, halfW, 40, '排行榜', showBoard, { fontSize: 13 });

  pushButton(innerX, p.y + 246, innerW, 50, '开始游戏', startGame, {
    tone: 'primary',
    fontSize: 18,
  });
}

function drawPause(): void {
  const p = panelRect(268);
  const cx = p.x + p.w / 2;
  const innerX = p.x + 18;
  const innerW = p.w - 36;

  text('已暂停', cx, p.y + 34, 22, '#e2e8f0', 'center', '800');
  text('休息一下，随时回来', cx, p.y + 60, 11, '#64748b', 'center', '500');

  pushButton(innerX, p.y + 84, innerW, 46, '继续游戏', resumeGame, { tone: 'primary', fontSize: 16 });
  pushButton(innerX, p.y + 140, innerW, 42, '重新开始', startGame, { fontSize: 14 });
  pushButton(innerX, p.y + 192, innerW, 42, '返回菜单', backToMenu, { fontSize: 14 });
}

function drawOver(): void {
  const p = panelRect(330);
  const cx = p.x + p.w / 2;
  const innerX = p.x + 18;
  const innerW = p.w - 36;

  const title = lastDeath === 'self' ? '咬到自己了' : lastDeath === 'obstacle' ? '撞上障碍' : '撞墙了';
  text(title, cx, p.y + 32, 22, '#f1f5f9', 'center', '800');
  text(lastDeath ? DEATH_TEXT[lastDeath] : '', cx, p.y + 56, 11, '#64748b', 'center', '500');

  const stats = [
    { label: '分数', value: String(game?.score ?? 0) },
    { label: '最高连击', value: `×${game?.maxCombo ?? 1}` },
    { label: '长度', value: String(game?.snake.length ?? 3) },
  ];
  const colW = innerW / 3;
  stats.forEach((item, i) => {
    const colX = innerX + colW * (i + 0.5);
    text(item.value, colX, p.y + 104, 22, '#67e8f9', 'center', '800');
    text(item.label, colX, p.y + 126, 11, '#64748b', 'center', '500');
  });

  pushButton(innerX, p.y + 152, innerW, 46, saved ? '已保存 ✓' : '保存成绩', saveCurrentScore, {
    tone: saved ? 'ghost' : 'primary',
    fontSize: 15,
  });
  pushButton(innerX, p.y + 206, innerW, 44, '再来一局', startGame, { fontSize: 15 });
  pushButton(innerX, p.y + 258, innerW, 40, '返回菜单', backToMenu, { fontSize: 14 });
}

function drawBoard(): void {
  const p = panelRect(430);
  const cx = p.x + p.w / 2;
  const innerX = p.x + 20;
  const innerW = p.w - 40;

  text('本地排行榜', cx, p.y + 30, 20, '#e2e8f0', 'center', '800');

  const list = save.scores.slice(0, 8);
  if (list.length === 0) {
    text('还没有记录，先来一局吧', cx, p.y + 110, 13, '#64748b', 'center', '500');
  }
  list.forEach((entry, i) => {
    const rowY = p.y + 58 + i * 34;
    if (i > 0) {
      g.strokeStyle = 'rgba(148,163,184,0.12)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(innerX, rowY - 17);
      g.lineTo(innerX + innerW, rowY - 17);
      g.stroke();
    }
    text(
      String(i + 1).padStart(2, '0'),
      innerX,
      rowY,
      12,
      i === 0 ? '#facc15' : '#475569',
      'left',
      '700',
    );
    text(String(entry.score), innerX + innerW - 76, rowY, 16, '#e2e8f0', 'right', '700');
    text(difficultyLabel(entry.difficulty), innerX + innerW, rowY, 11, '#64748b', 'right', '500');
  });

  pushButton(innerX, p.y + p.h - 66, innerW, 44, '返回', backToMenu, { fontSize: 14 });
}

function drawFloaters(): void {
  for (const f of floaters) {
    g.globalAlpha = Math.max(0, Math.min(1, f.life / 0.9));
    text(f.text, f.x, f.y, 15, f.color, 'center', '800');
    g.globalAlpha = 1;
  }
}

function drawMain(): void {
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  g.clearRect(0, 0, VIEW_W, VIEW_H);

  const bg = g.createLinearGradient(0, 0, VIEW_W * 0.5, VIEW_H);
  bg.addColorStop(0, '#05070f');
  bg.addColorStop(0.6, '#080d1a');
  bg.addColorStop(1, '#0b0816');
  g.fillStyle = bg;
  g.fillRect(0, 0, VIEW_W, VIEW_H);

  g.drawImage(boardCanvas, BOARD_X, BOARD_Y, BOARD_W, BOARD_H);

  buttons = [];
  drawHud();
  drawFloaters();
  if (screen === 'menu') drawMenu();
  else if (screen === 'pause') drawPause();
  else if (screen === 'over') drawOver();
  else if (screen === 'board') drawBoard();
}

/* ---------- 输入 ---------- */

let touchStart: { x: number; y: number; at: number } | null = null;

function tap(x: number, y: number): void {
  for (let i = buttons.length - 1; i >= 0; i--) {
    const b = buttons[i];
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
      b.action();
      return;
    }
  }
}

function swipe(dir: Dir): void {
  if (game && game.status === 'running') {
    game.queueDirection(dir);
    sfx.play('click');
  }
}

tt.onTouchStart((event) => {
  const touch = event.touches[0];
  if (!touch) return;
  touchStart = { x: touch.clientX, y: touch.clientY, at: nowMs() };
});

tt.onTouchEnd((event) => {
  const start = touchStart;
  touchStart = null;
  if (!start) return;
  const touch = event.changedTouches[0];
  const endX = touch ? touch.clientX : start.x;
  const endY = touch ? touch.clientY : start.y;
  const dx = endX - start.x;
  const dy = endY - start.y;
  const distance = Math.hypot(dx, dy);
  const elapsed = nowMs() - start.at;

  if (distance > 18 && elapsed < 600) {
    swipe(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? RIGHT : LEFT) : dy > 0 ? DOWN : UP);
    return;
  }
  if (distance <= 18 && elapsed < 700) tap(endX, endY);
});

tt.onHide(() => {
  if (screen === 'play') pauseGame();
});

/* ---------- 主循环 ---------- */

const requestFrame: (cb: () => void) => void =
  typeof requestAnimationFrame === 'function'
    ? (cb) => {
        requestAnimationFrame(cb);
      }
    : (cb) => {
        setTimeout(cb, 16);
      };

function frame(): void {
  const now = nowMs();
  const dt = Math.min(64, now - lastFrame);
  lastFrame = now;

  if (game && game.status === 'running') {
    accumulator += Math.min(dt, 180);
    let guard = 0;
    while (game && game.status === 'running' && accumulator >= game.tickMs && guard < 5) {
      accumulator -= game.tickMs;
      guard += 1;
      handleTick(game.tick(now));
    }
    if (!game || game.status !== 'running') accumulator = 0;
  }

  if (screen === 'play' && game && game.status === 'dead' && overAt > 0 && now >= overAt) {
    overAt = 0;
    screen = 'over';
  }

  if (floaters.length > 0) {
    floaters = floaters.filter((f) => {
      f.life -= dt / 1000;
      f.y -= dt * 0.045;
      return f.life > 0;
    });
  }

  const target = game ?? preview;
  const alpha = game && game.status === 'running' ? Math.min(1, accumulator / game.tickMs) : 1;
  renderer.draw(
    {
      snake: target.snake,
      prev: target.prev,
      alpha,
      dir: target.dir,
      food: target.food,
      bonus: target.bonus,
      obstacles: target.obstacles,
      combo: target.combo,
      now,
      status: target.status,
      cols: GRID_COLS,
      rows: GRID_ROWS,
    },
    dt,
  );

  drawMain();

  requestFrame(frame);
}

requestFrame(frame);
