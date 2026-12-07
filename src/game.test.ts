import { describe, expect, it } from 'vitest';
import { COLS, LEFT, RIGHT, ROWS, SnakeGame, UP } from './game';

function newGame(overrides: Partial<ConstructorParameters<typeof SnakeGame>[0]> = {}) {
  return new SnakeGame({
    difficulty: 'normal',
    wrap: false,
    rng: () => 0,
    firstFood: { x: 5, y: 5 },
    ...overrides,
  });
}

describe('SnakeGame 基础移动', () => {
  it('初始为三段蛇，状态 ready', () => {
    const game = newGame();
    expect(game.snake).toHaveLength(3);
    expect(game.status).toBe('ready');
    expect(game.snake[0].y).toBe(Math.floor(ROWS / 2));
  });

  it('未开始时不响应 tick', () => {
    const game = newGame();
    const before = { ...game.snake[0] };
    const event = game.tick(0);
    expect(event.moved).toBe(false);
    expect(game.snake[0]).toEqual(before);
  });

  it('开始后每个 tick 前进一格', () => {
    const game = newGame().start();
    const head = { ...game.snake[0] };
    game.tick(0);
    expect(game.snake[0]).toEqual({ x: head.x + 1, y: head.y });
    expect(game.snake).toHaveLength(3);
  });

  it('拒绝 180 度反向输入', () => {
    const game = newGame().start();
    const head = { ...game.snake[0] };
    game.queueDirection(LEFT);
    game.tick(0);
    expect(game.snake[0]).toEqual({ x: head.x + 1, y: head.y });
  });

  it('先按上再按左时两次输入都会生效', () => {
    const game = newGame().start();
    const head = { ...game.snake[0] };
    game.queueDirection(UP);
    game.queueDirection(LEFT);
    game.tick(0);
    game.tick(100);
    expect(game.snake[0]).toEqual({ x: head.x - 1, y: head.y - 1 });
  });
});

describe('进食与计分', () => {
  it('吃到普通食物加分并增长一节', () => {
    const game = newGame().start();
    const head = { ...game.snake[0] };
    game.food = { x: head.x + 1, y: head.y };
    const event = game.tick(1000);
    expect(event.ate).toBe('normal');
    expect(game.score).toBe(2);
    expect(game.snake).toHaveLength(4);
    expect(game.eaten).toBe(1);
  });

  it('时间窗内连续进食触发连击倍率', () => {
    const game = newGame().start();
    const head = { ...game.snake[0] };
    game.food = { x: head.x + 1, y: head.y };
    const first = game.tick(1000);
    expect(first.gained).toBe(2);

    const head2 = { ...game.snake[0] };
    game.food = { x: head2.x + 1, y: head2.y };
    const second = game.tick(2000);
    expect(second.combo).toBe(2);
    expect(second.gained).toBe(4);
  });

  it('超过连击时间窗后倍率重新从 ×1 开始', () => {
    const game = newGame().start();
    const head = { ...game.snake[0] };
    game.food = { x: head.x + 1, y: head.y };
    game.tick(1000);

    const head2 = { ...game.snake[0] };
    game.food = { x: head2.x + 1, y: head2.y };
    const late = game.tick(6000);
    expect(late.combo).toBe(1);
    expect(late.gained).toBe(2);
  });

  it('金果给 5 倍分数并多长两节', () => {
    const game = newGame().start();
    const head = { ...game.snake[0] };
    game.bonus = { x: head.x + 1, y: head.y, expiresAt: 999_999 };
    const event = game.tick(100);
    expect(event.ate).toBe('bonus');
    expect(game.score).toBe(10);

    game.tick(200);
    expect(game.snake).toHaveLength(5);
  });

  it('金果超过存活时间后消失', () => {
    const game = newGame().start();
    game.bonus = { x: 30, y: 2, expiresAt: 500 };
    game.tick(600);
    expect(game.bonus).toBeNull();
  });

  it('每吃 5 个食物出现一次金果', () => {
    const game = newGame().start();
    for (let i = 0; i < 4; i++) {
      const head = { ...game.snake[0] };
      game.food = { x: head.x + 1, y: head.y };
      game.tick(i * 200);
      expect(game.bonus).toBeNull();
    }
    const head = { ...game.snake[0] };
    game.food = { x: head.x + 1, y: head.y };
    game.tick(1000);
    expect(game.bonus).not.toBeNull();
  });

  it('速度随进食逐步提升', () => {
    const game = newGame().start();
    const base = game.tickMs;
    for (let i = 0; i < 3; i++) {
      const head = { ...game.snake[0] };
      game.food = { x: head.x + 1, y: head.y };
      game.tick(i * 200);
    }
    expect(game.tickMs).toBeLessThan(base);
  });
});

describe('死亡判定', () => {
  it('不穿墙时撞到边界死亡', () => {
    const game = newGame().start();
    for (let i = 0; i < COLS + 1 && game.status === 'running'; i++) game.tick(0);
    expect(game.status).toBe('dead');
    expect(game.deathReason).toBe('wall');
  });

  it('穿墙模式下从对侧出现', () => {
    const game = newGame({ wrap: true }).start();
    for (let i = 0; i < 21; i++) game.tick(0);
    expect(game.status).toBe('running');
    expect(game.snake[0].x).toBe(1);
  });

  it('困难模式撞上障碍物死亡', () => {
    const game = newGame({ difficulty: 'hard' }).start();
    game.snake = [
      { x: 9, y: 4 },
      { x: 8, y: 4 },
      { x: 7, y: 4 },
    ];
    game.prev = game.snake.map((p) => ({ ...p }));
    game.dir = RIGHT;
    const event = game.tick(0);
    expect(event.died).toBe('obstacle');
    expect(game.status).toBe('dead');
  });

  it('咬到自己的身体死亡', () => {
    const game = newGame().start();
    game.snake = [
      { x: 5, y: 5 },
      { x: 5, y: 4 },
      { x: 4, y: 4 },
      { x: 4, y: 5 },
    ];
    game.prev = game.snake.map((p) => ({ ...p }));
    game.dir = UP;
    const event = game.tick(0);
    expect(event.died).toBe('self');
  });

  it('死亡后 tick 不再推进', () => {
    const game = newGame().start();
    for (let i = 0; i < COLS + 1 && game.status === 'running'; i++) game.tick(0);
    const head = { ...game.snake[0] };
    const event = game.tick(0);
    expect(event.moved).toBe(false);
    expect(game.snake[0]).toEqual(head);
  });
});
