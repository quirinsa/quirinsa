import {
  AMMO,
  AMMO_IDS,
  AMMO_PACK,
  BOOST_COOLDOWN_MS,
  BOOST_DURATION_MS,
  BOOST_MULT,
  BOX_PICKUP_RADIUS,
  CHAT_MAX,
  CRIT_CHANCE,
  CRIT_MULT,
  ELITE_CHANCE,
  ELITE_HP_MULT,
  ELITE_REWARD_MULT,
  NEWBIE_PVP_LEVEL,
  BORDER_ZONE,
  ASTEROIDS_PER_SECTOR,
  CARGO,
  DEFAULT_CARGO,
  ESCORTS,
  FLEET,
  MINING,
  ORE,
  RADIATION_PCT,
  RAD_SHIELD,
  STREAK_WINDOW_MS,
  titleOf,
  RESPEC_COST,
  SKILLS,
  skillMods,
  skillPointsFree,
  type DeathRecap,
  EntKind,
  FACTIONS,
  FLAG_ATTACKING,
  FLAG_BOOST,
  FLAG_JUMPING,
  FLAG_CLOAK,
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
  REPAIR_PULSE_MS,
  ROCKETS,
  ROCKET_IDS,
  rocketRange,
  applyTypedDamage,
  SAFE_ZONE_RADIUS,
  SECTORS,
  SHIELD_REGEN_DELAY_MS,
  SHIELD_REGEN_PCT,
  SHIPS,
  TICK_RATE,
  VIEW_RADIUS,
  autoEquip,
  clamp,
  dist2,
  formatNum,
  levelForXp,
  xpForLevel,
  rangeFalloff,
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
import { cleanChat } from '../moderation';
import { checkAchievements, claimMission, normalizeProfile, onJoin, reroll, track, type ProgressCtx, type ProgressEvent } from './progress';
import { isShip, newId, type Asteroid, type Box, type BoxType, type Ent, type Escort, type Npc, type Player, type Rocket, type Ship, type Sink } from './entities';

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
    for (let i = 0; i < ASTEROIDS_PER_SECTOR; i++) this.spawnAsteroid();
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
    let p = this.randomOpenPoint(400);
    // in home sectors, aggressive aliens stay far from the station so rookies can learn safely
    const b = this.def.base;
    if (def.aggressive && this.def.owner && b) {
      for (let i = 0; i < 20 && Math.hypot(p.x - b.x, p.y - b.y) < 3200; i++) p = this.randomOpenPoint(400);
    }
    const elite = def.id !== 'hydra' && Math.random() < ELITE_CHANCE;
    const hp = elite ? ELITE_HP_MULT : 1;
    const npc: Npc = {
      kind: EntKind.Npc,
      id: newId(),
      def,
      elite,
      x: p.x,
      y: p.y,
      angle: rand(0, Math.PI * 2),
      hull: def.hull * hp,
      maxHull: def.hull * hp,
      shield: def.shield * hp,
      maxShield: def.shield * hp,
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
      nextRocketAt: 0,
    };
    this.ents.set(npc.id, npc);
  }

  spawnAsteroid() {
    const p = this.randomOpenPoint(300);
    const ore = Math.round(rand(120, 260) * this.richness);
    const a: Asteroid = { kind: EntKind.Asteroid, id: newId(), x: p.x, y: p.y, angle: rand(0, 6.28), ore, maxOre: ore, variant: Math.floor(rand(0, 3)) };
    this.ents.set(a.id, a);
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

  /** test tools (money, levels, items) — only when started with GW_DEV_TOOLS=1 */
  devTools = false;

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
    normalizeProfile(profile, userId);
    const stats = shipStats(profile.ship, profile.loadout, profile.skills);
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
      guns: stats.guns,
      maxRange: stats.maxRange,
      rocketsOn: false,
      rocketType: ROCKET_IDS.find((r) => (profile.rockets[r] ?? 0) > 0) ?? 'dart',
      moduleReadyAt: {},
      repairUntil: 0,
      repairPerSec: 0,
      cloakUntil: 0,
      pdReadyAt: {},
      destX: 0,
      destY: 0,
      targetId: null,
      attacking: false,
      lastFire: 0,
      lastDamagedAt: 0,
      lastDealtAt: 0,
      streakTimes: [],
      lastChatAt: 0,
      recentHits: [],
      lifeStart: Date.now(),
      dealtLife: 0,
      wasSafe: true,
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
    sink.send({ t: 'welcome', you: p.id, pilot: profile, sector: { id: sector.def.id, name: sector.def.name }, serverTime: this.now, devTools: this.devTools });
    sink.send({ t: 'toast', text: `Welcome back, ${profile.name}`, kind: 'info' });
    onJoin(this.ctx(p));
    sink.send({ t: 'pilot', pilot: profile });
    return p;
  }

  chatLog: string[] = [];

  /** Remove a player without saving (used for account deletion). */
  kick(userId: number, reason: string) {
    const p = this.online.get(userId);
    if (!p) return;
    const s = this.sectorOf(p);
    if (s) {
      s.ents.delete(p.id);
      s.players.delete(p);
    }
    this.online.delete(userId);
    p.sink.send({ t: 'kicked', reason });
    p.sink.close(reason);
  }

  leave(p: Player) {
    this.save(p);
    const s = this.sectorOf(p);
    if (s) {
      s.ents.delete(p.id);
      s.players.delete(p);
      this.removeEscorts(s, p);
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
    return (def.owner === null || def.owner === p.faction) && p.profile.level >= def.minLevel;
  }

  private place(p: Player, s: Sector, x: number, y: number) {
    const old = this.sectorOf(p);
    if (old) {
      old.ents.delete(p.id);
      old.players.delete(p);
      this.removeEscorts(old, p);
    }
    s.ents.set(p.id, p);
    s.players.add(p);
    this.sectorIndex.set(p.id, s);
    p.x = p.destX = clamp(x, 50, s.def.width - 50);
    p.y = p.destY = clamp(y, 50, s.def.height - 50);
    p.targetId = null;
    p.attacking = false;
    p.known.clear();
    this.spawnEscorts(s, p);
  }

  // ------------------------------------------------------------------ input

  handle(p: Player, msg: ClientMsg) {
    const s = this.sectorOf(p);
    if (!s) return;
    switch (msg.t) {
      case 'move': {
        if (p.dead || p.jumpAt) return;
        if (!Number.isFinite(msg.x) || !Number.isFinite(msg.y)) return;
        // pilots may fly past the edge into the radiation zone
        p.destX = clamp(msg.x, -BORDER_ZONE + 30, s.def.width + BORDER_ZONE - 30);
        p.destY = clamp(msg.y, -BORDER_ZONE + 30, s.def.height + BORDER_ZONE - 30);
        break;
      }
      case 'target': {
        if (msg.id === null) {
          p.targetId = null;
          p.attacking = false;
          return;
        }
        const t = s.ents.get(msg.id);
        if (!t || !(isShip(t) || t.kind === EntKind.Asteroid) || t === p || dist2(p.x, p.y, t.x, t.y) > VIEW_RADIUS ** 2) return;
        if (p.targetId !== t.id) p.attacking = !!msg.attack;
        else if (msg.attack) p.attacking = true;
        p.targetId = t.id;
        if (t.kind === EntKind.Npc) this.track(p, { k: 'lock' });
        if (t.kind === EntKind.Escort && t.ownerId === p.id) {
          p.targetId = null;
          p.attacking = false;
        }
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
        } else if (msg.a === 'rocket') {
          this.setRockets(p, !p.rocketsOn);
        }
        break;
      }
      case 'rockets':
        if (!p.dead) this.setRockets(p, !!msg.on);
        break;
      case 'rocketType': {
        const r = ROCKETS[msg.id];
        if (!r) return;
        if ((p.profile.rockets[r.id] ?? 0) <= 0) return void p.sink.send({ t: 'toast', text: `No ${r.name}s left — buy more in the Shop`, kind: 'error' });
        p.rocketType = r.id;
        break;
      }
      case 'module':
        this.useModule(s, p, Number(msg.index));
        break;
      case 'jump': {
        if (p.dead || p.jumpAt) return;
        const idx = s.def.portals.findIndex((pt) => dist2(p.x, p.y, pt.x, pt.y) < PORTAL_RADIUS ** 2);
        if (idx < 0) return;
        const dest = SECTORS[s.def.portals[idx].to];
        if (!this.canEnter(p, dest)) {
          const why = dest.owner && dest.owner !== p.faction ? `${dest.name} is controlled by the ${FACTIONS[dest.owner].name}` : `${dest.name} requires level ${dest.minLevel}`;
          p.sink.send({ t: 'toast', text: why, kind: 'error' });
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
        p.lifeStart = this.now;
        p.dealtLife = 0;
        p.recentHits = [];
        p.hull = p.maxHull;
        p.shield = p.maxShield;
        this.place(p, home, pt.x, pt.y);
        p.sink.send({ t: 'sector', sector: { id: home.def.id, name: home.def.name }, x: p.x, y: p.y });
        break;
      }
      case 'chat': {
        let text = String(msg.text ?? '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, CHAT_MAX);
        if (!text) return;
        if (this.now - p.lastChatAt < 1000) return void p.sink.send({ t: 'toast', text: 'Slow down — one message per second', kind: 'error' });
        p.lastChatAt = this.now;
        text = cleanChat(text);
        this.chatLog.push(`${p.profile.name}: ${text}`);
        if (this.chatLog.length > 50) this.chatLog.shift();
        const out: ServerMsg = { t: 'chat', from: p.profile.name, f: p.faction, text };
        for (const other of this.online.values()) other.sink.send(out);
        break;
      }
      case 'buy':
        this.buy(p, msg.item, msg.qty ?? 1);
        break;
      case 'equip': {
        if (this.inCombat(p)) return void p.sink.send({ t: 'toast', text: "Can't refit during combat", kind: 'error' });
        const lo = { lasers: [...(msg.loadout?.lasers ?? [])], gens: [...(msg.loadout?.gens ?? [])], modules: [...(msg.loadout?.modules ?? [])] };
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
      case 'claim':
        if (claimMission(this.ctx(p), Number(msg.index))) p.sink.send({ t: 'pilot', pilot: p.profile });
        break;
      case 'reroll':
        if (reroll(this.ctx(p), Number(msg.index))) p.sink.send({ t: 'pilot', pilot: p.profile });
        break;
      case 'title':
        if (msg.id === null || p.profile.achievements.includes(msg.id)) {
          p.profile.title = msg.id;
          p.known.clear(); // re-send our def so the new title shows (simplest: others refresh on re-entry)
          for (const o of s.players) o.known.delete(p.id);
          p.sink.send({ t: 'pilot', pilot: p.profile });
        }
        break;
      case 'report': {
        const name = String(msg.name ?? '').slice(0, 32);
        if (!name || name === p.profile.name) return;
        this.db.addReport(p.userId, name, String(msg.reason ?? 'unspecified'), this.chatLog.filter((l) => l.startsWith(name + ':')).slice(-10).join('\n'));
        p.sink.send({ t: 'toast', text: `Thanks — ${name} has been reported to the moderators`, kind: 'info' });
        break;
      }
      case 'skill': {
        const def = SKILLS.find((k) => k.id === msg.id);
        const pr = p.profile;
        if (!def || (pr.skills[def.id] ?? 0) >= def.max || skillPointsFree(pr.level, pr.skills) <= 0) return;
        pr.skills[def.id] = (pr.skills[def.id] ?? 0) + 1;
        this.refreshStats(p);
        p.sink.send({ t: 'pilot', pilot: pr });
        break;
      }
      case 'respec': {
        const pr = p.profile;
        if (!Object.keys(pr.skills).length) return;
        if (this.inCombat(p)) return void p.sink.send({ t: 'toast', text: "Can't reset skills during combat", kind: 'error' });
        if (!this.pay(p, RESPEC_COST.price, RESPEC_COST.currency)) return;
        pr.skills = {};
        this.refreshStats(p);
        p.sink.send({ t: 'toast', text: 'Skill points refunded', kind: 'info' });
        p.sink.send({ t: 'pilot', pilot: pr });
        break;
      }
      case 'build':
        this.buildEscort(s, p, String(msg.id));
        break;
      case 'dev':
        if (this.devTools) this.devAction(s, p, msg.action);
        break;
      case 'tutorial':
        if (p.profile.tutorial >= 0) {
          p.profile.tutorial = -1;
          p.sink.send({ t: 'pilot', pilot: p.profile });
        }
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
    this.econ.spent[currency] += price;
    return true;
  }

  private buy(p: Player, itemId: string, qtyRaw: number) {
    const qty = clamp(Math.floor(Number(qtyRaw) || 1), 1, 50);
    if (itemId === RAD_SHIELD.id) {
      if (!this.pay(p, RAD_SHIELD.price * qty, RAD_SHIELD.currency)) return;
      const from = Math.max(this.now, p.profile.radShieldUntil ?? 0);
      p.profile.radShieldUntil = from + RAD_SHIELD.minutes * 60000 * qty;
      p.sink.send({ t: 'toast', text: `Radiation shield active for ${Math.round((p.profile.radShieldUntil - this.now) / 60000)} min`, kind: 'reward' });
      this.track(p, { k: 'buy' });
      p.sink.send({ t: 'pilot', pilot: p.profile });
      return;
    }
    const rocket = ROCKETS[itemId];
    if (rocket) {
      if (p.profile.level < rocket.minLevel) return void p.sink.send({ t: 'toast', text: `${rocket.name} requires level ${rocket.minLevel}`, kind: 'error' });
      if (!this.pay(p, rocket.price * qty, rocket.currency)) return;
      p.profile.rockets[rocket.id] = (p.profile.rockets[rocket.id] ?? 0) + rocket.pack * qty;
      p.sink.send({ t: 'toast', text: `+${rocket.pack * qty} ${rocket.name}s`, kind: 'reward' });
      this.track(p, { k: 'buy' });
      p.sink.send({ t: 'pilot', pilot: p.profile });
      return;
    }
    if (itemId === 'x2' || itemId === 'x3') {
      const a = AMMO[itemId as AmmoId];
      if (!this.pay(p, a.packPrice * qty, a.currency)) return;
      p.profile.ammo[a.id] = (p.profile.ammo[a.id] ?? 0) + AMMO_PACK * qty;
      p.sink.send({ t: 'toast', text: `+${AMMO_PACK * qty} ${a.name}`, kind: 'reward' });
      this.track(p, { k: 'buy' });
    } else {
      const item = ITEMS[itemId];
      if (!item) return;
      if (p.profile.level < item.minLevel) return void p.sink.send({ t: 'toast', text: `${item.name} requires level ${item.minLevel}`, kind: 'error' });
      if (!this.pay(p, item.price * qty, item.currency)) return;
      p.profile.items[item.id] = (p.profile.items[item.id] ?? 0) + qty;
      // auto-equip into free slots
      const ship = SHIPS[p.profile.ship];
      const lo = p.profile.loadout;
      const list = item.kind === 'laser' ? lo.lasers : item.kind === 'gen' ? lo.gens : lo.modules;
      const slots = item.kind === 'laser' ? ship.laserSlots : item.kind === 'gen' ? ship.genSlots : ship.moduleSlots;
      for (let i = 0; i < qty && list.length < slots; i++) if (item.kind !== 'module' || !list.includes(item.id)) list.push(item.id);
      this.refreshStats(p);
      p.sink.send({ t: 'toast', text: `Purchased ${qty}× ${item.name}`, kind: 'reward' });
      this.track(p, { k: 'buy' });
    }
    p.sink.send({ t: 'pilot', pilot: p.profile });
  }

  private switchShip(p: Player, shipId: string) {
    const ship = SHIPS[shipId];
    if (!ship) return;
    if (this.inCombat(p)) return void p.sink.send({ t: 'toast', text: "Can't switch ships during combat", kind: 'error' });
    if (!p.profile.ownedShips.includes(ship.id)) {
      if (p.profile.level < ship.minLevel) return void p.sink.send({ t: 'toast', text: `${ship.name} requires level ${ship.minLevel}`, kind: 'error' });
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
    const st = shipStats(p.profile.ship, p.profile.loadout, p.profile.skills);
    const hullPct = p.hull / p.maxHull;
    p.maxHull = st.maxHull;
    p.maxShield = st.maxShield;
    p.speed = st.speed;
    p.laserDamage = st.laserDamage;
    p.laserCount = st.laserCount;
    p.guns = st.guns;
    p.maxRange = st.maxRange;
    p.hull = full ? st.maxHull : Math.max(1, Math.round(st.maxHull * hullPct));
    p.shield = full ? st.maxShield : Math.min(p.shield, st.maxShield);
  }

  // ------------------------------------------------------------------ combat

  /** Player-side ships (pilots and their escorts) have a faction; aliens don't. */
  private factionOf(e: Ship) {
    return e.kind === EntKind.Npc ? null : e.faction;
  }

  /** The pilot behind a ship: itself, or an escort's flagship. */
  private pilotOf(s: Sector, e: Ship): Player | undefined {
    if (e.kind === EntKind.Player) return e;
    if (e.kind === EntKind.Escort) {
      const o = s.ents.get(e.ownerId);
      return o && o.kind === EntKind.Player ? o : undefined;
    }
    return undefined;
  }

  shipName(e: Ship) {
    if (e.kind === EntKind.Player) return e.profile.name;
    if (e.kind === EntKind.Npc) return (e.elite ? 'Elite ' : '') + e.def.name;
    return e.def.name;
  }

  canDamage(s: Sector, a: Ship, v: Ship): boolean {
    if (a === v || v.dead || a.dead) return false;
    const fa = this.factionOf(a);
    const fv = this.factionOf(v);
    if (fa === null && fv === null) return false; // aliens don't fight each other
    if (v.kind === EntKind.Player && v.jumpAt) return false;
    if (fa !== null && fv !== null) {
      // pilot (or escort) vs pilot (or escort)
      if (fa === fv || !s.def.pvp) return false;
      const pa = this.pilotOf(s, a);
      const pv = this.pilotOf(s, v);
      if (s.def.owner && ((pa?.profile.level ?? 99) <= NEWBIE_PVP_LEVEL || (pv?.profile.level ?? 99) <= NEWBIE_PVP_LEVEL)) return false;
      if (s.inSafeZone(a.x, a.y) || s.inSafeZone(v.x, v.y)) return false;
    }
    if (fa === null && fv !== null) {
      if (s.inSafeZone(v.x, v.y)) return false;
      const pv = this.pilotOf(s, v);
      if (pv && this.cloaked(pv)) return false;
    }
    return true;
  }

  damage(s: Sector, a: Ship, v: Ship, amount: number, crit = false, opts: { vsShield?: number; vsHull?: number; rocket?: boolean } = {}) {
    this.damageParts(s, a, v, [{ dmg: amount, vsShield: opts.vsShield ?? 1, vsHull: opts.vsHull ?? 1 }], crit, !!opts.rocket);
  }

  /** Apply several damage components (e.g. one per gun) as one hit with one damage number. */
  damageParts(s: Sector, a: Ship, v: Ship, parts: { dmg: number; vsShield: number; vsHull: number }[], crit = false, rocket = false) {
    if (v.dead) return;
    if (v.kind === EntKind.Player) {
      // escorts screen their flagship: they absorb most of the damage while alive and close
      const screens = [...s.ents.values()].filter(
        (e): e is Escort => e.kind === EntKind.Escort && e.ownerId === v.id && !e.dead && dist2(e.x, e.y, v.x, v.y) < FLEET.screenRange * FLEET.screenRange,
      );
      if (screens.length) {
        const esc = screens[Math.floor(Math.random() * screens.length)];
        this.damageParts(s, a, esc, parts.map((pt) => ({ ...pt, dmg: pt.dmg * FLEET.screenShare })), crit, rocket);
        parts = parts.map((pt) => ({ ...pt, dmg: pt.dmg * (1 - FLEET.screenShare) }));
      }
    }
    // escort damage counts for its pilot (rewards, aggro, stats)
    const credit: Ship = a.kind === EntKind.Escort ? (this.pilotOf(s, a) ?? a) : a;
    let toShield = 0;
    let toHull = 0;
    for (const part of parts) {
      const r = applyTypedDamage(v.hull, v.shield, part.dmg, part.vsShield, part.vsHull);
      v.hull = r.hull;
      v.shield = r.shield;
      toShield += r.toShield;
      toHull += r.toHull;
    }
    const dmg = Math.round(toShield + toHull);
    if (dmg <= 0) return;
    v.lastDamagedAt = this.now;
    if (credit.kind === EntKind.Player) {
      credit.lastDealtAt = this.now;
      credit.dealtLife += dmg;
      if (!s.def.owner) this.track(credit, { k: 'riftDamage', n: dmg });
    }
    if (v.kind === EntKind.Player) {
      v.recentHits.push({ from: this.shipName(a), dmg, t: this.now });
      if (v.recentHits.length > 60) v.recentHits.shift();
    }
    const fx: Fx = { k: 'hit', id: v.id, dmg, s: Math.round(toShield) };
    if (crit) fx.crit = 1;
    if (rocket) fx.r = 1;
    s.addFx(fx, v.x, v.y);
    if (v.kind === EntKind.Npc) {
      if (credit.kind === EntKind.Player) {
        v.damagers.set(credit.id, (v.damagers.get(credit.id) ?? 0) + dmg);
        if (v.state !== 'chase' || v.chaseId === null) {
          v.state = 'chase';
          v.chaseId = credit.id;
        }
      }
    }
    if (v.hull <= 0) this.kill(s, v, credit);
  }

  private kill(s: Sector, v: Ship, killer: Ship | null) {
    if (v.kind === EntKind.Escort) return this.killEscort(s, v, killer);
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
      if (!best && killer?.kind === EntKind.Player) best = killer;
      if (best) {
        const m = v.elite ? ELITE_REWARD_MULT : 1;
        const streak = this.streak(best);
        const bonus = 1 + Math.min(0.5, (streak - 1) * 0.1);
        const sk = skillMods(best.profile.skills);
        const name = (v.elite ? 'Elite ' : '') + v.def.name;
        this.track(best, { k: 'kill', npc: v.def.id, elite: v.elite });
        this.reward(best, v.def.xp * m, Math.round(v.def.credits * m * bonus * sk.credits), Math.round(v.def.aether * m * sk.aether), 0, `${name} destroyed`, v.x, v.y);
      }
      const type = v.def.id;
      s.respawns.push({ at: this.now + (v.def.id === 'hydra' ? 120000 : rand(8000, 15000)), spawn: () => s.spawnNpc(type) });
    } else {
      v.attacking = false;
      v.targetId = null;
      v.jumpAt = 0;
      // fleet prototype: cargo drops as loot, the fleet is lost with its flagship
      const cargo = v.profile.cargo ?? 0;
      if (cargo > 0) {
        const box: Box = { kind: EntKind.Box, id: newId(), x: v.x, y: v.y, angle: 0, type: 'ore', amount: cargo };
        s.ents.set(box.id, box);
        v.profile.cargo = 0;
      }
      for (const e of [...s.ents.values()]) if (e.kind === EntKind.Escort && e.ownerId === v.id) {
        s.addFx({ k: 'boom', id: e.id, x: e.x, y: e.y }, e.x, e.y);
        s.ents.delete(e.id);
      }
      v.profile.escorts = 0;
      const by = !killer ? 'Radiation' : killer.kind === EntKind.Player ? killer.profile.name : killer.def.name;
      v.sink.send({ t: 'dead', by, recap: this.recap(v, killer) });
      if (killer?.kind === EntKind.Player) {
        killer.profile.kills++;
        this.streak(killer);
        this.track(killer, { k: 'pvp' });
        this.reward(killer, 2000, 5000, 10, PVP_HONOR, `${v.profile.name} destroyed`, v.x, v.y);
      }
      // NPCs chasing the victim give up
      for (const e of s.ents.values()) if (e.kind === EntKind.Npc && e.chaseId === v.id) {
        e.state = 'return';
        e.chaseId = null;
      }
    }
  }

  private reward(p: Player, xp: number, credits: number, aether: number, honor: number, label: string, x: number, y: number) {
    const pr = p.profile;
    pr.xp += xp;
    this.earn(p, credits, aether, 'kill');
    pr.honor += honor;
    p.sink.send({ t: 'loot', x: Math.round(x), y: Math.round(y), credits, aether, xp });
    const parts = [`+${formatNum(credits)} CR`, `+${formatNum(xp)} XP`];
    if (aether) parts.push(`+${aether} AE`);
    if (honor) parts.push(`+${honor} Honor`);
    p.sink.send({ t: 'toast', text: `${label}  ${parts.join('  ')}`, kind: 'reward' });
    const lvl = levelForXp(pr.xp);
    if (lvl > pr.level) {
      const gained = lvl - pr.level;
      pr.level = lvl;
      p.sink.send({ t: 'toast', text: `LEVEL UP! Level ${lvl} · +${gained} skill point${gained > 1 ? 's' : ''}`, kind: 'level' });
      const unlocks = [...Object.values(SHIPS), ...Object.values(ITEMS)].filter((x) => x.minLevel > lvl - gained && x.minLevel <= lvl).map((x) => x.name);
      for (const sec of Object.values(SECTORS)) if (sec.minLevel > lvl - gained && sec.minLevel <= lvl && (!sec.owner || sec.owner === p.faction)) unlocks.push(sec.name);
      if (unlocks.length) p.sink.send({ t: 'toast', text: `Unlocked: ${unlocks.join(', ')}`, kind: 'achievement' });
      this.refreshStats(p);
      checkAchievements(this.ctx(p));
    }
    p.sink.send({ t: 'pilot', pilot: pr });
  }

  // ------------------------------------------------------------------ progression helpers

  econ = { since: Date.now(), earned: {} as Record<string, { credits: number; aether: number }>, spent: { credits: 0, aether: 0 } };

  /** Grant currency and record it for economy telemetry. */
  earn(p: Player, credits: number, aether: number, source: string) {
    if (!credits && !aether) return;
    p.profile.credits += credits;
    p.profile.aether += aether;
    const e = (this.econ.earned[source] ??= { credits: 0, aether: 0 });
    e.credits += credits;
    e.aether += aether;
    if (credits > 0 && source !== 'streak') track(this.ctx(p), { k: 'credits', n: credits });
  }

  private ctxCache = new WeakMap<Player, ProgressCtx>();
  ctx(p: Player): ProgressCtx {
    let c = this.ctxCache.get(p);
    if (!c) {
      c = { userId: p.userId, profile: p.profile, send: (m) => p.sink.send(m), earn: (cr, ae, src) => this.earn(p, cr, ae, src) };
      this.ctxCache.set(p, c);
    }
    return c;
  }

  private track(p: Player, ev: ProgressEvent) {
    const step = p.profile.tutorial;
    track(this.ctx(p), ev);
    if (p.profile.tutorial !== step) p.sink.send({ t: 'pilot', pilot: p.profile });
  }

  /** Register a kill for streaks; returns the current streak length. */
  private streak(p: Player): number {
    p.streakTimes = p.streakTimes.filter((t) => this.now - t < STREAK_WINDOW_MS);
    p.streakTimes.push(this.now);
    const n = p.streakTimes.length;
    const names: Record<number, string> = { 2: 'Double kill', 3: 'Triple kill', 4: 'Quad kill', 5: 'Rampage' };
    if (n >= 2) p.sink.send({ t: 'toast', text: `${names[Math.min(5, n)]}!  +${Math.min(50, (n - 1) * 10)}% credits`, kind: 'streak' });
    return n;
  }

  private recap(v: Player, killer: Ship | null): DeathRecap {
    const by = new Map<string, number>();
    for (const h of v.recentHits) if (this.now - h.t < 30000) by.set(h.from, (by.get(h.from) ?? 0) + h.dmg);
    const taken = [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const pr = v.profile;
    const ship = SHIPS[pr.ship];
    let tip = 'Shields regenerate out of combat — retreat early and come back stronger.';
    if (pr.loadout.gens.length < ship.genSlots) tip = 'You have empty generator slots. Buy SG-1 shield generators in the Shop.';
    else if (pr.loadout.lasers.length < ship.laserSlots) tip = 'You have empty laser slots. More lasers = faster kills.';
    if (!killer) tip = 'The radiation zone past the sector edge drains 5% hull per second, shields don\'t help. Buy a Radiation Shield in the Shop to cross it safely.';
    else if (killer.kind === EntKind.Npc && killer.def.aggressive) tip = `${killer.def.name}s attack on sight. Use Boost to escape and fight weaker aliens first.`;
    else if (killer?.kind === EntKind.Player) tip = 'Enemy pilots can\'t hit you in your station\'s safe zone. Lure them in, or upgrade your ship.';
    else if (killer && pr.ship === 'sparrow' && pr.credits >= SHIPS.falcon.price) tip = 'You can afford the Falcon — open the Hangar and upgrade!';
    return { taken, dealt: v.dealtLife, lifeSeconds: Math.round((this.now - v.lifeStart) / 1000), tip };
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
    const m = e.kind === EntKind.Player ? BORDER_ZONE : 0;
    e.x = clamp(e.x, -m, s.def.width + m);
    e.y = clamp(e.y, -m, s.def.height + m);
  }

  private regen(e: Ship) {
    const since = this.now - e.lastDamagedAt;
    const k = e.kind === EntKind.Player ? skillMods(e.profile.skills).regen : 1;
    if (since > SHIELD_REGEN_DELAY_MS && e.shield < e.maxShield) e.shield = Math.min(e.maxShield, e.shield + e.maxShield * SHIELD_REGEN_PCT * k * DT);
    if (since > HULL_REPAIR_DELAY_MS && e.hull < e.maxHull) e.hull = Math.min(e.maxHull, e.hull + e.maxHull * HULL_REPAIR_PCT * k * DT);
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
      else if (e.kind === EntKind.Rocket) this.tickRocket(s, e);
      else if (e.kind === EntKind.Escort) this.tickEscort(s, e);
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
    const safe = s.inSafeZone(p.x, p.y);
    if (p.wasSafe && !safe && p.profile.tutorial === 0) {
      this.track(p, { k: 'leaveSafe' });
    }
    p.wasSafe = safe;
    this.regen(p);
    if (p.repairUntil > now) p.hull = Math.min(p.maxHull, p.hull + p.repairPerSec * DT);
    if (this.inRadiation(s, p) && now >= (p.profile.radShieldUntil ?? 0)) {
      const dmg = p.maxHull * RADIATION_PCT * DT;
      p.hull -= dmg;
      p.lastDamagedAt = now;
      p.radAccum = (p.radAccum ?? 0) + dmg;
      if (this.tickCount % 20 === 0 || p.hull <= 0) {
        s.addFx({ k: 'hit', id: p.id, dmg: Math.round(p.radAccum) }, p.x, p.y);
        p.recentHits.push({ from: 'Radiation', dmg: Math.round(p.radAccum), t: now });
        p.radAccum = 0;
      }
      if (p.hull <= 0) {
        p.hull = 0;
        return this.kill(s, p, null);
      }
    }
    this.tickPlayerRockets(s, p);
    this.tickPointDefense(s, p);
    // unload cargo at your own station
    if ((p.profile.cargo ?? 0) > 0 && s.def.owner === p.faction && s.inSafeZone(p.x, p.y)) {
      const n = p.profile.cargo!;
      p.profile.ore = (p.profile.ore ?? 0) + n;
      p.profile.cargo = 0;
      p.sink.send({ t: 'toast', text: `Unloaded ${formatNum(n)} ${ORE.name} at the station`, kind: 'reward' });
      p.sink.send({ t: 'pilot', pilot: p.profile });
    }

    // bonus boxes
    for (const e of s.ents.values()) {
      if (e.kind !== EntKind.Box) continue;
      if (dist2(p.x, p.y, e.x, e.y) < BOX_PICKUP_RADIUS * BOX_PICKUP_RADIUS) {
        if (e.type === 'ore') this.pickupOre(s, p, e);
        else this.pickup(s, p, e);
      }
    }

    const t = p.targetId !== null ? s.ents.get(p.targetId) : undefined;
    if (p.targetId !== null && (!t || !(isShip(t) || t.kind === EntKind.Asteroid) || (isShip(t) && t.dead))) {
      p.targetId = null;
      p.attacking = false;
      return;
    }
    if (t && t.kind === EntKind.Asteroid) return this.tickMining(s, p, t);
    if (t && isShip(t)) {
      const d2 = dist2(p.x, p.y, t.x, t.y);
      if (p.attacking) {
        p.angle = Math.atan2(t.y - p.y, t.x - p.x);
        if (d2 <= p.maxRange * p.maxRange && now - p.lastFire >= LASER_COOLDOWN_MS && p.guns.length && this.canDamage(s, p, t)) {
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
          const d = Math.sqrt(d2);
          const crit = Math.random() < CRIT_CHANCE;
          const k = AMMO[ammo].mult * rand(0.85, 1.15) * (crit ? CRIT_MULT : 1);
          const parts: { dmg: number; vsShield: number; vsHull: number }[] = [];
          const classes = new Set<string>();
          for (const g of p.guns) {
            const f = rangeFalloff(d, g.optimal ?? LASER_RANGE, g.range ?? LASER_RANGE);
            if (f <= 0) continue;
            classes.add(g.cls ?? 'pulse');
            parts.push({ dmg: g.value * f * k, vsShield: g.vsShield ?? 1, vsHull: g.vsHull ?? 1 });
          }
          s.addFx({ k: 'laser', a: p.id, b: t.id, ammo, n: parts.length, w: [...classes] }, p.x, p.y);
          p.cloakUntil = 0;
          this.damageParts(s, p, t, parts, crit);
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
      this.earn(p, b.amount, 0, 'box');
      text = `+${formatNum(b.amount)} CR`;
    } else if (b.type === 'aether') {
      this.earn(p, 0, b.amount, 'box');
      text = `+${b.amount} AE`;
    } else {
      const ammo: AmmoId = Math.random() < 0.8 ? 'x2' : 'x3';
      pr.ammo[ammo] = (pr.ammo[ammo] ?? 0) + b.amount;
      text = `+${b.amount} ${AMMO[ammo].name}`;
    }
    p.sink.send({ t: 'toast', text: `Bonus box  ${text}`, kind: 'reward' });
    this.track(p, { k: 'box' });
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
          if (p.dead || p.jumpAt || s.inSafeZone(p.x, p.y) || this.cloaked(p)) continue;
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
      if (!t || t.kind !== EntKind.Player || t.dead || t.jumpAt || s.inSafeZone(t.x, t.y) || this.cloaked(t) || dist2(n.x, n.y, n.homeX, n.homeY) > NPC_LEASH * NPC_LEASH) {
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
        if (def.rocket && now >= n.nextRocketAt && d < rocketRange(ROCKETS[def.rocket]) && this.canDamage(s, n, t)) {
          if (n.nextRocketAt) this.launchRocket(s, n, t, ROCKETS[def.rocket], n.elite ? 2 : 1);
          n.nextRocketAt = now + (def.rocketEvery ?? 8000) * rand(0.8, 1.2);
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

  // ------------------------------------------------------------------ rockets & modules

  // ------------------------------------------------------------------ fleet prototype

  private removeEscorts(s: Sector, p: Player) {
    for (const e of [...s.ents.values()]) if (e.kind === EntKind.Escort && e.ownerId === p.id) s.ents.delete(e.id);
  }

  /** Spawn the pilot's built escorts around them (on join, sector change). */
  private spawnEscorts(s: Sector, p: Player) {
    this.removeEscorts(s, p);
    const n = Math.min(FLEET.maxEscorts, p.profile.escorts ?? 0);
    for (let i = 0; i < n; i++) this.addEscort(s, p, i);
  }

  private addEscort(s: Sector, p: Player, slot: number) {
    const def = ESCORTS.lancer;
    const e: Escort = {
      kind: EntKind.Escort,
      id: newId(),
      def,
      ownerId: p.id,
      faction: p.faction,
      slot,
      x: p.x - 80,
      y: p.y + (slot ? 60 : -60),
      angle: p.angle,
      hull: def.hull,
      maxHull: def.hull,
      shield: def.shield,
      maxShield: def.shield,
      speed: 300,
      destX: p.x,
      destY: p.y,
      targetId: null,
      attacking: false,
      lastFire: 0,
      lastDamagedAt: 0,
      boostUntil: 0,
      dead: false,
    };
    s.ents.set(e.id, e);
    return e;
  }

  private buildEscort(s: Sector, p: Player, id: string) {
    const def = ESCORTS[id];
    if (!def) return;
    const pr = p.profile;
    if (!(s.def.owner === p.faction && s.inSafeZone(p.x, p.y))) return void p.sink.send({ t: 'toast', text: 'The shipyard is only available at your home station', kind: 'error' });
    if ((pr.escorts ?? 0) >= FLEET.maxEscorts) return void p.sink.send({ t: 'toast', text: `Fleet is full (${FLEET.maxEscorts} escorts)`, kind: 'error' });
    if ((pr.ore ?? 0) < def.cost) return void p.sink.send({ t: 'toast', text: `Needs ${def.cost} ${ORE.name} — mine asteroids and unload here`, kind: 'error' });
    pr.ore = (pr.ore ?? 0) - def.cost;
    pr.escorts = (pr.escorts ?? 0) + 1;
    const used = new Set([...s.ents.values()].filter((e): e is Escort => e.kind === EntKind.Escort && e.ownerId === p.id).map((e) => e.slot));
    this.addEscort(s, p, used.has(0) ? 1 : 0);
    p.sink.send({ t: 'toast', text: `${def.name} built and ready`, kind: 'reward' });
    p.sink.send({ t: 'pilot', pilot: pr });
  }

  private killEscort(s: Sector, e: Escort, killer: Ship | null) {
    e.dead = true;
    s.ents.delete(e.id);
    s.addFx({ k: 'boom', id: e.id, x: e.x, y: e.y }, e.x, e.y);
    for (const p of s.players) if (p.targetId === e.id) {
      p.targetId = null;
      p.attacking = false;
    }
    const owner = s.ents.get(e.ownerId);
    if (owner && owner.kind === EntKind.Player) {
      owner.profile.escorts = Math.max(0, (owner.profile.escorts ?? 0) - 1);
      owner.sink.send({ t: 'toast', text: `Your ${e.def.name} was destroyed`, kind: 'error' });
      owner.sink.send({ t: 'pilot', pilot: owner.profile });
    }
    if (killer?.kind === EntKind.Player) this.reward(killer, 300, 600, 0, 15, `Enemy ${e.def.name} destroyed`, e.x, e.y);
  }

  /** Escorts hold formation behind the flagship and fire at its target. */
  private tickEscort(s: Sector, e: Escort) {
    const o = s.ents.get(e.ownerId);
    if (!o || o.kind !== EntKind.Player || o.dead) {
      s.ents.delete(e.id);
      return;
    }
    const side = e.slot === 0 ? -1 : 1;
    const fa = o.angle + Math.PI + side * 0.75;
    e.destX = o.x + Math.cos(fa) * 170;
    e.destY = o.y + Math.sin(fa) * 170;
    const far = dist2(e.x, e.y, o.x, o.y) > 600 * 600;
    e.speed = Math.max(320, o.speed * (o.boostUntil > this.now ? BOOST_MULT : 1)) * (far ? 1.6 : 1.15);
    this.moveShip(s, e);
    this.regen(e);
    const t = o.attacking && o.targetId !== null ? s.ents.get(o.targetId) : undefined;
    e.attacking = false;
    if (t && isShip(t) && !t.dead && this.canDamage(s, e, t)) {
      const d2 = dist2(e.x, e.y, t.x, t.y);
      e.angle = Math.atan2(t.y - e.y, t.x - e.x);
      e.attacking = true;
      if (d2 <= e.def.range * e.def.range && this.now - e.lastFire >= 1000) {
        e.lastFire = this.now;
        s.addFx({ k: 'laser', a: e.id, b: t.id, ammo: 'x1', n: 1, w: ['pulse'] }, e.x, e.y);
        this.damage(s, e, t, e.def.damage * rand(0.85, 1.15));
      }
    }
  }

  /** Mining: Attack on a selected asteroid draws ore into the cargo hold. */
  private tickMining(s: Sector, p: Player, a: Asteroid) {
    if (!p.attacking) return;
    const d2 = dist2(p.x, p.y, a.x, a.y);
    p.angle = Math.atan2(a.y - p.y, a.x - p.x);
    if (d2 > MINING.range * MINING.range || this.now - p.lastFire < 1000) return;
    const cap = CARGO[p.profile.ship] ?? DEFAULT_CARGO;
    const free = cap - (p.profile.cargo ?? 0);
    if (free <= 0) {
      p.attacking = false;
      p.sink.send({ t: 'toast', text: 'Cargo hold full — fly home to unload', kind: 'error' });
      return;
    }
    p.lastFire = this.now;
    const n = Math.min(MINING.perSecond, a.ore, free);
    a.ore -= n;
    p.profile.cargo = (p.profile.cargo ?? 0) + n;
    s.addFx({ k: 'mine', a: p.id, b: a.id }, p.x, p.y);
    if (a.ore <= 0) {
      s.ents.delete(a.id);
      p.targetId = null;
      p.attacking = false;
      s.respawns.push({ at: this.now + rand(30000, 50000), spawn: () => s.spawnAsteroid() });
    }
  }

  private pickupOre(s: Sector, p: Player, b: Box) {
    const cap = CARGO[p.profile.ship] ?? DEFAULT_CARGO;
    const take = Math.min(b.amount, cap - (p.profile.cargo ?? 0));
    if (take <= 0) return;
    p.profile.cargo = (p.profile.cargo ?? 0) + take;
    b.amount -= take;
    if (b.amount <= 0) s.ents.delete(b.id);
    s.addFx({ k: 'pickup', id: b.id, x: b.x, y: b.y }, b.x, b.y);
    p.sink.send({ t: 'toast', text: `Salvaged ${formatNum(take)} ${ORE.name}`, kind: 'reward' });
  }

  inRadiation(s: Sector, e: { x: number; y: number }) {
    return e.x < 0 || e.y < 0 || e.x > s.def.width || e.y > s.def.height;
  }

  /** Test mode: shortcuts to try content quickly. Disabled unless GW_DEV_TOOLS=1. */
  private devAction(s: Sector, p: Player, action: string) {
    const pr = p.profile;
    let text = '';
    switch (action) {
      case 'money':
        pr.credits += 100000;
        pr.aether += 10000;
        text = '+100,000 credits, +10,000 aether';
        break;
      case 'level':
      case 'level10': {
        const lvl = action === 'level10' ? Math.max(pr.level, 10) : Math.min(20, pr.level + 1);
        pr.xp = Math.max(pr.xp, xpForLevel(lvl));
        pr.level = levelForXp(pr.xp);
        text = `Level ${pr.level} (skill points available)`;
        break;
      }
      case 'items':
        for (const it of Object.values(ITEMS)) pr.items[it.id] = Math.max(pr.items[it.id] ?? 0, it.kind === 'module' ? 1 : 4);
        for (const r of Object.values(ROCKETS)) if (!r.hidden) pr.rockets[r.id] = (pr.rockets[r.id] ?? 0) + r.pack * 3;
        pr.ammo.x2 = (pr.ammo.x2 ?? 0) + 2000;
        pr.ammo.x3 = (pr.ammo.x3 ?? 0) + 2000;
        text = 'All weapons, shields, modules, rockets and ammo added (equip them in the Hangar)';
        break;
      case 'ships':
        pr.ownedShips = Object.keys(SHIPS);
        text = 'All ships unlocked — switch in the Hangar';
        break;
      case 'heal':
        p.hull = p.maxHull;
        p.shield = p.maxShield;
        p.rocketReadyAt = p.boostReadyAt = 0;
        p.moduleReadyAt = {};
        text = 'Fully repaired, cooldowns reset';
        break;
      case 'rift': {
        const rift = this.sectors.get('rift')!;
        this.place(p, rift, rift.def.width / 2, rift.def.height / 2);
        p.sink.send({ t: 'sector', sector: { id: rift.def.id, name: rift.def.name }, x: p.x, y: p.y });
        text = 'Jumped to The Rift';
        break;
      }
      case 'tutorial':
        pr.tutorial = 0;
        text = 'Tutorial restarted';
        break;
      case 'ore':
        pr.ore = (pr.ore ?? 0) + 500;
        text = `+500 ${ORE.name} stored at your station`;
        break;
      default:
        return;
    }
    this.refreshStats(p);
    p.sink.send({ t: 'toast', text: `TEST: ${text}`, kind: 'info' });
    p.sink.send({ t: 'pilot', pilot: pr });
  }

  private setRockets(p: Player, on: boolean) {
    if (on && (p.profile.rockets[p.rocketType] ?? 0) <= 0) {
      const other = ROCKET_IDS.find((r) => (p.profile.rockets[r] ?? 0) > 0);
      if (!other) return void p.sink.send({ t: 'toast', text: 'No rockets left — buy some in the Shop', kind: 'error' });
      p.rocketType = other;
    }
    p.rocketsOn = on;
  }

  /** Auto-fire rockets at the locked target while rockets are switched on. */
  private tickPlayerRockets(s: Sector, p: Player) {
    if (!p.rocketsOn || p.targetId === null || this.now < p.rocketReadyAt) return;
    const t = s.ents.get(p.targetId);
    if (!t || !isShip(t) || t.dead || !this.canDamage(s, p, t)) return;
    const r = ROCKETS[p.rocketType];
    if (dist2(p.x, p.y, t.x, t.y) > rocketRange(r) ** 2) return;
    if ((p.profile.rockets[r.id] ?? 0) <= 0) {
      const other = ROCKET_IDS.find((id) => (p.profile.rockets[id] ?? 0) > 0);
      if (other) {
        p.rocketType = other;
        p.sink.send({ t: 'toast', text: `Out of ${r.name}s — switched to ${ROCKETS[other].name}s`, kind: 'error' });
      } else {
        p.rocketsOn = false;
        p.sink.send({ t: 'toast', text: 'Out of rockets — buy more in the Shop', kind: 'error' });
      }
      p.sink.send({ t: 'pilot', pilot: p.profile });
      return;
    }
    p.profile.rockets[r.id] -= 1;
    const mods = skillMods(p.profile.skills);
    p.rocketReadyAt = this.now + r.cooldown * mods.rocketCooldown;
    p.lastDealtAt = this.now;
    p.cloakUntil = 0;
    this.launchRocket(s, p, t, r, mods.rocketDamage);
    p.sink.send({ t: 'pilot', pilot: p.profile });
  }

  launchRocket(s: Sector, owner: Ship, target: Ship, def: (typeof ROCKETS)[string], dmgMult = 1) {
    const base = Math.atan2(target.y - owner.y, target.x - owner.x);
    const n = def.count ?? 1;
    for (let i = 0; i < n; i++) {
      // swarms fan out and converge on the target
      const angle = n > 1 ? base + (i - (n - 1) / 2) * 0.32 : base;
      this.spawnRocket(s, owner.id, target.id, def, owner.x + Math.cos(angle) * 30, owner.y + Math.sin(angle) * 30, angle, def.damage * dmgMult);
    }
  }

  private spawnRocket(s: Sector, ownerId: number, targetId: number | null, def: (typeof ROCKETS)[string], x: number, y: number, angle: number, damage: number) {
    const r: Rocket = { kind: EntKind.Rocket, id: newId(), def, ownerId, targetId, x, y, angle, life: def.life * (0.92 + Math.random() * 0.16), damage };
    s.ents.set(r.id, r);
    return r;
  }

  private cloaked(p: Player) {
    return p.cloakUntil > this.now;
  }

  /** Passive point defense: shoots down the nearest rocket flying at this player. */
  private tickPointDefense(s: Sector, p: Player) {
    for (const id of p.profile.loadout.modules) {
      const it = ITEMS[id];
      if (it?.effect !== 'pointDefense' || this.now < (p.pdReadyAt[id] ?? 0)) continue;
      const range = it.pdRange ?? 300;
      let best: Rocket | undefined;
      let bestD = range * range;
      for (const e of s.ents.values()) {
        if (e.kind !== EntKind.Rocket || e.targetId !== p.id) continue;
        const d = dist2(p.x, p.y, e.x, e.y);
        if (d < bestD) {
          best = e;
          bestD = d;
        }
      }
      if (!best) continue;
      s.ents.delete(best.id);
      s.addFx({ k: 'intercept', a: p.id, x: Math.round(best.x), y: Math.round(best.y) }, best.x, best.y);
      p.pdReadyAt[id] = this.now + (it.cooldown ?? 1000);
    }
  }

  /** Homing flight: limited turn rate and fuel, so fast ships can dodge or outrun rockets. */
  private tickRocket(s: Sector, r: Rocket) {
    const t = r.targetId !== null ? s.ents.get(r.targetId) : undefined;
    const target = t && isShip(t) && !t.dead ? t : undefined;
    if (!target) r.targetId = null;
    if (target) {
      const want = Math.atan2(target.y - r.y, target.x - r.x);
      let diff = want - r.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const maxTurn = r.def.turn * DT;
      r.angle += clamp(diff, -maxTurn, maxTurn);
    }
    r.x += Math.cos(r.angle) * r.def.speed * DT;
    r.y += Math.sin(r.angle) * r.def.speed * DT;
    r.life -= DT;
    const sizeOf = (e: Ship) => (e.kind === EntKind.Player ? SHIPS[e.profile.ship]?.size ?? 34 : e.def.size);
    if (target && r.def.split && dist2(r.x, r.y, target.x, target.y) < r.def.split.range ** 2) {
      // cluster: burst into unguided bomblets aimed at the target
      s.ents.delete(r.id);
      const sub = ROCKETS[r.def.split.into];
      const aim = Math.atan2(target.y - r.y, target.x - r.x);
      for (let i = 0; i < r.def.split.count; i++) this.spawnRocket(s, r.ownerId, null, sub, r.x, r.y, aim + (i - (r.def.split.count - 1) / 2) * 0.22, sub.damage * (r.damage / r.def.damage));
      s.addFx({ k: 'blast', x: Math.round(r.x), y: Math.round(r.y), radius: 40, color: r.def.color }, r.x, r.y);
      return;
    }
    if (target) {
      const hitR = sizeOf(target) * 1.1 + 14;
      if (dist2(r.x, r.y, target.x, target.y) < hitR * hitR) return this.explodeRocket(s, r, target);
    } else if (r.def.turn === 0) {
      // unguided submunitions detonate on any enemy they fly into
      const owner = s.ents.get(r.ownerId);
      if (owner && isShip(owner))
        for (const e of s.ents.values()) {
          if (!isShip(e) || e.dead || e === owner) continue;
          const hr = sizeOf(e) * 1.1 + 14;
          if (dist2(r.x, r.y, e.x, e.y) < hr * hr && this.canDamage(s, owner, e)) return this.explodeRocket(s, r, e);
        }
    }
    if (r.life <= 0 || r.x < -BORDER_ZONE || r.y < -BORDER_ZONE || r.x > s.def.width + BORDER_ZONE || r.y > s.def.height + BORDER_ZONE) {
      if (r.def.splash) return this.explodeRocket(s, r, undefined);
      s.ents.delete(r.id);
      s.addFx({ k: 'fizzle', x: Math.round(r.x), y: Math.round(r.y) }, r.x, r.y);
    }
  }

  private explodeRocket(s: Sector, r: Rocket, direct: Ship | undefined) {
    s.ents.delete(r.id);
    const radius = r.def.splash || 90;
    const blast: Fx = { k: 'blast', x: Math.round(r.x), y: Math.round(r.y), radius, color: r.def.color };
    if (r.damage >= 3000) blast.big = 1;
    s.addFx(blast, r.x, r.y);
    const owner = s.ents.get(r.ownerId);
    if (!owner || !isShip(owner)) return; // owner left the sector: the rocket still explodes, harmlessly
    const crit = Math.random() < CRIT_CHANCE;
    const k = rand(0.9, 1.1) * (crit ? CRIT_MULT : 1);
    if (direct && this.canDamage(s, owner, direct)) this.damage(s, owner, direct, r.damage * k, crit, { rocket: true });
    if (r.def.splash) {
      for (const e of [...s.ents.values()]) {
        if (!isShip(e) || e === direct || e.dead) continue;
        if (dist2(e.x, e.y, r.x, r.y) > r.def.splash * r.def.splash) continue;
        if (this.canDamage(s, owner, e)) this.damage(s, owner, e, r.damage * 0.6 * k, false, { rocket: true });
      }
    }
  }

  private useModule(s: Sector, p: Player, index: number) {
    if (p.dead || p.jumpAt) return;
    const id = p.profile.loadout.modules.filter((m) => ITEMS[m] && !ITEMS[m].passive)[index];
    const item = id ? ITEMS[id] : undefined;
    if (!item || item.kind !== 'module' || item.passive) return;
    if (this.now < (p.moduleReadyAt[id] ?? 0)) return;
    if (item.effect === 'cloak') {
      p.cloakUntil = this.now + item.value;
      p.attacking = false;
      p.rocketsOn = false;
      for (const e of s.ents.values()) if (e.kind === EntKind.Npc && e.chaseId === p.id) {
        e.state = 'return';
        e.chaseId = null;
      }
      for (const e of s.ents.values()) if (e.kind === EntKind.Rocket && e.targetId === p.id) e.targetId = null;
      for (const o of s.players) if (o.faction !== p.faction && o.targetId === p.id) {
        o.targetId = null;
        o.attacking = false;
      }
    } else if (item.effect === 'shieldBoost') {
      if (p.maxShield <= 0) return void p.sink.send({ t: 'toast', text: 'Equip a shield generator first', kind: 'error' });
      p.shield = Math.min(p.maxShield, p.shield + p.maxShield * item.value);
    } else if (item.effect === 'repair') {
      p.repairUntil = this.now + REPAIR_PULSE_MS;
      p.repairPerSec = (p.maxHull * item.value) / (REPAIR_PULSE_MS / 1000);
    } else if (item.effect === 'flare') {
      let n = 0;
      for (const e of s.ents.values()) if (e.kind === EntKind.Rocket && e.targetId === p.id) {
        e.targetId = null;
        e.angle += (Math.random() - 0.5) * 1.6;
        n++;
      }
      if (n) p.sink.send({ t: 'toast', text: `Flares! ${n} rocket${n > 1 ? 's' : ''} lost lock`, kind: 'info' });
    }
    p.moduleReadyAt[id] = this.now + (item.cooldown ?? 30000);
    s.addFx({ k: 'module', id: p.id, m: item.effect ?? id }, p.x, p.y);
  }

  private entDef(e: Ent): EntDef {
    const x = Math.round(e.x);
    const y = Math.round(e.y);
    if (e.kind === EntKind.Player) {
      const d: EntDef = { i: e.id, k: e.kind, t: e.profile.ship, name: e.profile.name, f: e.faction, lvl: e.profile.level, x, y };
      const title = titleOf(e.profile.title);
      if (title) d.title = title;
      return d;
    }
    if (e.kind === EntKind.Npc) return e.elite ? { i: e.id, k: e.kind, t: e.def.id, name: `Elite ${e.def.name}`, e: 1, x, y } : { i: e.id, k: e.kind, t: e.def.id, name: e.def.name, x, y };
    if (e.kind === EntKind.Rocket) return { i: e.id, k: e.kind, t: e.def.id, x, y };
    if (e.kind === EntKind.Escort) return { i: e.id, k: e.kind, t: e.def.id, name: e.def.name.split(' ')[0], f: e.faction, o: e.ownerId, x, y };
    if (e.kind === EntKind.Asteroid) return { i: e.id, k: e.kind, t: String(e.variant), x, y };
    return { i: e.id, k: e.kind, t: e.type, x, y };
  }

  private entState(s: Sector, e: Ent): EntState {
    if (e.kind === EntKind.Box) return [e.id, Math.round(e.x), Math.round(e.y), 0, 100, 0, 0];
    if (e.kind === EntKind.Rocket) return [e.id, Math.round(e.x), Math.round(e.y), Math.round(e.angle * 100), 100, 0, 0];
    if (e.kind === EntKind.Asteroid) return [e.id, Math.round(e.x), Math.round(e.y), Math.round(e.angle * 100), Math.ceil((e.ore / e.maxOre) * 100), 0, 0];
    let flags = 0;
    if (e.attacking || (e.kind === EntKind.Npc && e.state === 'chase')) flags |= FLAG_ATTACKING;
    if (e.boostUntil > this.now) flags |= FLAG_BOOST;
    if (e.kind === EntKind.Player) {
      if (s.inSafeZone(e.x, e.y)) flags |= FLAG_SAFE;
      if (e.jumpAt) flags |= FLAG_JUMPING;
      if (this.cloaked(e)) flags |= FLAG_CLOAK;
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
          if (e.kind === EntKind.Player && e !== p && e.faction !== p.faction && this.cloaked(e)) continue;
          if (e.kind === EntKind.Escort && e.faction !== p.faction) {
            const o = s.ents.get(e.ownerId);
            if (o && o.kind === EntKind.Player && this.cloaked(o)) continue;
          }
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
          rocketCdMax: ROCKETS[p.rocketType].cooldown * skillMods(p.profile.skills).rocketCooldown,
          rocketsOn: p.rocketsOn,
          rad: this.inRadiation(s, p),
          cargo: p.profile.cargo ?? 0,
          cargoMax: CARGO[p.profile.ship] ?? DEFAULT_CARGO,
          escortsAlive: [...s.ents.values()].filter((e) => e.kind === EntKind.Escort && e.ownerId === p.id).length,
          mining: p.attacking && p.targetId !== null && s.ents.get(p.targetId)?.kind === EntKind.Asteroid,
          atBase: s.def.owner === p.faction && s.inSafeZone(p.x, p.y),
          radShield: Math.max(0, (p.profile.radShieldUntil ?? 0) - this.now),
          rocketType: p.rocketType,
          modules: p.profile.loadout.modules
            .filter((id) => ITEMS[id] && !ITEMS[id].passive)
            .map((id) => ({ id, cd: Math.max(0, (p.moduleReadyAt[id] ?? 0) - this.now), max: ITEMS[id]?.cooldown ?? 1 })),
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
