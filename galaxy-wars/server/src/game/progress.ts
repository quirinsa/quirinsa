// Daily missions, login streaks, achievements and the tutorial. Server-authoritative.
import {
  ACHIEVEMENTS,
  NPCS,
  TUTORIAL,
  dayKey,
  formatNum,
  missionLabel,
  rerollMission,
  rollMissions,
  streakReward,
  type PilotProfile,
  type ServerMsg,
} from '@gw/shared';

export type ProgressEvent =
  | { k: 'kill'; npc: string; elite: boolean }
  | { k: 'pvp' }
  | { k: 'box' }
  | { k: 'credits'; n: number }
  | { k: 'riftDamage'; n: number }
  | { k: 'lock' }
  | { k: 'leaveSafe' }
  | { k: 'buy' };

export interface ProgressCtx {
  userId: number;
  profile: PilotProfile;
  send(m: ServerMsg): void;
  /** grant currency (records economy telemetry) */
  earn(credits: number, aether: number, source: string): void;
}

/** Fill in fields added after a pilot was created (save-file migration). */
export function normalizeProfile(p: PilotProfile, userId: number) {
  p.stats ??= { npcKills: {}, pvpKills: 0, elites: 0, boxes: 0, creditsEarned: 0, riftDamage: 0, bestStreak: 0 };
  p.stats.npcKills ??= {};
  for (const k of ['pvpKills', 'elites', 'boxes', 'creditsEarned', 'riftDamage', 'bestStreak'] as const) p.stats[k] ??= 0;
  p.achievements ??= [];
  p.title ??= null;
  p.skills ??= {};
  p.rockets ??= { dart: 30 };
  p.loadout.modules ??= [];
  p.ore ??= 0;
  p.cargo ??= 0;
  p.escorts ??= 0;
  p.streak ??= { day: '', count: 0 };
  // existing pilots past level 1 skip the tutorial
  p.tutorial ??= p.level > 1 || p.kills > 0 ? -1 : 0;
  if (!p.daily || p.daily.day !== dayKey()) p.daily = { day: dayKey(), missions: rollMissions(userId, dayKey(), p.level), rerolled: false };
}

/** Called on join: rolls dailies on a new day and pays the login-streak reward. */
export function onJoin(ctx: ProgressCtx) {
  const p = ctx.profile;
  const today = dayKey();
  if (p.daily.day !== today) p.daily = { day: today, missions: rollMissions(ctx.userId, today, p.level), rerolled: false };
  if (p.streak.day === today) return;
  const yesterday = dayKey(Date.now() - 86400000);
  p.streak = { day: today, count: p.streak.day === yesterday ? p.streak.count + 1 : 1 };
  p.stats.bestStreak = Math.max(p.stats.bestStreak, p.streak.count);
  const r = streakReward(p.streak.count);
  ctx.earn(r.credits, r.aether, 'streak');
  ctx.send({ t: 'daily', day: p.streak.count, credits: r.credits, aether: r.aether });
  checkAchievements(ctx);
}

export function track(ctx: ProgressCtx, ev: ProgressEvent) {
  const p = ctx.profile;
  const s = p.stats;
  // stats
  switch (ev.k) {
    case 'kill':
      s.npcKills[ev.npc] = (s.npcKills[ev.npc] ?? 0) + 1;
      if (ev.elite) s.elites++;
      break;
    case 'pvp':
      s.pvpKills++;
      break;
    case 'box':
      s.boxes++;
      break;
    case 'credits':
      s.creditsEarned += ev.n;
      break;
    case 'riftDamage':
      s.riftDamage += ev.n;
      break;
  }

  // missions
  for (const m of p.daily.missions) {
    if (m.claimed || m.progress >= m.target) continue;
    let inc = 0;
    if (m.kind === 'kill' && ev.k === 'kill' && (m.npc === 'any' || m.npc === ev.npc)) inc = 1;
    else if (m.kind === 'boxes' && ev.k === 'box') inc = 1;
    else if (m.kind === 'pvp' && ev.k === 'pvp') inc = 1;
    else if (m.kind === 'credits' && ev.k === 'credits') inc = ev.n;
    else if (m.kind === 'riftDamage' && ev.k === 'riftDamage') inc = ev.n;
    if (!inc) continue;
    m.progress = Math.min(m.target, m.progress + inc);
    if (m.progress >= m.target) ctx.send({ t: 'toast', text: `Mission complete: ${missionLabel(m, (id) => NPCS[id]?.name ?? id)} — claim it in Missions`, kind: 'mission' });
  }

  // tutorial
  if (p.tutorial >= 0 && p.tutorial < TUTORIAL.length) {
    const step = TUTORIAL[p.tutorial];
    const done =
      (step.id === 'fly' && ev.k === 'leaveSafe') ||
      (step.id === 'box' && ev.k === 'box') ||
      (step.id === 'lock' && ev.k === 'lock') ||
      (step.id === 'kill' && ev.k === 'kill') ||
      (step.id === 'buy' && ev.k === 'buy');
    if (done) {
      if (step.credits || step.aether) ctx.earn(step.credits, step.aether, 'tutorial');
      p.tutorial++;
      const reward = [step.credits && `+${formatNum(step.credits)} CR`, step.aether && `+${step.aether} AE`].filter(Boolean).join('  ');
      if (p.tutorial >= TUTORIAL.length) {
        p.tutorial = -1;
        ctx.send({ t: 'toast', text: `Training complete! ${reward}`, kind: 'level' });
      } else ctx.send({ t: 'toast', text: `✔ ${step.title}${reward ? '  ' + reward : ''}`, kind: 'mission' });
    }
  }

  checkAchievements(ctx);
}

export function checkAchievements(ctx: ProgressCtx) {
  const p = ctx.profile;
  for (const a of ACHIEVEMENTS) {
    if (p.achievements.includes(a.id)) continue;
    if (a.value(p.stats, p) < a.goal) continue;
    p.achievements.push(a.id);
    ctx.earn(0, a.aether, 'achievement');
    ctx.send({ t: 'toast', text: `🏆 ${a.name} — title "${a.title}" unlocked  +${a.aether} AE`, kind: 'achievement' });
  }
}

export function claimMission(ctx: ProgressCtx, index: number): boolean {
  const m = ctx.profile.daily.missions[index];
  if (!m || m.claimed || m.progress < m.target) return false;
  m.claimed = true;
  ctx.earn(m.credits, m.aether, 'mission');
  ctx.send({ t: 'toast', text: `Mission reward  +${formatNum(m.credits)} CR  +${m.aether} AE`, kind: 'reward' });
  return true;
}

export function reroll(ctx: ProgressCtx, index: number): boolean {
  const d = ctx.profile.daily;
  const m = d.missions[index];
  if (!m || d.rerolled || m.claimed) return false;
  const next = rerollMission(ctx.userId, d.day, ctx.profile.level, d.missions, index);
  if (!next) return false;
  d.missions[index] = next;
  d.rerolled = true;
  return true;
}
