import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { ESCORTS, type ServerMsg } from '@gw/shared';
import { startServer } from '../src/index';

describe('fleet prototype: mining, cargo, escorts', () => {
  let srv: Awaited<ReturnType<typeof startServer>>;
  let base = '';
  beforeAll(async () => {
    srv = await startServer({ port: 0, dbFile: ':memory:', secret: 'test', quiet: true, staticDir: '/nonexistent' });
    base = `http://127.0.0.1:${srv.port}`;
  });
  afterAll(() => srv.close());
  const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

  async function pilot(name: string) {
    const r = await fetch(base + '/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: name, password: 'secret1', faction: 'nova', acceptTerms: true }) }).then((x) => x.json() as any);
    const ws = new WebSocket(`ws://127.0.0.1:${srv.port}/ws?token=${r.token}`);
    const msgs: ServerMsg[] = [];
    ws.on('message', (d) => msgs.push(JSON.parse(String(d))));
    await new Promise((ok) => ws.on('open', ok));
    for (let i = 0; i < 100 && !msgs.some((m) => m.t === 'welcome'); i++) await sleep(20);
    const w = msgs.find((m) => m.t === 'welcome') as Extract<ServerMsg, { t: 'welcome' }>;
    const p = srv.world.online.get(w.pilot.id)!;
    return { ws, msgs, p, sector: srv.world.sectorOf(p)!, send: (m: unknown) => ws.send(JSON.stringify(m)) };
  }
  const escortsOf = (sector: any, id: number) => [...sector.ents.values()].filter((e: any) => e.kind === 4 && e.ownerId === id) as any[];

  it('mines an asteroid into the cargo hold and unloads at the station', async () => {
    const c = await pilot('Miner');
    const ast = [...c.sector.ents.values()].find((e: any) => e.kind === 5) as any;
    c.p.x = c.p.destX = ast.x - 200;
    c.p.y = c.p.destY = ast.y;
    c.send({ t: 'target', id: ast.id, attack: true });
    await sleep(2300);
    expect(c.p.profile.cargo).toBeGreaterThanOrEqual(18);
    const cargo = c.p.profile.cargo!;
    // fly home: cargo moves to station storage
    const b = c.sector.def.base!;
    c.p.x = c.p.destX = b.x;
    c.p.y = c.p.destY = b.y;
    c.p.targetId = null;
    await sleep(200);
    expect(c.p.profile.cargo).toBe(0);
    expect(c.p.profile.ore).toBe(cargo);
    c.ws.close();
  });

  it('builds escorts from ore only at the base, max 2', async () => {
    const c = await pilot('Admiral');
    c.p.profile.ore = 1000;
    const b = c.sector.def.base!;
    c.p.x = c.p.destX = b.x + 2000;
    c.send({ t: 'build', id: 'lancer' });
    await sleep(100);
    expect(c.p.profile.escorts).toBe(0);
    c.p.x = c.p.destX = b.x;
    c.p.y = c.p.destY = b.y;
    for (let i = 0; i < 3; i++) c.send({ t: 'build', id: 'lancer' });
    await sleep(200);
    expect(c.p.profile.escorts).toBe(2);
    expect(c.p.profile.ore).toBe(1000 - 2 * ESCORTS.lancer.cost);
    expect(escortsOf(c.sector, c.p.id)).toHaveLength(2);
    c.ws.close();
  });

  it('escorts absorb most damage aimed at the flagship', async () => {
    const c = await pilot('Screened');
    c.p.profile.ore = 1000;
    const b = c.sector.def.base!;
    c.p.x = c.p.destX = b.x;
    c.p.y = c.p.destY = b.y;
    c.send({ t: 'build', id: 'lancer' });
    await sleep(150);
    const [esc] = escortsOf(c.sector, c.p.id);
    const npc = [...c.sector.ents.values()].find((e: any) => e.kind === 1) as any;
    // move out of the safe zone, escort next to us
    c.p.x = c.p.destX = b.x + 2500;
    esc.x = c.p.x - 50;
    esc.y = c.p.y;
    const hull = c.p.hull + c.p.shield;
    const escHp = esc.hull + esc.shield;
    srv.world.damage(c.sector, npc, c.p, 1000);
    const flagLost = hull - (c.p.hull + c.p.shield);
    const escLost = escHp - (esc.hull + esc.shield);
    expect(escLost).toBeGreaterThan(flagLost * 3);
    c.ws.close();
  });

  it('dying drops the cargo as loot and loses the fleet', async () => {
    const c = await pilot('Unlucky');
    c.p.profile.ore = 1000;
    const b = c.sector.def.base!;
    c.p.x = c.p.destX = b.x;
    c.p.y = c.p.destY = b.y;
    c.send({ t: 'build', id: 'lancer' });
    await sleep(150);
    c.p.x = c.p.destX = b.x + 2500;
    c.p.profile.cargo = 77;
    for (const e of escortsOf(c.sector, c.p.id)) e.x = c.p.x + 5000; // out of screening range
    const npc = [...c.sector.ents.values()].find((e: any) => e.kind === 1) as any;
    srv.world.damage(c.sector, npc, c.p, 1e7);
    await sleep(100);
    expect(c.p.dead).toBe(true);
    expect(c.p.profile.cargo).toBe(0);
    expect(c.p.profile.escorts).toBe(0);
    const loot = [...c.sector.ents.values()].find((e: any) => e.kind === 2 && e.type === 'ore') as any;
    expect(loot?.amount).toBe(77);
    c.ws.close();
  });
});
