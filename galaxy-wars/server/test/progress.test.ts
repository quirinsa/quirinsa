import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, rollMissions, streakReward, type PilotProfile, type ServerMsg } from '@gw/shared';
import { claimMission, normalizeProfile, onJoin, reroll, track, type ProgressCtx } from '../src/game/progress';

function makeCtx(level = 1) {
  const profile = { id: 1, name: 'T', faction: 'nova', level, xp: 0, credits: 0, aether: 0, honor: 0, kills: 0, ship: 'sparrow', ownedShips: ['sparrow'], items: {}, loadout: { lasers: [], gens: [] }, ammo: { x1: 0, x2: 0, x3: 0 } } as unknown as PilotProfile;
  normalizeProfile(profile, 1);
  profile.tutorial = 0;
  const sent: ServerMsg[] = [];
  const ctx: ProgressCtx = {
    userId: 1,
    profile,
    send: (m) => sent.push(m),
    earn: (c, a) => {
      profile.credits += c;
      profile.aether += a;
    },
  };
  return { ctx, profile, sent };
}

describe('progression', () => {
  it('rolls 3 deterministic, level-appropriate missions', () => {
    const a = rollMissions(7, '2026-11-28', 1);
    expect(a).toHaveLength(3);
    expect(rollMissions(7, '2026-11-28', 1)).toEqual(a);
    expect(a.every((m) => !['kill-reaver', 'rift-damage', 'pvp', 'kill-wraith'].includes(m.id))).toBe(true);
  });

  it('walks through the tutorial and pays rewards', () => {
    const { ctx, profile } = makeCtx();
    track(ctx, { k: 'kill', npc: 'mite', elite: false }); // out of order: no advance
    expect(profile.tutorial).toBe(0);
    for (const k of ['leaveSafe', 'box', 'lock'] as const) track(ctx, { k });
    track(ctx, { k: 'kill', npc: 'mite', elite: false });
    track(ctx, { k: 'buy' });
    expect(profile.tutorial).toBe(-1);
    expect(profile.credits).toBe(500 + 1500 + 2000);
    expect(profile.aether).toBeGreaterThanOrEqual(30);
  });

  it('progresses, claims and rerolls missions once', () => {
    const { ctx, profile } = makeCtx();
    profile.tutorial = -1;
    const m = profile.daily.missions[0];
    m.kind = 'boxes';
    m.target = 2;
    expect(claimMission(ctx, 0)).toBe(false);
    track(ctx, { k: 'box' });
    track(ctx, { k: 'box' });
    const before = profile.credits;
    expect(claimMission(ctx, 0)).toBe(true);
    expect(profile.credits).toBe(before + m.credits);
    expect(claimMission(ctx, 0)).toBe(false);
    expect(reroll(ctx, 1)).toBe(true);
    expect(reroll(ctx, 2)).toBe(false);
  });

  it('grants achievements once', () => {
    const { ctx, profile, sent } = makeCtx();
    track(ctx, { k: 'kill', npc: 'skarn', elite: true });
    expect(profile.achievements).toContain('first-blood');
    expect(profile.achievements).toContain('elite-1');
    const n = sent.filter((m) => m.t === 'toast' && m.kind === 'achievement').length;
    track(ctx, { k: 'kill', npc: 'skarn', elite: false });
    expect(sent.filter((m) => m.t === 'toast' && m.kind === 'achievement').length).toBe(n);
    expect(ACHIEVEMENTS.length).toBeGreaterThan(10);
  });

  it('login streak increments on consecutive days and resets after a gap', () => {
    const { ctx, profile, sent } = makeCtx();
    profile.streak = { day: new Date(Date.now() - 86400000).toISOString().slice(0, 10), count: 6 };
    onJoin(ctx);
    expect(profile.streak.count).toBe(7);
    const daily = sent.find((m) => m.t === 'daily');
    expect(daily).toMatchObject({ day: 7, aether: streakReward(7).aether });
    onJoin(ctx); // same day: no double reward
    expect(sent.filter((m) => m.t === 'daily')).toHaveLength(1);
    profile.streak = { day: '2020-01-01', count: 30 };
    onJoin(ctx);
    expect(profile.streak.count).toBe(1);
  });
});
