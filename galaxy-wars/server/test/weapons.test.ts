import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { ITEMS, ROCKETS, applyTypedDamage, rangeFalloff, rocketRange, type ServerMsg } from '@gw/shared';
import { startServer } from '../src/index';

describe('weapon formulas', () => {
  it('falls off linearly between optimal and max range', () => {
    expect(rangeFalloff(300, 450, 650)).toBe(1);
    expect(rangeFalloff(550, 450, 650)).toBeCloseTo(0.6);
    expect(rangeFalloff(700, 450, 650)).toBe(0);
  });
  it('energy beats shields, kinetic beats hull', () => {
    const beam = ITEMS.bl1;
    const gat = ITEMS.gc1;
    const vsShield = (it: typeof beam) => applyTypedDamage(5000, 5000, 100, it.vsShield, it.vsHull).toShield;
    const vsHull = (it: typeof beam) => applyTypedDamage(5000, 0, 100, it.vsShield, it.vsHull).toHull;
    expect(vsShield(beam)).toBeGreaterThan(vsShield(gat));
    expect(vsHull(gat)).toBeGreaterThan(vsHull(beam));
  });
  it('rockets hit much harder than the starter laser', () => {
    expect(ROCKETS.dart.damage).toBeGreaterThanOrEqual(ITEMS.pl1.value * 8);
    expect(ROCKETS.torpedo.damage).toBeGreaterThan(ROCKETS.hammer.damage);
  });
});

describe('rockets in the world', () => {
  let srv: Awaited<ReturnType<typeof startServer>>;
  let base = '';
  beforeAll(async () => {
    srv = await startServer({ port: 0, dbFile: ':memory:', secret: 'test', quiet: true, staticDir: '/nonexistent' });
    base = `http://127.0.0.1:${srv.port}`;
  });
  afterAll(() => srv.close());

  async function pilot(name: string) {
    const r = await fetch(base + '/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: name, password: 'secret1', faction: 'nova', acceptTerms: true }) }).then((x) => x.json() as any);
    const ws = new WebSocket(`ws://127.0.0.1:${srv.port}/ws?token=${r.token}`);
    const msgs: ServerMsg[] = [];
    ws.on('message', (d) => msgs.push(JSON.parse(String(d))));
    await new Promise((ok) => ws.on('open', ok));
    const wait = (pred: (m: ServerMsg) => boolean, ms = 5000) =>
      new Promise<ServerMsg>((ok, fail) => {
        const t0 = Date.now();
        const iv = setInterval(() => {
          const m = msgs.find(pred);
          if (m) return clearInterval(iv), ok(m);
          if (Date.now() - t0 > ms) clearInterval(iv), fail(new Error('timeout'));
        }, 20);
      });
    const w = (await wait((m) => m.t === 'welcome')) as Extract<ServerMsg, { t: 'welcome' }>;
    const p = srv.world.online.get(w.pilot.id)!;
    const sector = srv.world.sectorOf(p)!;
    return { ws, msgs, wait, p, sector, send: (m: unknown) => ws.send(JSON.stringify(m)) };
  }

  function npcNear(sector: any, type = 'skarn') {
    return [...sector.ents.values()].find((e: any) => e.kind === 1 && e.def.id === type && !e.elite) as any;
  }

  it('auto-fires a homing rocket that flies, hits and uses ammo', async () => {
    const c = await pilot('Rocketeer');
    const npc = npcNear(c.sector);
    npc.state = 'wander';
    npc.speed = 0;
    npc.destX = npc.x;
    npc.destY = npc.y;
    c.p.x = c.p.destX = npc.x - 500;
    c.p.y = c.p.destY = npc.y;
    const before = c.p.profile.rockets.dart;
    c.send({ t: 'target', id: npc.id });
    c.send({ t: 'rockets', on: true });
    // a rocket entity appears in flight, then a rocket hit lands
    await c.wait((m) => m.t === 'snap' && !!m.n?.some((d) => d.k === 3), 3000);
    const hit = await c.wait((m) => m.t === 'snap' && !!m.fx?.some((f) => f.k === 'hit' && f.id === npc.id && f.r === 1), 3000);
    expect(hit).toBeTruthy();
    expect(c.p.profile.rockets.dart).toBe(before - 1);
    c.ws.close();
  });

  it('flares make incoming rockets lose lock', async () => {
    const c = await pilot('Flarer');
    c.p.profile.items.flare = 1;
    c.p.profile.loadout.modules = ['flare'];
    const npc = npcNear(c.sector);
    c.p.x = c.p.destX = npc.x + 600;
    c.p.y = c.p.destY = npc.y;
    srv.world.launchRocket(c.sector, npc, c.p, ROCKETS.hammer);
    const rocket = [...c.sector.ents.values()].find((e: any) => e.kind === 3 && e.targetId === c.p.id) as any;
    expect(rocket).toBeTruthy();
    c.send({ t: 'module', index: 0 });
    await new Promise((ok) => setTimeout(ok, 150));
    expect(rocket.targetId).toBeNull();
    expect(c.p.moduleReadyAt.flare).toBeGreaterThan(Date.now());
    c.ws.close();
  });

  it('a boosting ship can outrun a slow torpedo until it runs out of fuel', async () => {
    const c = await pilot('Runner');
    const npc = npcNear(c.sector);
    // start just outside hit radius, fly straight away at boost speed (faster than the torpedo)
    c.p.x = npc.x + 200;
    c.p.y = npc.y;
    c.p.destX = c.p.x + 5000;
    c.p.destY = c.p.y;
    c.p.boostUntil = Date.now() + 10000;
    srv.world.launchRocket(c.sector, npc, c.p, ROCKETS.torpedo);
    const torpedo = [...c.sector.ents.values()].find((e: any) => e.kind === 3 && e.targetId === c.p.id && e.def.id === 'torpedo') as any;
    expect(torpedo).toBeTruthy();
    // follow this exact torpedo until it disappears: it must burn out its fuel, not explode on us
    let lastLife = torpedo.life;
    while (c.sector.ents.has(torpedo.id)) {
      lastLife = torpedo.life;
      await new Promise((ok) => setTimeout(ok, 25));
    }
    expect(lastLife).toBeLessThan(0.2);
    expect([...c.sector.ents.values()].some((e: any) => e.kind === 3)).toBe(false);
    expect(rocketRange(ROCKETS.torpedo)).toBeGreaterThan(500);
    c.ws.close();
  }, 10000);

  it('radiation past the edge drains 5% hull per second; the bought shield buff prevents it', async () => {
    const c = await pilot('Drifter');
    c.p.x = c.p.destX = -300;
    c.p.y = c.p.destY = 2000;
    c.p.hull = c.p.maxHull;
    await new Promise((ok) => setTimeout(ok, 1000));
    const lost = c.p.maxHull - c.p.hull;
    expect(lost / c.p.maxHull).toBeGreaterThan(0.035);
    expect(lost / c.p.maxHull).toBeLessThan(0.075);
    // buy the shield buff: no more damage
    c.p.profile.credits = 5000;
    c.send({ t: 'buy', item: 'radshield' });
    await c.wait((m) => m.t === 'pilot' && (m.pilot.radShieldUntil ?? 0) > Date.now());
    const hull = c.p.hull;
    await new Promise((ok) => setTimeout(ok, 600));
    expect(c.p.hull).toBeGreaterThanOrEqual(hull);
    c.ws.close();
  });

  it('sells rockets as shop items', async () => {
    const c = await pilot('Shopper');
    c.p.profile.credits = 5000;
    c.send({ t: 'buy', item: 'dart' });
    await c.wait((m) => m.t === 'pilot' && m.pilot.rockets.dart === 30 + ROCKETS.dart.pack);
    c.send({ t: 'buy', item: 'hammer' }); // level-gated
    await c.wait((m) => m.t === 'toast' && m.text.includes('requires level 3'));
    c.ws.close();
  });
});
