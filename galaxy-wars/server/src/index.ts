import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { WebSocketServer, type WebSocket } from 'ws';
import { FACTIONS, FACTION_IDS, type AuthResponse, type ClientMsg, type FactionId, type ServerMsg } from '@gw/shared';
import { Db } from './db';
import { Tokens, hashPassword, verifyPassword } from './auth';
import { World } from './game/world';
import { isOffensive } from './moderation';
import type { Player } from './game/entities';

export interface ServerOptions {
  port?: number;
  dbFile?: string;
  secret?: string;
  staticDir?: string;
  quiet?: boolean;
  devTools?: boolean;
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
};

export function startServer(opts: ServerOptions = {}) {
  const here = fileURLToPath(new URL('.', import.meta.url));
  const port = opts.port ?? Number(process.env.PORT ?? 8787);
  const db = new Db(opts.dbFile ?? process.env.GW_DB ?? join(here, '../data/galaxy-wars.db'));
  const secret = opts.secret ?? process.env.GW_SECRET ?? randomBytes(32).toString('hex');
  if (!opts.secret && !process.env.GW_SECRET && !opts.quiet) console.warn('[gw] GW_SECRET not set — using a random secret; tokens reset on restart');
  const tokens = new Tokens(secret);
  const world = new World(db);
  const devTools = opts.devTools ?? process.env.GW_DEV_TOOLS === '1';
  world.devTools = devTools;
  if (devTools && !opts.quiet) console.warn('[gw] TEST MODE: dev tools enabled (GW_DEV_TOOLS=1) — never use this in production');
  const staticDir = resolve(opts.staticDir ?? join(here, '../../client/dist'));
  const log = (...a: unknown[]) => !opts.quiet && console.log('[gw]', ...a);

  const json = (res: ServerResponse, code: number, body: unknown) => {
    res.writeHead(code, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
    res.end(JSON.stringify(body));
  };

  const readBody = (req: IncomingMessage): Promise<any> =>
    new Promise((ok, fail) => {
      let data = '';
      req.on('data', (c) => {
        data += c;
        if (data.length > 10_000) req.destroy();
      });
      req.on('end', () => {
        try {
          ok(data ? JSON.parse(data) : {});
        } catch (e) {
          fail(e);
        }
      });
      req.on('error', fail);
    });

  // naive per-IP limiter for auth endpoints
  const authHits = new Map<string, { n: number; reset: number }>();
  const limited = (ip: string) => {
    const now = Date.now();
    const h = authHits.get(ip);
    if (!h || h.reset < now) {
      authHits.set(ip, { n: 1, reset: now + 60_000 });
      return false;
    }
    return ++h.n > 20;
  };

  const profileFor = (uid: number) => world.online.get(uid)?.profile ?? db.loadPilot(uid)?.profile;

  async function api(req: IncomingMessage, res: ServerResponse, path: string) {
    const ip = req.socket.remoteAddress ?? '?';
    if (req.method === 'POST' && (path === '/api/register' || path === '/api/login')) {
      if (limited(ip)) return json(res, 429, { error: 'Too many attempts, try again in a minute' });
      const body = await readBody(req).catch(() => null);
      const username = String(body?.username ?? '').trim();
      const password = String(body?.password ?? '');
      if (path === '/api/register') {
        const faction = body?.faction as FactionId;
        if (!/^[A-Za-z0-9_]{3,16}$/.test(username)) return json(res, 400, { error: 'Name must be 3–16 letters, numbers or _' });
        if (password.length < 6) return json(res, 400, { error: 'Password must be at least 6 characters' });
        if (!FACTION_IDS.includes(faction)) return json(res, 400, { error: 'Pick a faction' });
        if (isOffensive(username)) return json(res, 400, { error: 'Please choose a different pilot name' });
        if (body?.acceptTerms !== true) return json(res, 400, { error: 'Please accept the Terms of Service' });
        if (db.findUser(username)) return json(res, 409, { error: 'That pilot name is taken' });
        const { hash, salt } = hashPassword(password);
        const pilot = db.createUser(username, hash, salt, faction);
        log('registered', username, faction);
        return json(res, 200, { token: tokens.sign(pilot.id), pilot } satisfies AuthResponse);
      }
      const user = db.findUser(username);
      if (!user || !verifyPassword(password, user.salt, user.pass)) return json(res, 401, { error: 'Wrong pilot name or password' });
      return json(res, 200, { token: tokens.sign(user.id), pilot: profileFor(user.id)! } satisfies AuthResponse);
    }
    if (req.method === 'GET' && path === '/api/me') {
      const uid = tokens.verify((req.headers.authorization ?? '').replace(/^Bearer /, ''));
      const pilot = uid !== null ? profileFor(uid) : undefined;
      if (!pilot) return json(res, 401, { error: 'Session expired' });
      return json(res, 200, { pilot });
    }
    if (req.method === 'POST' && path === '/api/account/delete') {
      const uid = tokens.verify((req.headers.authorization ?? '').replace(/^Bearer /, ''));
      if (uid === null) return json(res, 401, { error: 'Session expired' });
      const body = await readBody(req).catch(() => null);
      const user = db.findUserById(uid);
      if (!user || !verifyPassword(String(body?.password ?? ''), user.salt, user.pass)) return json(res, 403, { error: 'Wrong password' });
      world.kick(uid, 'Account deleted');
      db.deleteUser(uid);
      log('deleted account', user.username);
      return json(res, 200, { ok: true });
    }
    if (req.method === 'GET' && path === '/api/admin/reports') {
      const key = process.env.GW_ADMIN_KEY;
      if (!key || req.headers['x-admin-key'] !== key) return json(res, 403, { error: 'Forbidden' });
      return json(res, 200, { reports: db.reports() });
    }
    if (req.method === 'GET' && path === '/api/config') return json(res, 200, { devTools });
    if (req.method === 'POST' && path === '/api/dev/test-account') {
      if (!devTools) return json(res, 404, { error: 'Not found' });
      const body = await readBody(req).catch(() => ({}));
      const faction = FACTION_IDS.includes(body?.faction) ? (body.faction as FactionId) : FACTION_IDS[Math.floor(Math.random() * FACTION_IDS.length)];
      let username = '';
      for (let i = 0; i < 20 && (!username || db.findUser(username)); i++) username = 'Test' + Math.floor(1000 + Math.random() * 9000);
      const password = 'test1234';
      const { hash, salt } = hashPassword(password);
      const pilot = db.createUser(username, hash, salt, faction);
      pilot.tutorial = -1;
      pilot.credits += 50000;
      pilot.aether += 5000;
      db.savePilot({ profile: pilot, sector: FACTIONS[faction].homeSector, x: -1, y: -1 });
      log('test account', username);
      return json(res, 200, { token: tokens.sign(pilot.id), pilot, password });
    }
    if (req.method === 'GET' && path === '/api/leaderboard') return json(res, 200, { rows: db.leaderboard(50) });
    if (req.method === 'GET' && path === '/api/stats') {
      const sectors: Record<string, number> = {};
      for (const [id, s] of world.sectors) sectors[id] = s.players.size;
      const hours = Math.max(1 / 60, (Date.now() - world.econ.since) / 3600000);
      return json(res, 200, { online: world.online.size, sectors, economy: { ...world.econ, hours: +hours.toFixed(2) } });
    }
    json(res, 404, { error: 'Not found' });
  }

  function serveStatic(res: ServerResponse, path: string) {
    if (!existsSync(staticDir)) {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      return res.end('Galaxy Wars server is running. Build the client (npm run build) to serve it here.');
    }
    let file = normalize(join(staticDir, decodeURIComponent(path)));
    if (!file.startsWith(staticDir)) {
      res.writeHead(403);
      return res.end();
    }
    if (!existsSync(file) || statSync(file).isDirectory()) file = join(staticDir, 'index.html');
    res.writeHead(200, {
      'Content-Type': MIME[extname(file)] ?? 'application/octet-stream',
      'Cache-Control': file.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
    });
    res.end(readFileSync(file));
  }

  const http = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://x');
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      });
      return res.end();
    }
    if (url.pathname === '/health') return json(res, 200, { ok: true, online: world.online.size });
    if (url.pathname.startsWith('/api/')) {
      api(req, res, url.pathname).catch((e) => {
        console.error(e);
        json(res, 500, { error: 'Server error' });
      });
      return;
    }
    serveStatic(res, url.pathname);
  });

  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
  http.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url ?? '/', 'http://x');
    if (url.pathname !== '/ws') return socket.destroy();
    const uid = tokens.verify(url.searchParams.get('token'));
    if (uid === null) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      return socket.destroy();
    }
    wss.handleUpgrade(req, socket, head, (ws) => onSocket(ws, uid));
  });

  function onSocket(ws: WebSocket, uid: number) {
    const send = (m: ServerMsg) => ws.readyState === ws.OPEN && ws.send(JSON.stringify(m));
    const player: Player | null = world.join(uid, { send, close: (r) => ws.close(4000, r) });
    if (!player) return ws.close(4001, 'no pilot');
    log('join', player.profile.name);
    let budget = 40;
    const refill = setInterval(() => (budget = 40), 1000);
    ws.on('message', (raw) => {
      if (--budget < 0) return;
      let msg: ClientMsg;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }
      if (msg && typeof msg.t === 'string') world.handle(player, msg);
    });
    ws.on('close', () => {
      clearInterval(refill);
      if (world.online.get(uid) === player) world.leave(player);
      log('leave', player.profile.name);
    });
  }

  world.start();
  return new Promise<{ port: number; close: () => Promise<void>; world: World }>((ok) => {
    http.listen(port, () => {
      const addr = http.address();
      const actual = typeof addr === 'object' && addr ? addr.port : port;
      log(`listening on :${actual}`);
      ok({
        port: actual,
        world,
        close: () =>
          new Promise<void>((done) => {
            world.stop();
            world.online.clear(); // already saved; prevents late saves after db.close
            for (const c of wss.clients) c.terminate();
            wss.close();
            http.close(() => {
              db.close();
              done();
            });
          }),
      });
    });
  });
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  startServer().then((srv) => {
    const shutdown = () => srv.close().then(() => process.exit(0));
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  });
}
