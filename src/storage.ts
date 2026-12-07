import type { DifficultyId } from './game';

export interface ScoreEntry {
  name: string;
  score: number;
  difficulty: DifficultyId;
  wrap: boolean;
  at: number;
}

export interface Profile {
  name: string;
  games: number;
  best: number;
}

export interface Settings {
  difficulty: DifficultyId;
  wrap: boolean;
  muted: boolean;
}

export const MAX_SCORES = 10;

const PREFIX = 'snakeReforged.v1';
const KEYS = {
  scores: `${PREFIX}.scores`,
  profile: `${PREFIX}.profile`,
  settings: `${PREFIX}.settings`,
} as const;

export const DEFAULT_SETTINGS: Settings = { difficulty: 'normal', wrap: false, muted: false };
export const DEFAULT_PROFILE: Profile = { name: '玩家', games: 0, best: 0 };

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...(JSON.parse(raw) as object) } as T;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 隐私模式等场景下写入失败，静默降级为仅本次会话有效
  }
}

export function loadSettings(): Settings {
  return read<Settings>(KEYS.settings, DEFAULT_SETTINGS);
}

export function saveSettings(settings: Settings): void {
  write(KEYS.settings, settings);
}

export function loadProfile(): Profile {
  return read<Profile>(KEYS.profile, DEFAULT_PROFILE);
}

export function saveProfile(profile: Profile): void {
  write(KEYS.profile, profile);
}

export function loadScores(): ScoreEntry[] {
  try {
    const raw = localStorage.getItem(KEYS.scores);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ScoreEntry[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((entry) => typeof entry?.score === 'number' && typeof entry?.name === 'string')
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_SCORES);
  } catch {
    return [];
  }
}

export function saveScore(entry: ScoreEntry): ScoreEntry[] {
  const next = [...loadScores(), entry].sort((a, b) => b.score - a.score).slice(0, MAX_SCORES);
  write(KEYS.scores, next);
  return next;
}

export function clearScores(): void {
  write(KEYS.scores, []);
}
