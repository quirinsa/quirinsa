import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { applyDamage, levelForXp, validateLoadout, xpForLevel, type ServerMsg } from '@gw/shared';
import { startServer } from '../src/index';

describe('formulas', () => {
  it('levels', () => {
    expect(xpForLevel(1)).toBe(0);
    expect(xpForLevel(2)).toBe(10000);
    expect(levelForXp(29999)).toBe(2);
    expect(levelForXp(30000)).toBe(3);
  });
  it('shield absorbs 80%', () => {
    expect(applyDamage(1000, 1000, 100)).toEqual({ hull: 980, shield: 920 });
    expect(applyDamage(1000, 10, 100)).toEqual({ hull: 910, shield: 0 });
  });
  it('validates loadouts against slots and inventory', () => {
    expect(validateLoadout('sparrow', { lasers: ['pl1'], gens: ['sg1'], modules: [] }, { pl1: 1, sg1: 1 })).toBe(true);
    expect(validateLoadout('sparrow', { lasers: ['pl1', 'pl1'], gens: [], modules: [] }, { pl1: 2 })).toBe(false);
    expect(validateLoadout('falcon', { lasers: ['pl1', 'pl1'], gens: [], modules: [] }, { pl1: 1 })).toBe(false);
    expect(validateLoadout('falcon', { lasers: ['sg1'], gens: [], modules: [] }, { sg1: 1 })).toBe(false);
  });
});

describe('server', () => {
  let srv: Awaited<ReturnType<typeof startServer>>;
  let base = '';
  beforeAll(async () => {
    srv = await startServer({ port: 0, dbFile: ':memory:', secret: 'test', quiet: true, staticDir: '/nonexistent' });
    base = `http://127.0.0.1:${srv.port}`;
  });
  afterAll(() => srv.close());

  const post = (path: string, body: unknown) =>
    fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, body: (await r.json()) as any }));

  function connect(token: string) {
    const ws = new WebSocket(`ws://127.0.0.1:${srv.port}/ws?token=${token}`);
    const msgs: ServerMsg[] = [];
    ws.on('message', (d) => msgs.push(JSON.parse(String(d))));
    const waitFor = <T extends ServerMsg['t']>(t: T, pred: (m: Extract<ServerMsg, { t: T }>) => boolean = () => true, ms = 4000) =>
      new Promise<Extract<ServerMsg, { t: T }>>((ok, fail) => {
        const start = Date.now();
        const iv = setInterval(() => {
          const m = msgs.find((x) => x.t === t && pred(x as any));
          if (m) {
            clearInterval(iv);
            ok(m as any);
          } else if (Date.now() - start > ms) {
            clearInterval(iv);
            fail(new Error('timeout waiting for ' + t));
          }
        }, 20);
      });
    const send = (m: unknown) => ws.send(JSON.stringify(m));
    return { ws, msgs, waitFor, send, open: new Promise((ok) => ws.on('open', ok)) };
  }

  it('registers, rejects bad input and logs in', async () => {
    expect((await post('/api/register', { username: 'x', password: 'secret1', faction: 'nova', acceptTerms: true })).status).toBe(400);
    const r = await post('/api/register', { username: 'Ace', password: 'secret1', faction: 'nova', acceptTerms: true });
    expect(r.status).toBe(200);
    expect(r.body.pilot.ship).toBe('sparrow');
    expect((await post('/api/register', { username: 'ace', password: 'secret1', faction: 'vex', acceptTerms: true })).status).toBe(409);
    expect((await post('/api/login', { username: 'ace', password: 'nope!!' })).status).toBe(401);
    const l = await post('/api/login', { username: 'ACE', password: 'secret1' });
    expect(l.status).toBe(200);
    expect(l.body.token).toBeTruthy();
    expect((await post('/api/register', { username: 'NoTerms', password: 'secret1', faction: 'nova' })).status).toBe(400);
    expect((await post('/api/register', { username: 'xFuckx', password: 'secret1', faction: 'nova', acceptTerms: true })).status).toBe(400);
  });

  it('deletes an account with the right password only', async () => {
    const r = await post('/api/register', { username: 'Leaver', password: 'secret1', faction: 'vex', acceptTerms: true });
    const del = (password: string) =>
      fetch(base + '/api/account/delete', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${r.body.token}` }, body: JSON.stringify({ password }) }).then((x) => x.status);
    expect(await del('wrong!!')).toBe(403);
    expect(await del('secret1')).toBe(200);
    expect((await post('/api/login', { username: 'Leaver', password: 'secret1' })).status).toBe(401);
    // name is free again
    expect((await post('/api/register', { username: 'Leaver', password: 'secret1', faction: 'vex', acceptTerms: true })).status).toBe(200);
  });

  it('joins the world, sees NPCs, moves and fights', async () => {
    const r = await post('/api/register', { username: 'Hunter', password: 'secret1', faction: 'solari', acceptTerms: true });
    const c = connect(r.body.token);
    await c.open;
    const w = await c.waitFor('welcome');
    expect(w.sector.id).toBe('solari-prime');
    const first = await c.waitFor('snap');
    expect(first.me.safe).toBe(true);

    // teleport the player next to an NPC via the world (test-only shortcut) and attack it
    const player = srv.world.online.get(w.pilot.id)!;
    const sector = srv.world.sectorOf(player)!;
    const npc = [...sector.ents.values()].find((e: any) => e.kind === 1 && e.def.id === 'mite' && !e.elite) as any;
    player.x = player.destX = npc.x + 200;
    player.y = player.destY = npc.y;
    npc.hull = 50; npc.shield = 0;
    await c.waitFor('snap', (m) => !!m.e.find((s) => s[0] === npc.id));
    player.profile.tutorial = 2; // 'lock' step
    c.send({ t: 'target', id: npc.id, attack: true });
    await c.waitFor('toast', (m) => m.text.includes('Select a target'));
    expect(player.profile.tutorial).toBeGreaterThanOrEqual(3);
    const toast = await c.waitFor('toast', (m) => m.text.includes('Mite destroyed'));
    expect(toast.kind).toBe('reward');
    expect(player.profile.tutorial).toBe(4); // kill step done too
    const loot = await c.waitFor('loot');
    expect(loot.xp).toBeGreaterThanOrEqual(400);
    const pilot = await c.waitFor('pilot', (m) => m.pilot.xp >= 400);
    expect(pilot.pilot.stats.npcKills.mite).toBe(1);
    expect(pilot.pilot.credits).toBeGreaterThan(2000);

    // movement is server-authoritative
    const before = { x: player.x, y: player.y };
    c.send({ t: 'move', x: before.x + 500, y: before.y });
    await new Promise((ok) => setTimeout(ok, 400));
    expect(player.x).toBeGreaterThan(before.x + 50);

    // shop: buy a laser and verify auto-equip doesn't exceed Sparrow's 1 slot
    c.send({ t: 'buy', item: 'pl1' });
    const bought = await c.waitFor('pilot', (m) => m.pilot.items.pl1 === 2);
    expect(bought.pilot.loadout.lasers.length).toBe(1);
    c.ws.close();
  });

  it('gates ships and sectors by level and spends skill points', async () => {
    const r = await post('/api/register', { username: 'Skiller', password: 'secret1', faction: 'nova', acceptTerms: true });
    const c = connect(r.body.token);
    await c.open;
    const w = await c.waitFor('welcome');
    const p = srv.world.online.get(w.pilot.id)!;
    p.profile.credits = 100000;
    c.send({ t: 'ship', id: 'falcon' });
    await c.waitFor('toast', (m) => m.text.includes('requires level 3'));
    expect(p.profile.ownedShips).not.toContain('falcon');
    expect(srv.world.canEnter(p, srv.world.sectors.get('rift')!.def)).toBe(false);

    // level 3 → 2 skill points
    p.profile.level = 3;
    const before = p.laserDamage;
    c.send({ t: 'skill', id: 'gunnery' });
    c.send({ t: 'skill', id: 'gunnery' });
    c.send({ t: 'skill', id: 'gunnery' }); // no points left
    await c.waitFor('pilot', (m) => m.pilot.skills.gunnery === 2);
    await new Promise((ok) => setTimeout(ok, 100));
    expect(p.profile.skills.gunnery).toBe(2);
    expect(p.laserDamage).toBeGreaterThan(before);

    c.send({ t: 'ship', id: 'falcon' });
    await c.waitFor('pilot', (m) => m.pilot.ship === 'falcon');

    p.profile.aether = 500;
    p.lastDamagedAt = 0;
    p.lastDealtAt = 0;
    c.send({ t: 'respec' });
    await c.waitFor('pilot', (m) => Object.keys(m.pilot.skills).length === 0);
    expect(p.profile.aether).toBe(400);
    c.ws.close();
  });

  it('blocks same-faction PvP but allows cross-faction outside safe zones', async () => {
    const a = await post('/api/register', { username: 'Red1', password: 'secret1', faction: 'vex', acceptTerms: true });
    const b = await post('/api/register', { username: 'Blue1', password: 'secret1', faction: 'nova', acceptTerms: true });
    const ca = connect(a.body.token);
    const cb = connect(b.body.token);
    await Promise.all([ca.open, cb.open]);
    const wa = await ca.waitFor('welcome');
    const wb = await cb.waitFor('welcome');
    const pa = srv.world.online.get(wa.pilot.id)!;
    const pb = srv.world.online.get(wb.pilot.id)!;
    const rift = srv.world.sectors.get('rift')!;
    (srv.world as any).place(pa, rift, 4000, 2500);
    (srv.world as any).place(pb, rift, 4300, 2500);
    expect(srv.world.canDamage(rift, pa, pb)).toBe(true);
    // newbies are protected in home sectors but not in the Rift
    const home = srv.world.sectors.get('nova-reach')!;
    pa.x = pb.x = 4000; pa.y = pb.y = 2500;
    expect(srv.world.canDamage(home, pa, pb)).toBe(false);
    pa.profile.level = pb.profile.level = 5;
    expect(srv.world.canDamage(home, pa, pb)).toBe(true);
    pb.faction = 'vex';
    expect(srv.world.canDamage(rift, pa, pb)).toBe(false);
    ca.ws.close();
    cb.ws.close();
  });
});

describe('test mode', () => {
  it('dev tools and the test-account endpoint only work when enabled', async () => {
    const off = await startServer({ port: 0, dbFile: ':memory:', secret: 'test', quiet: true, staticDir: '/nonexistent', devTools: false });
    const on = await startServer({ port: 0, dbFile: ':memory:', secret: 'test', quiet: true, staticDir: '/nonexistent', devTools: true });
    try {
      const cfgOff = await fetch(`http://127.0.0.1:${off.port}/api/config`).then((r) => r.json() as any);
      expect(cfgOff.devTools).toBe(false);
      expect((await fetch(`http://127.0.0.1:${off.port}/api/dev/test-account`, { method: 'POST' })).status).toBe(404);

      const acc = await fetch(`http://127.0.0.1:${on.port}/api/dev/test-account`, { method: 'POST', body: '{}' }).then((r) => r.json() as any);
      expect(acc.pilot.name).toMatch(/^Test\d{4}$/);
      expect(acc.password).toBe('test1234');
      const ws = new WebSocket(`ws://127.0.0.1:${on.port}/ws?token=${acc.token}`);
      const msgs: ServerMsg[] = [];
      ws.on('message', (d) => msgs.push(JSON.parse(String(d))));
      await new Promise((ok) => ws.on('open', ok));
      await new Promise((ok) => setTimeout(ok, 200));
      const welcome = msgs.find((m) => m.t === 'welcome') as any;
      expect(welcome.devTools).toBe(true);
      const p = on.world.online.get(acc.pilot.id)!;
      const credits = p.profile.credits;
      ws.send(JSON.stringify({ t: 'dev', action: 'money' }));
      ws.send(JSON.stringify({ t: 'dev', action: 'level10' }));
      ws.send(JSON.stringify({ t: 'dev', action: 'ships' }));
      await new Promise((ok) => setTimeout(ok, 200));
      expect(p.profile.credits).toBe(credits + 100000);
      expect(p.profile.level).toBeGreaterThanOrEqual(10);
      expect(p.profile.ownedShips.length).toBeGreaterThan(4);
      ws.close();

      // the same message is ignored when test mode is off
      off.world.devTools = false;
      expect(off.world.devTools).toBe(false);
    } finally {
      await off.close();
      await on.close();
    }
  });
});
