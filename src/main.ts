import './styles.css';
import {
  COLS,
  DIFFICULTIES,
  DOWN,
  LEFT,
  RIGHT,
  ROWS,
  SnakeGame,
  UP,
  type DeathReason,
  type DifficultyId,
  type Dir,
  type TickEvent,
} from './game';
import { Renderer } from './renderer';
import { Sfx } from './audio';
import {
  clearScores,
  loadProfile,
  loadScores,
  loadSettings,
  saveProfile,
  saveScore,
  saveSettings,
  type Profile,
  type ScoreEntry,
  type Settings,
} from './storage';

type ScreenName = 'menu' | 'board' | 'profile' | 'over' | 'pause';

function el<T extends Element>(selector: string): T {
  const node = document.querySelector<T>(selector);
  if (!node) throw new Error(`页面缺少元素：${selector}`);
  return node;
}

const els = {
  stage: el<HTMLElement>('#stage'),
  canvas: el<HTMLCanvasElement>('#game'),
  overlay: el<HTMLElement>('#overlay'),
  hudScore: el<HTMLElement>('#hud-score'),
  hudCombo: el<HTMLElement>('#hud-combo'),
  hudBest: el<HTMLElement>('#hud-best'),
  hudDiff: el<HTMLElement>('#hud-diff'),
  diffGrid: el<HTMLElement>('#diff-grid'),
  wrapToggle: el<HTMLInputElement>('#wrap-toggle'),
  btnStart: el<HTMLButtonElement>('#btn-start'),
  btnBoard: el<HTMLButtonElement>('#btn-board'),
  btnProfile: el<HTMLButtonElement>('#btn-profile'),
  btnMute: el<HTMLButtonElement>('#btn-mute'),
  btnMenu: el<HTMLButtonElement>('#btn-menu'),
  boardList: el<HTMLOListElement>('#board-list'),
  btnClear: el<HTMLButtonElement>('#btn-clear'),
  profileStats: el<HTMLElement>('#profile-stats'),
  profileName: el<HTMLInputElement>('#profile-name'),
  btnSaveName: el<HTMLButtonElement>('#btn-save-name'),
  overTitle: el<HTMLElement>('#over-title'),
  overReason: el<HTMLElement>('#over-reason'),
  overScore: el<HTMLElement>('#over-score'),
  overCombo: el<HTMLElement>('#over-combo'),
  overLength: el<HTMLElement>('#over-length'),
  overName: el<HTMLInputElement>('#over-name'),
  btnSaveScore: el<HTMLButtonElement>('#btn-save-score'),
  btnRetry: el<HTMLButtonElement>('#btn-retry'),
  btnResume: el<HTMLButtonElement>('#btn-resume'),
};

const DEATH_TEXT: Record<DeathReason, string> = {
  wall: '撞到了场地边界',
  self: '咬到了自己',
  obstacle: '撞上了障碍物',
};

const settings: Settings = loadSettings();
let profile: Profile = loadProfile();
let scores: ScoreEntry[] = loadScores();

const sfx = new Sfx();
const renderer = new Renderer(els.canvas);

let game: SnakeGame | null = null;
let preview = new SnakeGame({ difficulty: settings.difficulty, wrap: settings.wrap });
let screen: ScreenName | null = 'menu';
let accumulator = 0;
let lastFrame = performance.now();
let runSaved = false;
let overTimer: number | null = null;

function difficultyLabel(id: DifficultyId): string {
  return DIFFICULTIES.find((d) => d.id === id)?.label ?? id;
}

function bestScore(): number {
  return Math.max(profile.best, ...scores.map((s) => s.score), 0);
}

/* ---------- 界面切换 ---------- */

function showScreen(next: ScreenName | null): void {
  screen = next;
  els.overlay.dataset.visible = String(next !== null);
  els.overlay.classList.toggle('is-pause', next === 'pause');
  for (const node of els.overlay.querySelectorAll<HTMLElement>('.screen')) {
    node.classList.toggle('is-active', node.dataset.screen === next);
  }
  if (next === 'board') renderBoard();
  if (next === 'profile') renderProfile();
}

function renderDifficulty(): void {
  els.diffGrid.innerHTML = DIFFICULTIES.map((d) => {
    const active = d.id === settings.difficulty ? ' is-active' : '';
    const speed = (1000 / d.tickMs).toFixed(1);
    return `<button class="diff-card${active}" data-diff="${d.id}" type="button">
      <span class="diff-top"><b>${d.label}</b><em>${speed} 格/秒</em></span>
      <small>${d.hint}</small>
    </button>`;
  }).join('');
}

function updateHud(): void {
  els.hudScore.textContent = String(game?.score ?? 0);
  els.hudCombo.textContent = `×${game?.combo ?? 1}`;
  els.hudBest.textContent = String(bestScore());
  els.hudDiff.textContent = difficultyLabel(settings.difficulty);
}

function renderBoard(): void {
  if (scores.length === 0) {
    els.boardList.innerHTML = '<li class="empty">还没有记录，先来一局吧</li>';
    return;
  }
  els.boardList.innerHTML = scores
    .map((entry, index) => {
      const date = new Date(entry.at);
      const meta = `${difficultyLabel(entry.difficulty)}${entry.wrap ? ' · 穿墙' : ''} · ${
        String(date.getMonth() + 1).padStart(2, '0')
      }/${String(date.getDate()).padStart(2, '0')}`;
      const cls = index === 0 ? ' class="top-1"' : '';
      return `<li${cls}>
        <span class="rank">${String(index + 1).padStart(2, '0')}</span>
        <span class="name">${escapeHtml(entry.name)}</span>
        <span class="score">${entry.score}</span>
        <span class="meta">${meta}</span>
      </li>`;
    })
    .join('');
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (ch) => {
    const map: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return map[ch];
  });
}

function renderProfile(): void {
  els.profileStats.innerHTML = `<div><span>玩家</span><strong>${escapeHtml(profile.name)}</strong></div>
    <div><span>游戏次数</span><strong>${profile.games}</strong></div>
    <div><span>历史最高</span><strong>${bestScore()}</strong></div>`;
  els.profileName.value = profile.name;
}

/* ---------- 流程控制 ---------- */

function resetPreview(): void {
  preview = new SnakeGame({ difficulty: settings.difficulty, wrap: settings.wrap });
}

function beginGame(): void {
  if (overTimer !== null) {
    window.clearTimeout(overTimer);
    overTimer = null;
  }
  sfx.unlock();
  sfx.play('start');

  profile = { ...profile, games: profile.games + 1 };
  saveProfile(profile);

  game = new SnakeGame({ difficulty: settings.difficulty, wrap: settings.wrap }).start();
  accumulator = 0;
  runSaved = false;
  renderer.clearEffects();
  els.btnSaveScore.disabled = false;
  els.btnSaveScore.textContent = '保存成绩';
  els.overName.value = profile.name;
  showScreen(null);
  updateHud();
}

function showMenu(): void {
  if (overTimer !== null) {
    window.clearTimeout(overTimer);
    overTimer = null;
  }
  game = null;
  accumulator = 0;
  renderer.clearEffects();
  resetPreview();
  showScreen('menu');
  updateHud();
}

function togglePause(): void {
  if (!game) return;
  if (game.status === 'running') {
    game.pause();
    sfx.play('pause');
    showScreen('pause');
  } else if (game.status === 'paused') {
    game.resume();
    sfx.play('click');
    showScreen(null);
  }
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
  renderer.burst(head.x, head.y, gold ? '#facc15' : '#fb923c', gold ? 24 : 12);
  if (gold) renderer.shake(6);
  sfx.play(gold ? 'bonus' : 'eat');
  showFloater(`+${event.gained}${event.combo > 1 ? ` ×${event.combo}` : ''}`, head.x, head.y, gold);
}

function onDeath(reason: DeathReason): void {
  if (!game) return;
  sfx.play('die');
  const head = game.snake[0];
  renderer.explosion(head.x, head.y);

  if (overTimer !== null) window.clearTimeout(overTimer);
  overTimer = window.setTimeout(() => {
    overTimer = null;
    if (!game) return;
    els.overTitle.textContent = reason === 'self' ? '咬到自己了' : '游戏结束';
    els.overReason.textContent = DEATH_TEXT[reason];
    els.overScore.textContent = String(game.score);
    els.overCombo.textContent = `×${game.maxCombo}`;
    els.overLength.textContent = String(game.snake.length);
    els.overName.value = profile.name;
    els.btnSaveScore.disabled = runSaved;
    els.btnSaveScore.textContent = runSaved ? '已保存 ✓' : '保存成绩';
    showScreen('over');
  }, 520);
}

function saveCurrentScore(): void {
  if (!game || runSaved) return;
  const name = (els.overName.value.trim() || profile.name || '玩家').slice(0, 12);
  profile = { ...profile, name, best: Math.max(profile.best, game.score) };
  saveProfile(profile);
  scores = saveScore({
    name,
    score: game.score,
    difficulty: game.difficulty.id,
    wrap: game.wrap,
    at: Date.now(),
  });
  runSaved = true;
  els.btnSaveScore.disabled = true;
  els.btnSaveScore.textContent = '已保存 ✓';
  sfx.play('click');
  updateHud();
}

function showFloater(text: string, cellX: number, cellY: number, gold: boolean): void {
  const node = document.createElement('span');
  node.className = `floater${gold ? ' is-gold' : ''}`;
  node.textContent = text;
  node.style.left = `${((cellX + 0.5) / COLS) * 100}%`;
  node.style.top = `${((cellY + 0.5) / ROWS) * 100}%`;
  els.stage.appendChild(node);
  window.setTimeout(() => node.remove(), 900);
}

/* ---------- 主循环 ---------- */

function frame(now: number): void {
  const dt = now - lastFrame;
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
      cols: target.cols,
      rows: target.rows,
    },
    dt,
  );

  updateHud();
  requestAnimationFrame(frame);
}

/* ---------- 输入 ---------- */

const KEY_DIRS: Record<string, Dir> = {
  arrowup: UP,
  w: UP,
  arrowdown: DOWN,
  s: DOWN,
  arrowleft: LEFT,
  a: LEFT,
  arrowright: RIGHT,
  d: RIGHT,
};

function isTyping(): boolean {
  const active = document.activeElement;
  return active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement;
}

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();

  if (isTyping()) {
    if (key === 'enter' && els.overName === document.activeElement && screen === 'over') {
      saveCurrentScore();
    }
    return;
  }

  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();

  if (key === 'm') {
    toggleMute();
    return;
  }

  if (screen === 'menu') {
    if (key === 'enter') beginGame();
    return;
  }

  if (screen === 'over') {
    if (key === 'enter' || key === 'r') beginGame();
    if (key === 'escape') showMenu();
    return;
  }

  if (screen === 'board' || screen === 'profile') {
    if (key === 'escape' || key === 'enter') showMenu();
    return;
  }

  if (key === ' ') {
    togglePause();
    return;
  }

  if (key === 'escape') {
    if (screen === 'pause') togglePause();
    else showMenu();
    return;
  }

  if (key === 'r') {
    beginGame();
    return;
  }

  if (screen === 'pause') return;

  const dir = KEY_DIRS[key];
  if (dir && game) game.queueDirection(dir);
});
let swipeStart: { x: number; y: number } | null = null;

els.canvas.addEventListener('pointerdown', (event) => {
  swipeStart = { x: event.clientX, y: event.clientY };
});

els.canvas.addEventListener('pointerup', (event) => {
  if (!swipeStart) return;
  const dx = event.clientX - swipeStart.x;
  const dy = event.clientY - swipeStart.y;
  swipeStart = null;
  if (Math.hypot(dx, dy) < 22) return;
  if (!game || game.status !== 'running') return;
  const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? RIGHT : LEFT) : dy > 0 ? DOWN : UP;
  game.queueDirection(dir);
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && game && game.status === 'running') togglePause();
});

/* ---------- 按钮绑定 ---------- */

function toggleMute(): void {
  settings.muted = !settings.muted;
  sfx.setMuted(settings.muted);
  els.btnMute.textContent = settings.muted ? '🔇' : '🔊';
  saveSettings(settings);
}

els.diffGrid.addEventListener('click', (event) => {
  const card = (event.target as HTMLElement).closest<HTMLElement>('[data-diff]');
  if (!card) return;
  const id = card.dataset.diff as DifficultyId;
  settings.difficulty = id;
  saveSettings(settings);
  renderDifficulty();
  renderProfile();
  resetPreview();
  sfx.play('click');
});

els.wrapToggle.addEventListener('change', () => {
  settings.wrap = els.wrapToggle.checked;
  saveSettings(settings);
  resetPreview();
  sfx.play('click');
});

els.btnStart.addEventListener('click', beginGame);
els.btnRetry.addEventListener('click', beginGame);
els.btnResume.addEventListener('click', togglePause);
els.btnMenu.addEventListener('click', showMenu);
els.btnMute.addEventListener('click', toggleMute);
els.btnBoard.addEventListener('click', () => {
  sfx.play('click');
  showScreen('board');
});
els.btnProfile.addEventListener('click', () => {
  sfx.play('click');
  showScreen('profile');
});
els.btnSaveScore.addEventListener('click', saveCurrentScore);

els.btnClear.addEventListener('click', () => {
  if (!window.confirm('确定清空本地排行榜记录吗？')) return;
  clearScores();
  scores = [];
  renderBoard();
});

els.btnSaveName.addEventListener('click', () => {
  const name = els.profileName.value.trim().slice(0, 12);
  if (!name) return;
  profile = { ...profile, name };
  saveProfile(profile);
  els.btnSaveName.textContent = '已保存 ✓';
  window.setTimeout(() => {
    els.btnSaveName.textContent = '保存昵称';
  }, 1200);
  renderProfile();
});

els.overlay.addEventListener('click', (event) => {
  const back = (event.target as HTMLElement).closest<HTMLElement>('[data-action="back"]');
  if (back) showMenu();
});

/* ---------- 初始化 ---------- */

els.wrapToggle.checked = settings.wrap;
els.btnMute.textContent = settings.muted ? '🔇' : '🔊';
sfx.setMuted(settings.muted);
renderDifficulty();
renderBoard();
renderProfile();
updateHud();
showScreen('menu');
requestAnimationFrame(frame);
