import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { ROCKETS, shipStats, type ServerMsg } from '@gw/shared';
import { startServer } from '../src/index';

describe('v0.2.5 part 2: point defense, swarm, cluster, cloak, speed', () => {
  let srv: Awaited<ReturnType<typeof startServer>>;
  let base = '';
  beforeAll(async () => {
    srv = await startServer({ port: 0, dbFile: ':memory:', secret: 'test', quiet: true, staticDir: '/nonexistent' });
    base = `http://127.0.0.1:${srv.port}`;
  });
  afterAll(() => srv.close());

  async function pilot(name: string, faction = 'nova') {
    const r = await fetch(base + '/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: name, password: 'secret1', faction, acceptTerms: true }) }).then((x) => x.json() as any);
    const ws = new WebSocket(`ws://127.0.0.1:${srv.port}/ws?token=${r.token}`);
    const msgs: ServerMsg[] = [];
    ws.on('message', (d) => msgs.push(JSON.parse(String(d))));
    await new Promise((ok) => ws.on('open', ok));
    for (let i = 0; i < 100 && !msgs.some((m) => m.t === 'welcome'); i++) await new Promise((ok) => setTimeout(ok, 20));
    const w = msgs.find((m) => m.t === 'welcome') as Extract<ServerMsg, { t: 'welcome' }>;
    const p = srv.world.online.get(w.pilot.id)!;
    return { ws, msgs, p, sector: srv.world.sectorOf(p)!, send: (m: unknown) => ws.send(JSON.stringify(m)) };
  }
  const npcOf = (sector: any, type: string) => [...sector.ents.values()].find((e: any) => e.kind === 1 && e.def.id === type) as any;
  const rocketsAt = (sector: any, id: number) => [...sector.ents.values()].filter((e: any) => e.kind === 3 && e.targetId === id) as any[];
  const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

  it('speed modules add speed', () => {
    const base = shipStats('falcon', { lasers: [], gens: [], modules: [] }).speed;
    expect(shipStats('falcon', { lasers: [], gens: [], modules: ['ad1'] }).speed).toBeCloseTo(base * 1.1, 0);
  });

  it('point defense shoots down a single incoming rocket', async () => {
    const c = await pilot('Shielder');
    c.p.profile.items.pd3 = 1;
    c.p.profile.loadout.modules = ['pd3'];
    const npc = npcOf(c.sector, 'skarn');
    c.p.x = c.p.destX = npc.x + 600;
    c.p.y = c.p.destY = npc.y;
    srv.world.launchRocket(c.sector, npc, c.p, ROCKETS.torpedo);
    await sleep(1500);
    expect(rocketsAt(c.sector, c.p.id)).toHaveLength(0);
    expect(c.msgs.some((m) => m.t === 'snap' && m.fx?.some((f) => f.k === 'intercept'))).toBe(true);
    c.ws.close();
  });

  it('a swarm launches 6 rockets at once and overwhelms PD-1', async () => {
    const c = await pilot('Swarmed');
    c.p.profile.items.pd1 = 1;
    c.p.profile.loadout.modules = ['pd1'];
    const npc = npcOf(c.sector, 'skarn');
    c.p.x = c.p.destX = npc.x + 500;
    c.p.y = c.p.destY = npc.y;
    srv.world.launchRocket(c.sector, npc, c.p, ROCKETS.swarm);
    expect(rocketsAt(c.sector, c.p.id)).toHaveLength(6);
    await sleep(1200);
    const rocketHits = c.msgs.filter((m) => m.t === 'snap' && m.fx?.some((f) => f.k === 'hit' && f.id === c.p.id && f.r === 1)).length;
    expect(rocketHits).toBeGreaterThan(0);
    c.ws.close();
  });

  it('a cluster rocket splits into bomblets near the target', async () => {
    const c = await pilot('Clusterer');
    const npc = npcOf(c.sector, 'skarn');
    c.p.x = c.p.destX = npc.x - 700;
    c.p.y = c.p.destY = npc.y;
    srv.world.launchRocket(c.sector, c.p, npc, ROCKETS.cluster);
    let sawBomblets = false;
    for (let i = 0; i < 60 && !sawBomblets; i++) {
      await sleep(25);
      sawBomblets = [...c.sector.ents.values()].filter((e: any) => e.kind === 3 && e.def.id === 'bomblet').length >= 3;
    }
    expect(sawBomblets).toBe(true);
    c.ws.close();
  });

  it('phase cloak hides you from enemy pilots and aggressive aliens until you fire', async () => {
    const a = await pilot('Ghost', 'vex');
    const b = await pilot('Hunter2', 'nova');
    a.p.profile.items.cloak = 1;
    a.p.profile.loadout.modules = ['cloak'];
    const rift = srv.world.sectors.get('rift')!;
    (srv.world as any).place(a.p, rift, 4000, 2500);
    (srv.world as any).place(b.p, rift, 4200, 2500);
    await sleep(200);
    const sees = () => b.p.known.has(a.p.id);
    expect(sees()).toBe(true);
    a.send({ t: 'module', index: 0 });
    await sleep(250);
    expect(sees()).toBe(false);
    // firing breaks the cloak
    a.p.targetId = b.p.id;
    a.p.attacking = true;
    a.p.lastFire = 0;
    await sleep(300);
    expect(a.p.cloakUntil).toBe(0);
    a.ws.close();
    b.ws.close();
  });
});
