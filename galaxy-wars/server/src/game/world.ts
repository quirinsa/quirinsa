import {
  AMMO,
  AMMO_IDS,
  AMMO_PACK,
  BOOST_COOLDOWN_MS,
  BOOST_DURATION_MS,
  BOOST_MULT,
  BOX_PICKUP_RADIUS,
  CHAT_MAX,
  EntKind,
  FACTIONS,
  FLAG_ATTACKING,
  FLAG_BOOST,
  FLAG_JUMPING,
  FLAG_SAFE,
  HULL_REPAIR_DELAY_MS,
  HULL_REPAIR_PCT,
  ITEMS,
  JUMP_DELAY_MS,
  LASER_COOLDOWN_MS,
  LASER_RANGE,
  NPCS,
  NPC_LEASH,
  PORTAL_RADIUS,
  PVP_HONOR,
  ROCKET_COOLDOWN_MS,
  ROCKET_DAMAGE,
  ROCKET_RANGE,
  SAFE_ZONE_RADIUS,
  SECTORS,
  SHIELD_REGEN_DELAY_MS,
  SHIELD_REGEN_PCT,
  SHIPS,
  TICK_RATE,
  VIEW_RADIUS,
  applyDamage,
  autoEquip,
  clamp,
  dist2,
  formatNum,
  levelForXp,
  shipStats,
  validateLoadout,
  type AmmoId,
  type ClientMsg,
  type EntDef,
  type EntState,
  type Fx,
  type PilotProfile,
  type SectorDef,
  type ServerMsg,
} from '@gw/shared';
import type { Db } from '../db';
import { isShip, newId, type Box, type BoxType, type Ent, type Npc, type Player, type Ship, type Sink } from './entities';

const DT = 1 / TICK_RATE;
const rand = (a: number, b: number) => a + Math.random() * (b - a);

interface Respawn {
  at: number;
  spawn: () => void;
}

export class Sector {
  ents = new Map<number, Ent>();
  players = new Set<Player>();
  fx: { fx: Fx; x: number; y: number }[] = [];
  respawns: Respawn[] = [];
  richness: number;

  constructor(public def: SectorDef, private world: World) {
    this.richness = def.owner ? 1 : 2;
    for (const { type, count } of def.npcs) for (let i = 0; i < count; i++) this.spawnNpc(type);
    for (let i = 0; i < def.bonusBoxes; i++) this.spawnBox();
  }

  get now() {
    return this.world.now;
  }

  inSafeZone(x: number, y: number) {
    const b = this.def.base;
    return !!b && dist2(x, y, b.x, b.y) < SAFE_ZONE_RADIUS * SAFE_ZONE_RADIUS;
  }

  randomOpenPoint(margin = 300): { x: number; y: number } {
    for (let i = 0; i < 30; i++) {
      const x = rand(margin, this.def.width - margin);
      const y = rand(margin, this.def.height - margin);
      const b = this.def.base;
      if (b && dist2(x, y, b.x, b.y) < (SAFE_ZONE_RADIUS + 400) ** 2) continue;
      if (this.def.portals.some((p) => dist2(x, y, p.x, p.y) < 500 * 500)) continue;
      return { x, y };
    }
    return { x: this.def.width / 2, y: this.def.height / 2 };
  }

  spawnNpc(type: string) {
    const def = NPCS[type];
    const p = this.randomOpenPoint(400);
    const npc: Npc = {
      kind: EntKind.Npc,
      id: newId(),
      def,
      x: p.x,
      y: p.y,
      angle: rand(0, Math.PI * 2),
      hull: def.hull,
      maxHull: def.hull,
      shield: def.shield,
      maxShield: def.shield,
      speed: def.speed,
      destX: p.x,
      destY: p.y,
      targetId: null,
      attacking: false,
      lastFire: 0,
      lastDamagedAt: 0,
      boostUntil: 0,
      dead: false,
      homeX: p.x,
      homeY: p.y,
      state: 'wander',
      chaseId: null,
      orbitDir: Math.random() < 0.5 ? 1 : -1,
      damagers: new Map(),
    };
    this.ents.set(npc.id, npc);
  }

  spawnBox() {
    const p = this.randomOpenPoint(200);
    const roll = Math.random();
    const type: BoxType = roll < 0.6 ? 'credits' : roll < 0.85 ? 'ammo' : 'aether';
    const amount =
      type === 'credits' ? Math.round(rand(300, 1500) * this.richness) : type === 'aether' ? Math.round(rand(3, 15) * this.richness) : Math.round(rand(20, 60) * this.richness);
    const box: Box = { kind: EntKind.Box, id: newId(), x: p.x, y: p.y, angle: rand(0, 6.28), type, amount };
    this.ents.set(box.id, box);
  }

  addFx(fx: Fx, x: number, y: number) {
    this.fx.push({ fx, x, y });
  }
}

export class World {
  sectors = new Map<string, Sector>();
  online = new Map<number, Player>();
  now = Date.now();
  tickCount = 0;
  private timer: NodeJS.Timeout | null = null;
  private lastSave = Date.now();

  constructor(private db: Db) {
    for (const def of Object.values(SECTORS)) this.sectors.set(def.id, new Sector(def, this));
  }

  start() {
    let next = Date.now();
    const loop = () => {
      this.tick();
      next += 1000 / TICK_RATE;
      this.timer = setTimeout(loop, Math.max(0, next - Date.now()));
    };
    loop();
  }

  stop() {
    if (this.timer) clearTimeout(this.timer);
    for (const p of this.online.values()) this.save(p);
  }

  // ------------------------------------------------------------------ sessions

  join(userId: number, sink: Sink): Player | null {
    const existing = this.online.get(userId);
    if (existing) {
      existing.sink.send({ t: 'kicked', reason: 'Logged in from another device' });
      existing.sink.close('replaced');
      this.leave(existing);
    }
    const saved = this.db.loadPilot(userId);
    if (!saved) return null;
    const profile = saved.profile;
    const stats = shipStats(profile.ship, profile.loadout);
    const p: Player = {
      kind: EntKind.Player,
      id: newId(),
      userId,
      sink,
      profile,
      faction: profile.faction,
      x: 0,
      y: 0,
      angle: 0,
      hull: stats.maxHull,
      maxHull: stats.maxHull,
      shield: stats.maxShield,
      maxShield: stats.maxShield,
      speed: stats.speed,
      laserDamage: stats.laserDamage,
      laserCount: stats.laserCount,
      destX: 0,
      destY: 0,
      targetId: null,
      attacking: false,
      lastFire: 0,
      lastDamagedAt: 0,
      lastDealtAt: 0,
      boostUntil: 0,
      dead: false,
      ammo: 'x1',
      rocketReadyAt: 0,
      boostReadyAt: 0,
      jumpAt: 0,
      jumpPortal: -1,
      known: new Set(),
    };
    this.online.set(userId, p);

    let sector = this.sectors.get(saved.sector);
    let { x, y } = saved;
    if (!sector || !this.canEnter(p, sector.def) || x < 0) {
      sector = this.homeSector(p);
      ({ x, y } = this.spawnPoint(sector));
    }
    this.place(p, sector, x, y);
    sink.send({ t: 'welcome', you: p.id, pilot: profile, sector: { id: sector.def.id, name: sector.def.name }, serverTime: this.now });
    sink.send({ t: 'toast', text: `Welcome back, ${profile.name}`, kind: 'info' });
    return p;
  }

  leave(p: Player) {
    this.save(p);
    const s = this.sectorOf(p);
    if (s) {
      s.ents.delete(p.id);
      s.players.delete(p);
    }
    if (this.online.get(p.userId) === p) this.online.delete(p.userId);
  }

  private save(p: Player) {
    const s = this.sectorOf(p);
    this.db.savePilot({ profile: p.profile, sector: s?.def.id ?? FACTIONS[p.faction].homeSector, x: p.dead ? -1 : p.x, y: p.dead ? -1 : p.y });
  }

  private sectorIndex = new Map<number, Sector>();
  sectorOf(e: { id: number }) {
    return this.sectorIndex.get(e.id);
  }

  private homeSector(p: Player) {
    return this.sectors.get(FACTIONS[p.faction].homeSector)!;
  }

  private spawnPoint(s: Sector) {
    const b = s.def.base ?? { x: s.def.width / 2, y: s.def.height / 2 };
    return { x: b.x + rand(-150, 150), y: b.y + rand(-150, 150) };
  }

  canEnter(p: Player, def: SectorDef) {
    return def.owner === null || def.owner === p.faction;
  }

  private place(p: Player, s: Sector, x: number, y: number) {
    const old = this.sectorOf(p);
    if (old) {
      old.ents.delete(p.id);
      old.players.delete(p);
    }
    s.ents.set(p.id, p);
    s.players.add(p);
    this.sectorIndex.set(p.id, s);
    p.x = p.destX = clamp(x, 50, s.def.width - 50);
    p.y = p.destY = clamp(y, 50, s.def.height - 50);
    p.targetId = null;
    p.attacking = false;
    p.known.clear();
  }

  // ------------------------------------------------------------------ input

  handle(p: Player, msg: ClientMsg) {
    const s = this.sectorOf(p);
    if (!s) return;
    switch (msg.t) {
      case 'move': {
        if (p.dead || p.jumpAt) return;
        if (!Number.isFinite(msg.x) || !Number.isFinite(msg.y)) return;
        p.destX = clamp(msg.x, 30, s.def.width - 30);
        p.destY = clamp(msg.y, 30, s.def.height - 30);
        break;
      }
      case 'target': {
        if (msg.id === null) {
          p.targetId = null;
          p.attacking = false;
          return;
        }
        const t = s.ents.get(msg.id);
        if (!t || !isShip(t) || t === p || dist2(p.x, p.y, t.x, t.y) > VIEW_RADIUS ** 2) return;
        if (p.targetId !== t.id) p.attacking = false;
        p.targetId = t.id;
        break;
      }
      case 'attack': {
        if (p.dead) return;
        p.attacking = !!msg.on && p.targetId !== null;
        break;
      }
      case 'ammo': {
        if (!AMMO_IDS.includes(msg.ammo)) return;
        if (msg.ammo !== 'x1' && (p.profile.ammo[msg.ammo] ?? 0) <= 0) {
          p.sink.send({ t: 'toast', text: `Out of ${AMMO[msg.ammo].name} ammo`, kind: 'error' });
          return;
        }
        p.ammo = msg.ammo;
        break;
      }
      case 'ability': {
        if (p.dead) return;
        if (msg.a === 'boost' && this.now >= p.boostReadyAt) {
          p.boostUntil = this.now + BOOST_DURATION_MS;
          p.boostReadyAt = this.now + BOOST_COOLDOWN_MS;
        } else if (msg.a === 'rocket' && this.now >= p.rocketReadyAt) {
          const t = p.targetId !== null ? s.ents.get(p.targetId) : undefined;
          if (!t || !isShip(t) || t.dead) return;
          if (dist2(p.x, p.y, t.x, t.y) > ROCKET_RANGE ** 2) {
            p.sink.send({ t: 'toast', text: 'Target out of rocket range', kind: 'error' });
            return;
          }
          if (!this.canDamage(s, p, t)) return;
          p.rocketReadyAt = this.now + ROCKET_COOLDOWN_MS;
          s.addFx({ k: 'rocket', a: p.id, b: t.id }, p.x, p.y);
          this.damage(s, p, t, ROCKET_DAMAGE * rand(0.9, 1.1));
        }
        break;
      }
      case 'jump': {
        if (p.dead || p.jumpAt) return;
        const idx = s.def.portals.findIndex((pt) => dist2(p.x, p.y, pt.x, pt.y) < PORTAL_RADIUS ** 2);
        if (idx < 0) return;
        const dest = SECTORS[s.def.portals[idx].to];
        if (!this.canEnter(p, dest)) {
          p.sink.send({ t: 'toast', text: `${dest.name} is controlled by the ${FACTIONS[dest.owner!].name}`, kind: 'error' });
          return;
        }
        p.jumpAt = this.now + JUMP_DELAY_MS;
        p.jumpPortal = idx;
        p.destX = p.x;
        p.destY = p.y;
        p.attacking = false;
        break;
      }
      case 'respawn': {
        if (!p.dead) return;
        const home = this.homeSector(p);
        const pt = this.spawnPoint(home);
        p.dead = false;
        p.hull = p.maxHull;
        p.shield = p.maxShield;
        this.place(p, home, pt.x, pt.y);
        p.sink.send({ t: 'sector', sector: { id: home.def.id, name: home.def.name }, x: p.x, y: p.y });
        break;
      }
      case 'chat': {
        const text = String(msg.text ?? '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, CHAT_MAX);
        if (!text) return;
        const out: ServerMsg = { t: 'chat', from: p.profile.name, f: p.faction, text };
        for (const other of this.online.values()) other.sink.send(out);
        break;
      }
      case 'buy':
        this.buy(p, msg.item, msg.qty ?? 1);
        break;
      case 'equip': {
        if (this.inCombat(p)) return void p.sink.send({ t: 'toast', text: "Can't refit during combat", kind: 'error' });
        const lo = { lasers: [...(msg.loadout?.lasers ?? [])], gens: [...(msg.loadout?.gens ?? [])] };
        if (!validateLoadout(p.profile.ship, lo, p.profile.items)) return void p.sink.send({ t: 'toast', text: 'Invalid loadout', kind: 'error' });
        p.profile.loadout = lo;
        this.refreshStats(p);
        p.sink.send({ t: 'pilot', pilot: p.profile });
        break;
      }
      case 'ship':
        this.switchShip(p, msg.id);
        break;
      case 'ping':
        p.sink.send({ t: 'pong', ts: msg.ts, serverTime: this.now });
        break;
    }
  }

  private inCombat(p: Player) {
    return this.now - Math.max(p.lastDamagedAt, p.lastDealtAt) < 5000;
  }

  private pay(p: Player, price: number, currency: 'credits' | 'aether'): boolean {
    if (p.profile[currency] < price) {
      p.sink.send({ t: 'toast', text: `Not enough ${currency}`, kind: 'error' });
      return false;
    }
    p.profile[currency] -= price;
    return true;
  }

  private buy(p: Player, itemId: string, qtyRaw: number) {
    const qty = clamp(Math.floor(Number(qtyRaw) || 1), 1, 50);
    if (itemId === 'x2' || itemId === 'x3') {
      const a = AMMO[itemId as AmmoId];
      if (!this.pay(p, a.packPrice * qty, a.currency)) return;
      p.profile.ammo[a.id] = (p.profile.ammo[a.id] ?? 0) + AMMO_PACK * qty;
      p.sink.send({ t: 'toast', text: `+${AMMO_PACK * qty} ${a.name}`, kind: 'reward' });
    } else {
      const item = ITEMS[itemId];
      if (!item) return;
      if (!this.pay(p, item.price * qty, item.currency)) return;
      p.profile.items[item.id] = (p.profile.items[item.id] ?? 0) + qty;
      // auto-equip into free slots
      const ship = SHIPS[p.profile.ship];
      const list = item.kind === 'laser' ? p.profile.loadout.lasers : p.profile.loadout.gens;
      const slots = item.kind === 'laser' ? ship.laserSlots : ship.genSlots;
      for (let i = 0; i < qty && list.length < slots; i++) list.push(item.id);
      this.refreshStats(p);
      p.sink.send({ t: 'toast', text: `Purchased ${qty}× ${item.name}`, kind: 'reward' });
    }
    p.sink.send({ t: 'pilot', pilot: p.profile });
  }

  private switchShip(p: Player, shipId: string) {
    const ship = SHIPS[shipId];
    if (!ship) return;
    if (this.inCombat(p)) return void p.sink.send({ t: 'toast', text: "Can't switch ships during combat", kind: 'error' });
    if (!p.profile.ownedShips.includes(ship.id)) {
      if (!this.pay(p, ship.price, ship.currency)) return;
      p.profile.ownedShips.push(ship.id);
      p.sink.send({ t: 'toast', text: `${ship.name} added to your hangar`, kind: 'reward' });
    }
    p.profile.ship = ship.id;
    p.profile.loadout = autoEquip(p.profile);
    this.refreshStats(p, true);
    p.sink.send({ t: 'pilot', pilot: p.profile });
  }

  private refreshStats(p: Player, full = false) {
    const st = shipStats(p.profile.ship, p.profile.loadout);
    const hullPct = p.hull / p.maxHull;
    p.maxHull = st.maxHull;
    p.maxShield = st.maxShield;
    p.speed = st.speed;
    p.laserDamage = st.laserDamage;
    p.laserCount = st.laserCount;
    p.hull = full ? st.maxHull : Math.max(1, Math.round(st.maxHull * hullPct));
    p.shield = full ? st.maxShield : Math.min(p.shield, st.maxShield);
  }

  // ------------------------------------------------------------------ combat

  canDamage(s: Sector, a: Ship, v: Ship): boolean {
    if (a === v || v.dead || a.dead) return false;
    if (a.kind === EntKind.Npc && v.kind === EntKind.Npc) return false;
    if (v.kind === EntKind.Player && v.jumpAt) return false;
    if (a.kind === EntKind.Player && v.kind === EntKind.Player) {
      if (a.faction === v.faction || !s.def.pvp) return false;
      if (s.inSafeZone(a.x, a.y) || s.inSafeZone(v.x, v.y)) return false;
    }
    if (a.kind === EntKind.Npc && v.kind === EntKind.Player && s.inSafeZone(v.x, v.y)) return false;
    return true;
  }

  damage(s: Sector, a: Ship, v: Ship, amount: number) {
    const dmg = Math.round(amount);
    const r = applyDamage(v.hull, v.shield, dmg);
    v.hull = r.hull;
    v.shield = r.shield;
    v.lastDamagedAt = this.now;
    if (a.kind === EntKind.Player) a.lastDealtAt = this.now;
    s.addFx({ k: 'hit', id: v.id, dmg }, v.x, v.y);
    if (v.kind === EntKind.Npc) {
      if (a.kind === EntKind.Player) {
        v.damagers.set(a.id, (v.damagers.get(a.id) ?? 0) + dmg);
        if (v.state !== 'chase' || v.chaseId === null) {
          v.state = 'chase';
          v.chaseId = a.id;
        }
      }
    }
    if (v.hull <= 0) this.kill(s, v, a);
  }

  private kill(s: Sector, v: Ship, killer: Ship) {
    v.dead = true;
    const big = v.kind === EntKind.Player || (v.kind === EntKind.Npc && v.def.size >= 48);
    s.addFx({ k: 'boom', id: v.id, x: v.x, y: v.y, big }, v.x, v.y);
    // clear any locks on the victim
    for (const p of s.players) if (p.targetId === v.id) {
      p.targetId = null;
      p.attacking = false;
    }
    if (v.kind === EntKind.Npc) {
      s.ents.delete(v.id);
      // reward the top damager who's still around, else the killer
      let best: Player | undefined;
      let bestDmg = -1;
      for (const [pid, d] of v.damagers) {
        const e = s.ents.get(pid);
        if (e && e.kind === EntKind.Player && d > bestDmg) {
          best = e;
          bestDmg = d;
        }
      }
      if (!best && killer.kind === EntKind.Player) best = killer;
      if (best) this.reward(best, v.def.xp, v.def.credits, v.def.aether, 0, `${v.def.name} destroyed`);
      const type = v.def.id;
      s.respawns.push({ at: this.now + (v.def.id === 'hydra' ? 120000 : rand(8000, 15000)), spawn: () => s.spawnNpc(type) });
    } else {
      v.attacking = false;
      v.targetId = null;
      v.jumpAt = 0;
      const by = killer.kind === EntKind.Player ? killer.profile.name : killer.def.name;
      v.sink.send({ t: 'dead', by });
      if (killer.kind === EntKind.Player) {
        killer.profile.kills++;
        this.reward(killer, 2000, 5000, 5, PVP_HONOR, `${v.profile.name} destroyed`);
      }
      // NPCs chasing the victim give up
      for (const e of s.ents.values()) if (e.kind === EntKind.Npc && e.chaseId === v.id) {
        e.state = 'return';
        e.chaseId = null;
      }
    }
  }

  private reward(p: Player, xp: number, credits: number, aether: number, honor: number, label: string) {
    const pr = p.profile;
    pr.xp += xp;
    pr.credits += credits;
    pr.aether += aether;
    pr.honor += honor;
    const parts = [`+${formatNum(credits)} CR`, `+${formatNum(xp)} XP`];
    if (aether) parts.push(`+${aether} AE`);
    if (honor) parts.push(`+${honor} Honor`);
    p.sink.send({ t: 'toast', text: `${label}  ${parts.join('  ')}`, kind: 'reward' });
    const lvl = levelForXp(pr.xp);
    if (lvl > pr.level) {
      pr.level = lvl;
      p.sink.send({ t: 'toast', text: `LEVEL UP! You are now level ${lvl}`, kind: 'level' });
    }
    p.sink.send({ t: 'pilot', pilot: pr });
  }

  // ------------------------------------------------------------------ tick

  tick() {
    this.now = Date.now();
    this.tickCount++;
    for (const s of this.sectors.values()) this.tickSector(s);
    if (this.now - this.lastSave > 30000) {
      this.lastSave = this.now;
      for (const p of this.online.values()) this.save(p);
    }
  }

  private moveShip(s: Sector, e: Ship, speedMult = 1) {
    const dx = e.destX - e.x;
    const dy = e.destY - e.y;
    const d = Math.hypot(dx, dy);
    const step = e.speed * speedMult * DT;
    if (d > 1) {
      if (d <= step) {
        e.x = e.destX;
        e.y = e.destY;
      } else {
        e.x += (dx / d) * step;
        e.y += (dy / d) * step;
      }
      e.angle = Math.atan2(dy, dx);
    }
    e.x = clamp(e.x, 0, s.def.width);
    e.y = clamp(e.y, 0, s.def.height);
  }

  private regen(e: Ship) {
    const since = this.now - e.lastDamagedAt;
    if (since > SHIELD_REGEN_DELAY_MS && e.shield < e.maxShield) e.shield = Math.min(e.maxShield, e.shield + e.maxShield * SHIELD_REGEN_PCT * DT);
    if (since > HULL_REPAIR_DELAY_MS && e.hull < e.maxHull) e.hull = Math.min(e.maxHull, e.hull + e.maxHull * HULL_REPAIR_PCT * DT);
  }

  private tickSector(s: Sector) {
    const now = this.now;
    // respawns
    if (s.respawns.length) {
      s.respawns = s.respawns.filter((r) => {
        if (r.at <= now) {
          r.spawn();
          return false;
        }
        return true;
      });
    }

    for (const e of s.ents.values()) {
      if (e.kind === EntKind.Player) this.tickPlayer(s, e);
      else if (e.kind === EntKind.Npc) this.tickNpc(s, e);
    }

    this.broadcast(s);
    s.fx.length = 0;
  }

  private tickPlayer(s: Sector, p: Player) {
    if (p.dead) return;
    const now = this.now;
    if (p.jumpAt) {
      if (now >= p.jumpAt) {
        const portal = s.def.portals[p.jumpPortal];
        p.jumpAt = 0;
        const dest = this.sectors.get(portal.to)!;
        this.place(p, dest, portal.toX, portal.toY);
        p.sink.send({ t: 'sector', sector: { id: dest.def.id, name: dest.def.name }, x: p.x, y: p.y });
      }
      return;
    }
    this.moveShip(s, p, now < p.boostUntil ? BOOST_MULT : 1);
    this.regen(p);

    // bonus boxes
    for (const e of s.ents.values()) {
      if (e.kind !== EntKind.Box) continue;
      if (dist2(p.x, p.y, e.x, e.y) < BOX_PICKUP_RADIUS * BOX_PICKUP_RADIUS) this.pickup(s, p, e);
    }

    const t = p.targetId !== null ? s.ents.get(p.targetId) : undefined;
    if (p.targetId !== null && (!t || !isShip(t) || t.dead)) {
      p.targetId = null;
      p.attacking = false;
      return;
    }
    if (t && isShip(t)) {
      const d2 = dist2(p.x, p.y, t.x, t.y);
      if (p.attacking) {
        p.angle = Math.atan2(t.y - p.y, t.x - p.x);
        if (d2 <= LASER_RANGE * LASER_RANGE && now - p.lastFire >= LASER_COOLDOWN_MS && p.laserDamage > 0 && this.canDamage(s, p, t)) {
          let ammo = p.ammo;
          if (ammo !== 'x1') {
            if ((p.profile.ammo[ammo] ?? 0) <= 0) {
              p.ammo = ammo = 'x1';
              p.sink.send({ t: 'toast', text: 'Out of ammo — switched to x1', kind: 'error' });
            } else {
              p.profile.ammo[ammo] -= 1;
            }
          }
          p.lastFire = now;
          s.addFx({ k: 'laser', a: p.id, b: t.id, ammo, n: p.laserCount }, p.x, p.y);
          this.damage(s, p, t, p.laserDamage * AMMO[ammo].mult * rand(0.85, 1.15));
        }
      }
    }
  }

  private pickup(s: Sector, p: Player, b: Box) {
    s.ents.delete(b.id);
    s.addFx({ k: 'pickup', id: b.id, x: b.x, y: b.y }, b.x, b.y);
    const pr = p.profile;
    let text = '';
    if (b.type === 'credits') {
      pr.credits += b.amount;
      text = `+${formatNum(b.amount)} CR`;
    } else if (b.type === 'aether') {
      pr.aether += b.amount;
      text = `+${b.amount} AE`;
    } else {
      const ammo: AmmoId = Math.random() < 0.8 ? 'x2' : 'x3';
      pr.ammo[ammo] = (pr.ammo[ammo] ?? 0) + b.amount;
      text = `+${b.amount} ${AMMO[ammo].name}`;
    }
    p.sink.send({ t: 'toast', text: `Bonus box  ${text}`, kind: 'reward' });
    p.sink.send({ t: 'pilot', pilot: pr });
    s.respawns.push({ at: this.now + rand(15000, 30000), spawn: () => s.spawnBox() });
  }

  private tickNpc(s: Sector, n: Npc) {
    const now = this.now;
    const def = n.def;
    if (n.state === 'wander') {
      if (dist2(n.x, n.y, n.destX, n.destY) < 100 || Math.random() < 0.004) {
        const a = rand(0, Math.PI * 2);
        const r = rand(100, 600);
        n.destX = clamp(n.homeX + Math.cos(a) * r, 100, s.def.width - 100);
        n.destY = clamp(n.homeY + Math.sin(a) * r, 100, s.def.height - 100);
      }
      if (def.aggressive && this.tickCount % 5 === n.id % 5) {
        let best: Player | undefined;
        let bestD = def.aggroRange * def.aggroRange;
        for (const p of s.players) {
          if (p.dead || p.jumpAt || s.inSafeZone(p.x, p.y)) continue;
          const d = dist2(n.x, n.y, p.x, p.y);
          if (d < bestD) {
            best = p;
            bestD = d;
          }
        }
        if (best) {
          n.state = 'chase';
          n.chaseId = best.id;
        }
      }
      n.speed = def.speed * 0.45;
    } else if (n.state === 'chase') {
      const t = n.chaseId !== null ? s.ents.get(n.chaseId) : undefined;
      if (!t || t.kind !== EntKind.Player || t.dead || t.jumpAt || s.inSafeZone(t.x, t.y) || dist2(n.x, n.y, n.homeX, n.homeY) > NPC_LEASH * NPC_LEASH) {
        n.state = 'return';
        n.chaseId = null;
      } else {
        n.speed = def.speed;
        const d = Math.sqrt(dist2(n.x, n.y, t.x, t.y));
        const orbit = 260 + def.size * 2;
        if (d > orbit + 60) {
          n.destX = t.x;
          n.destY = t.y;
        } else {
          const a = Math.atan2(n.y - t.y, n.x - t.x) + 0.5 * n.orbitDir;
          n.destX = t.x + Math.cos(a) * orbit;
          n.destY = t.y + Math.sin(a) * orbit;
        }
        if (s.inSafeZone(n.destX, n.destY)) {
          n.destX = n.x;
          n.destY = n.y;
        }
        if (d < 620 && now - n.lastFire >= 1000 && this.canDamage(s, n, t)) {
          n.lastFire = now;
          s.addFx({ k: 'laser', a: n.id, b: t.id, ammo: 'x1', n: def.size >= 48 ? 2 : 1 }, n.x, n.y);
          this.damage(s, n, t, def.damage * rand(0.85, 1.15));
        }
      }
    } else {
      n.destX = n.homeX;
      n.destY = n.homeY;
      n.speed = def.speed;
      if (dist2(n.x, n.y, n.homeX, n.homeY) < 150 * 150) {
        n.state = 'wander';
        n.damagers.clear();
      }
    }
    if (n.state !== 'chase' && now - n.lastDamagedAt > 4000) {
      // out of combat NPCs heal quickly so they can't be cheesed
      n.hull = Math.min(n.maxHull, n.hull + n.maxHull * 0.1 * DT);
      n.shield = Math.min(n.maxShield, n.shield + n.maxShield * 0.1 * DT);
    }
    this.moveShip(s, n);
    if (n.state === 'chase' && n.chaseId !== null) {
      const t = s.ents.get(n.chaseId);
      if (t) n.angle = Math.atan2(t.y - n.y, t.x - n.x);
    }
  }

  // ------------------------------------------------------------------ snapshots

  private entDef(e: Ent): EntDef {
    const x = Math.round(e.x);
    const y = Math.round(e.y);
    if (e.kind === EntKind.Player) return { i: e.id, k: e.kind, t: e.profile.ship, name: e.profile.name, f: e.faction, lvl: e.profile.level, x, y };
    if (e.kind === EntKind.Npc) return { i: e.id, k: e.kind, t: e.def.id, name: e.def.name, x, y };
    return { i: e.id, k: e.kind, t: e.type, x, y };
  }

  private entState(s: Sector, e: Ent): EntState {
    if (e.kind === EntKind.Box) return [e.id, Math.round(e.x), Math.round(e.y), 0, 100, 0, 0];
    let flags = 0;
    if (e.attacking || (e.kind === EntKind.Npc && e.state === 'chase')) flags |= FLAG_ATTACKING;
    if (e.boostUntil > this.now) flags |= FLAG_BOOST;
    if (e.kind === EntKind.Player) {
      if (s.inSafeZone(e.x, e.y)) flags |= FLAG_SAFE;
      if (e.jumpAt) flags |= FLAG_JUMPING;
    }
    return [
      e.id,
      Math.round(e.x),
      Math.round(e.y),
      Math.round(e.angle * 100),
      Math.ceil((e.hull / e.maxHull) * 100),
      e.maxShield ? Math.ceil((e.shield / e.maxShield) * 100) : 0,
      flags,
    ];
  }

  private broadcast(s: Sector) {
    const r2 = VIEW_RADIUS * VIEW_RADIUS;
    for (const p of s.players) {
      const visible: Ent[] = [];
      if (!p.dead) {
        for (const e of s.ents.values()) {
          if (e.kind === EntKind.Player && e.dead) continue;
          if (dist2(p.x, p.y, e.x, e.y) <= r2) visible.push(e);
        }
      }
      const n: EntDef[] = [];
      const ids = new Set<number>();
      for (const e of visible) {
        ids.add(e.id);
        if (!p.known.has(e.id)) {
          p.known.add(e.id);
          n.push(this.entDef(e));
        }
      }
      const g: number[] = [];
      for (const id of p.known) if (!ids.has(id)) g.push(id);
      for (const id of g) p.known.delete(id);

      const fx: Fx[] = [];
      for (const f of s.fx) if (dist2(p.x, p.y, f.x, f.y) <= r2 * 1.2) fx.push(f.fx);

      const portalNear = !p.dead && s.def.portals.some((pt) => dist2(p.x, p.y, pt.x, pt.y) < PORTAL_RADIUS ** 2);
      const msg: ServerMsg = {
        t: 'snap',
        tick: this.tickCount,
        time: this.now,
        e: visible.map((e) => this.entState(s, e)),
        me: {
          hp: Math.round(p.hull),
          maxHp: p.maxHull,
          sh: Math.round(p.shield),
          maxSh: p.maxShield,
          ammo: p.ammo,
          rocketCd: Math.max(0, p.rocketReadyAt - this.now),
          boostCd: Math.max(0, p.boostReadyAt - this.now),
          target: p.targetId,
          attacking: p.attacking,
          nearPortal: portalNear,
          safe: s.inSafeZone(p.x, p.y),
          speed: p.speed * (p.boostUntil > this.now ? BOOST_MULT : 1),
        },
      };
      if (n.length) msg.n = n;
      if (g.length) msg.g = g;
      if (fx.length) msg.fx = fx;
      p.sink.send(msg);
    }
  }
}

export type { PilotProfile };
