// Missions, achievements, login streak and tutorial definitions (shared so the client can render them).
import type { PilotProfile, PilotStats } from './protocol';

// ---------------------------------------------------------------- daily missions
export type MissionKind = 'kill' | 'boxes' | 'riftDamage' | 'pvp' | 'credits';

export interface Mission {
  id: string;
  kind: MissionKind;
  /** npc id for kill missions, 'any' for any NPC */
  npc?: string;
  target: number;
  progress: number;
  credits: number;
  aether: number;
  claimed: boolean;
}

interface MissionTemplate {
  id: string;
  kind: MissionKind;
  npc?: string;
  min: number;
  max: number;
  minLevel: number;
  credits: number;
  aether: number;
}

const POOL: MissionTemplate[] = [
  { id: 'kill-mite', kind: 'kill', npc: 'mite', min: 15, max: 25, minLevel: 1, credits: 4000, aether: 25 },
  { id: 'kill-skarn', kind: 'kill', npc: 'skarn', min: 10, max: 16, minLevel: 1, credits: 6000, aether: 35 },
  { id: 'kill-any', kind: 'kill', npc: 'any', min: 25, max: 40, minLevel: 1, credits: 6000, aether: 40 },
  { id: 'boxes', kind: 'boxes', min: 8, max: 14, minLevel: 1, credits: 3000, aether: 30 },
  { id: 'credits', kind: 'credits', min: 15000, max: 30000, minLevel: 2, credits: 5000, aether: 30 },
  { id: 'kill-reaver', kind: 'kill', npc: 'reaver', min: 3, max: 6, minLevel: 3, credits: 10000, aether: 50 },
  { id: 'rift-damage', kind: 'riftDamage', min: 20000, max: 50000, minLevel: 4, credits: 12000, aether: 60 },
  { id: 'kill-wraith', kind: 'kill', npc: 'wraith', min: 3, max: 6, minLevel: 6, credits: 15000, aether: 70 },
  { id: 'pvp', kind: 'pvp', min: 1, max: 3, minLevel: 5, credits: 15000, aether: 80 },
];

export const MISSIONS_PER_DAY = 3;

/** UTC day key, e.g. "2026-11-28" */
export function dayKey(t = Date.now()) {
  return new Date(t).toISOString().slice(0, 10);
}

function seeded(seed: number) {
  let x = seed % 2147483647;
  if (x <= 0) x += 2147483646;
  return () => (x = (x * 16807) % 2147483647) / 2147483647;
}

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function fromTemplate(t: MissionTemplate, rnd: () => number): Mission {
  const target = Math.round(t.min + rnd() * (t.max - t.min));
  const k = target / ((t.min + t.max) / 2);
  return { id: t.id, kind: t.kind, npc: t.npc, target, progress: 0, credits: Math.round(t.credits * k), aether: Math.round(t.aether * k), claimed: false };
}

export function rollMissions(userId: number, day: string, level: number, salt = ''): Mission[] {
  const rnd = seeded(hash(`${userId}:${day}:${salt}`));
  const pool = POOL.filter((t) => t.minLevel <= level);
  const out: Mission[] = [];
  while (out.length < MISSIONS_PER_DAY && pool.length) {
    const t = pool.splice(Math.floor(rnd() * pool.length), 1)[0];
    out.push(fromTemplate(t, rnd));
  }
  return out;
}

export function rerollMission(userId: number, day: string, level: number, current: Mission[], index: number): Mission | null {
  const rnd = seeded(hash(`${userId}:${day}:reroll:${index}`));
  const taken = new Set(current.map((m) => m.id));
  const pool = POOL.filter((t) => t.minLevel <= level && !taken.has(t.id));
  if (!pool.length) return null;
  return fromTemplate(pool[Math.floor(rnd() * pool.length)], rnd);
}

export function missionLabel(m: Mission, npcName?: (id: string) => string) {
  const n = m.target.toLocaleString('en-US');
  switch (m.kind) {
    case 'kill':
      return m.npc === 'any' ? `Destroy ${n} aliens` : `Destroy ${n} ${npcName ? npcName(m.npc!) : m.npc}s`;
    case 'boxes':
      return `Collect ${n} bonus boxes`;
    case 'riftDamage':
      return `Deal ${n} damage in The Rift`;
    case 'pvp':
      return `Destroy ${n} enemy pilot${m.target > 1 ? 's' : ''}`;
    case 'credits':
      return `Earn ${n} credits`;
  }
}

// ---------------------------------------------------------------- login streak
export const STREAK_REWARDS: { credits: number; aether: number }[] = [
  { credits: 1000, aether: 0 },
  { credits: 2000, aether: 0 },
  { credits: 0, aether: 15 },
  { credits: 4000, aether: 0 },
  { credits: 0, aether: 30 },
  { credits: 6000, aether: 0 },
  { credits: 0, aether: 120 },
];
export const STREAK_MONTH_BONUS = { credits: 0, aether: 400 };

export function streakReward(count: number) {
  const base = STREAK_REWARDS[(count - 1) % STREAK_REWARDS.length];
  if (count % 28 === 0) return { credits: base.credits + STREAK_MONTH_BONUS.credits, aether: base.aether + STREAK_MONTH_BONUS.aether };
  return base;
}

// ---------------------------------------------------------------- achievements
export interface Achievement {
  id: string;
  name: string;
  desc: string;
  title: string;
  aether: number;
  goal: number;
  value: (s: PilotStats, p: PilotProfile) => number;
}

const kills = (id: string) => (s: PilotStats) => s.npcKills[id] ?? 0;
const totalKills = (s: PilotStats) => Object.values(s.npcKills).reduce((a, b) => a + b, 0);

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first-blood', name: 'First Blood', desc: 'Destroy your first alien', title: 'Rookie', aether: 10, goal: 1, value: totalKills },
  { id: 'hunter', name: 'Hunter', desc: 'Destroy 500 aliens', title: 'Hunter', aether: 100, goal: 500, value: totalKills },
  { id: 'mite-100', name: 'Pest Control', desc: 'Destroy 100 Mites', title: 'Exterminator', aether: 40, goal: 100, value: kills('mite') },
  { id: 'skarn-100', name: 'Shellcracker', desc: 'Destroy 100 Skarns', title: 'Shellcracker', aether: 60, goal: 100, value: kills('skarn') },
  { id: 'reaver-50', name: 'Reaver Bane', desc: 'Destroy 50 Reavers', title: 'Reaver Bane', aether: 120, goal: 50, value: kills('reaver') },
  { id: 'wraith-50', name: 'Ghostbreaker', desc: 'Destroy 50 Wraiths', title: 'Ghostbreaker', aether: 160, goal: 50, value: kills('wraith') },
  { id: 'hydra-1', name: 'Hydra Slayer', desc: 'Land the most damage on a Hydra', title: 'Hydra Slayer', aether: 250, goal: 1, value: kills('hydra') },
  { id: 'elite-1', name: 'Gold Rush', desc: 'Destroy an elite alien', title: 'Elite Hunter', aether: 30, goal: 1, value: (s) => s.elites },
  { id: 'pvp-10', name: 'Duelist', desc: 'Destroy 10 enemy pilots', title: 'Duelist', aether: 80, goal: 10, value: (s) => s.pvpKills },
  { id: 'pvp-100', name: 'Warlord', desc: 'Destroy 100 enemy pilots', title: 'Warlord', aether: 300, goal: 100, value: (s) => s.pvpKills },
  { id: 'boxes-100', name: 'Scavenger', desc: 'Collect 100 bonus boxes', title: 'Scavenger', aether: 50, goal: 100, value: (s) => s.boxes },
  { id: 'level-5', name: 'Lieutenant', desc: 'Reach level 5', title: 'Lieutenant', aether: 50, goal: 5, value: (_s, p) => p.level },
  { id: 'level-10', name: 'Commander', desc: 'Reach level 10', title: 'Commander', aether: 200, goal: 10, value: (_s, p) => p.level },
  { id: 'streak-7', name: 'Devoted', desc: 'Log in 7 days in a row', title: 'Devoted', aether: 50, goal: 7, value: (s) => s.bestStreak },
  { id: 'streak-28', name: 'Veteran', desc: 'Log in 28 days in a row', title: 'Veteran', aether: 200, goal: 28, value: (s) => s.bestStreak },
  { id: 'tycoon', name: 'Tycoon', desc: 'Earn 1,000,000 credits', title: 'Tycoon', aether: 150, goal: 1_000_000, value: (s) => s.creditsEarned },
];

export const titleOf = (id: string | null | undefined) => ACHIEVEMENTS.find((a) => a.id === id)?.title ?? null;

// ---------------------------------------------------------------- tutorial
export interface TutorialStep {
  id: 'fly' | 'box' | 'lock' | 'kill' | 'buy';
  title: string;
  hint: string;
  credits: number;
  aether: number;
}

export const TUTORIAL: TutorialStep[] = [
  { id: 'fly', title: 'Leave the station', hint: 'Tap or hold on space to fly out of the safe zone.', credits: 0, aether: 0 },
  { id: 'box', title: 'Grab a bonus box', hint: 'Fly over a glowing box. Follow the yellow arrow.', credits: 500, aether: 0 },
  { id: 'lock', title: 'Select a target', hint: 'Tap an alien to select it, or press the target button.', credits: 0, aether: 0 },
  { id: 'kill', title: 'Destroy it', hint: 'Press the big red Attack button. Tap the rocket button to turn on rockets too.', credits: 1500, aether: 10 },
  { id: 'buy', title: 'Gear up', hint: 'Open the menu → Shop and buy x2 Plasma ammo.', credits: 2000, aether: 20 },
];
