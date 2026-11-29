// Static game data shared by client and server. Single source of truth for balance.

export type FactionId = 'solari' | 'vex' | 'nova';
export type Currency = 'credits' | 'aether';
export type AmmoId = 'x1' | 'x2' | 'x3';

export interface Faction {
  id: FactionId;
  name: string;
  color: number;
  css: string;
  homeSector: string;
  blurb: string;
}

export const FACTIONS: Record<FactionId, Faction> = {
  solari: {
    id: 'solari',
    name: 'Solari Union',
    color: 0xffc94a,
    css: '#ffc94a',
    homeSector: 'solari-prime',
    blurb: 'Old-money trade empire. Sun-forged hulls.',
  },
  vex: {
    id: 'vex',
    name: 'Vex Collective',
    color: 0xff4fa3,
    css: '#ff4fa3',
    homeSector: 'vex-hollow',
    blurb: 'Hive-minded techno-anarchists.',
  },
  nova: {
    id: 'nova',
    name: 'Nova Dominion',
    color: 0x4ff0ff,
    css: '#4ff0ff',
    homeSector: 'nova-reach',
    blurb: 'Militarist frontier republic.',
  },
};
export const FACTION_IDS = Object.keys(FACTIONS) as FactionId[];

export interface ShipDef {
  id: string;
  name: string;
  price: number;
  currency: Currency;
  hull: number;
  laserSlots: number;
  genSlots: number;
  speed: number;
  /** active module slots (shield booster, repair pulse, flares …) */
  moduleSlots: number;
  /** pilot level required to buy */
  minLevel: number;
  /** visual scale for renderer */
  size: number;
  desc: string;
  role?: string;
}

export const SHIPS: Record<string, ShipDef> = {
  sparrow: { id: 'sparrow', name: 'Sparrow', price: 0, currency: 'credits', hull: 4000, laserSlots: 1, genSlots: 1, speed: 320, moduleSlots: 1, minLevel: 1, size: 34, role: 'Scout', desc: 'Nimble starter scout.' },
  falcon: { id: 'falcon', name: 'Falcon', price: 25000, currency: 'credits', hull: 12000, laserSlots: 3, genSlots: 3, speed: 300, moduleSlots: 2, minLevel: 3, size: 42, role: 'Fighter', desc: 'Reliable frontline fighter.' },
  phantom: { id: 'phantom', name: 'Phantom', price: 5000, currency: 'aether', hull: 20000, laserSlots: 5, genSlots: 4, speed: 345, moduleSlots: 3, minLevel: 6, size: 46, role: 'Striker', desc: 'Fast striker with a deadly bite.' },
  wasp: { id: 'wasp', name: 'Wasp', price: 12000, currency: 'credits', hull: 7000, laserSlots: 2, genSlots: 1, speed: 385, moduleSlots: 2, minLevel: 2, size: 34, role: 'Interceptor', desc: 'Fastest hull in the fleet. Outruns most rockets.' },
  bastion: { id: 'bastion', name: 'Bastion', price: 60000, currency: 'credits', hull: 32000, laserSlots: 2, genSlots: 6, speed: 245, moduleSlots: 2, minLevel: 5, size: 52, role: 'Tank', desc: 'Massive shields and hull, slow.' },
  raptor: { id: 'raptor', name: 'Raptor', price: 3000, currency: 'aether', hull: 16000, laserSlots: 7, genSlots: 2, speed: 300, moduleSlots: 2, minLevel: 7, size: 48, role: 'Gunship', desc: 'All guns, thin armor.' },
  spectre: { id: 'spectre', name: 'Spectre', price: 9000, currency: 'aether', hull: 22000, laserSlots: 4, genSlots: 4, speed: 360, moduleSlots: 4, minLevel: 8, size: 46, role: 'Stealth', desc: 'Extra module slot for cloak, flares and point defense.' },
  warden: { id: 'warden', name: 'Warden', price: 20000, currency: 'aether', hull: 48000, laserSlots: 8, genSlots: 8, speed: 270, moduleSlots: 3, minLevel: 10, size: 60, role: 'Cruiser', desc: 'Flagship-class battle cruiser.' },
};
/** ordered by unlock level */
export const SHIP_IDS = Object.keys(SHIPS).sort((a, b) => SHIPS[a].minLevel - SHIPS[b].minLevel);

export type ItemKind = 'laser' | 'gen' | 'module';
/** visual + behavior family of a gun */
export type WeaponClass = 'pulse' | 'beam' | 'gatling' | 'rail';
export type DamageType = 'energy' | 'kinetic';
export type ModuleEffect = 'shieldBoost' | 'repair' | 'flare' | 'pointDefense' | 'speed' | 'cloak';

export interface ItemDef {
  id: string;
  kind: ItemKind;
  name: string;
  price: number;
  currency: Currency;
  /** damage per volley for guns, shield points for gens, effect strength for modules */
  value: number;
  minLevel: number;
  desc: string;
  // ---- guns ('laser' kind = any ship gun)
  cls?: WeaponClass;
  dmgType?: DamageType;
  /** full damage up to this distance */
  optimal?: number;
  /** no damage beyond this distance; linear falloff between optimal and range */
  range?: number;
  /** multipliers vs shield / hull (damage type flavor) */
  vsShield?: number;
  vsHull?: number;
  // ---- modules
  effect?: ModuleEffect;
  cooldown?: number;
  /** passive modules work automatically (no button) */
  passive?: boolean;
  /** point defense: interception range */
  pdRange?: number;
}

const gun = (id: string, cls: WeaponClass, dmgType: DamageType, name: string, price: number, currency: Currency, value: number, minLevel: number, optimal: number, range: number, vsShield: number, vsHull: number, blurb: string): ItemDef => ({
  id, kind: 'laser', cls, dmgType, name, price, currency, value, minLevel, optimal, range, vsShield, vsHull, desc: blurb,
});

export const ITEMS: Record<string, ItemDef> = {
  // Pulse lasers: balanced energy guns, the all-rounders
  pl1: gun('pl1', 'pulse', 'energy', 'PL-1 Pulse Laser', 2000, 'credits', 80, 1, 450, 650, 1.2, 0.9, 'Balanced all-rounder.'),
  pl2: gun('pl2', 'pulse', 'energy', 'PL-2 Pulse Laser', 12000, 'credits', 120, 4, 450, 650, 1.2, 0.9, 'Balanced all-rounder.'),
  pl3: gun('pl3', 'pulse', 'energy', 'PL-3 Prism Laser', 1500, 'aether', 170, 7, 480, 680, 1.2, 0.9, 'Top-tier all-rounder.'),
  // Beam lasers: shield breakers with long reach
  bl1: gun('bl1', 'beam', 'energy', 'BL-1 Lance Beam', 9000, 'credits', 90, 3, 550, 750, 1.6, 0.7, 'Shreds shields, weak vs hull.'),
  bl2: gun('bl2', 'beam', 'energy', 'BL-2 Lance Beam', 1200, 'aether', 140, 6, 580, 780, 1.6, 0.7, 'Shreds shields, weak vs hull.'),
  // Gatlings: close-range hull shredders
  gc1: gun('gc1', 'gatling', 'kinetic', 'GC-1 Gatling', 8000, 'credits', 125, 2, 250, 450, 0.7, 1.45, 'Close range hull shredder.'),
  gc2: gun('gc2', 'gatling', 'kinetic', 'GC-2 Gatling', 1300, 'aether', 190, 6, 260, 470, 0.7, 1.45, 'Close range hull shredder.'),
  // Railgun: long-range sniper
  rg1: gun('rg1', 'rail', 'kinetic', 'RG-1 Railgun', 18000, 'credits', 105, 5, 800, 1000, 0.9, 1.2, 'Long-range sniper.'),
  // Shield generators
  sg1: { id: 'sg1', kind: 'gen', name: 'SG-1 Shield Gen', price: 4000, currency: 'credits', value: 2000, minLevel: 1, desc: '+2,000 shield' },
  sg2: { id: 'sg2', kind: 'gen', name: 'SG-2 Shield Gen', price: 1800, currency: 'aether', value: 4500, minLevel: 5, desc: '+4,500 shield' },
  // Active modules (button + cooldown)
  aegis: { id: 'aegis', kind: 'module', effect: 'shieldBoost', name: 'Aegis Booster', price: 6000, currency: 'credits', value: 0.6, cooldown: 40000, minLevel: 2, desc: 'Instantly restores 60% shield.' },
  medic: { id: 'medic', kind: 'module', effect: 'repair', name: 'Repair Pulse', price: 9000, currency: 'credits', value: 0.35, cooldown: 60000, minLevel: 3, desc: 'Repairs 35% hull over 5 s.' },
  cloak: { id: 'cloak', kind: 'module', effect: 'cloak', name: 'Phase Cloak', price: 2500, currency: 'aether', value: 15000, cooldown: 60000, minLevel: 6, desc: 'Invisible to enemies for 15 s. Firing breaks it.' },
  // Passive modules: always on, but each takes a slot
  pd1: { id: 'pd1', kind: 'module', effect: 'pointDefense', passive: true, name: 'PD-1 Point Defense', price: 7000, currency: 'credits', value: 1, pdRange: 320, cooldown: 1400, minLevel: 3, desc: 'Shoots down incoming rockets (1 per 1.4 s, 320 range).' },
  pd2: { id: 'pd2', kind: 'module', effect: 'pointDefense', passive: true, name: 'PD-2 Point Defense', price: 22000, currency: 'credits', value: 2, pdRange: 420, cooldown: 850, minLevel: 6, desc: 'Shoots down incoming rockets (1 per 0.85 s, 420 range).' },
  pd3: { id: 'pd3', kind: 'module', effect: 'pointDefense', passive: true, name: 'PD-3 Point Defense', price: 2000, currency: 'aether', value: 3, pdRange: 520, cooldown: 500, minLevel: 9, desc: 'Shoots down incoming rockets (1 per 0.5 s, 520 range).' },
  ad1: { id: 'ad1', kind: 'module', effect: 'speed', passive: true, name: 'Afterdrive A-1', price: 8000, currency: 'credits', value: 0.1, minLevel: 2, desc: '+10% speed.' },
  ad2: { id: 'ad2', kind: 'module', effect: 'speed', passive: true, name: 'Afterdrive A-2', price: 1500, currency: 'aether', value: 0.18, minLevel: 6, desc: '+18% speed.' },
  flare: { id: 'flare', kind: 'module', effect: 'flare', name: 'Decoy Flares', price: 5000, currency: 'credits', value: 0, cooldown: 25000, minLevel: 1, desc: 'Incoming rockets lose their lock.' },
};
export const ITEM_IDS = Object.keys(ITEMS);

export interface AmmoDef {
  id: AmmoId;
  name: string;
  mult: number;
  /** price per pack of 100; 0 = free/unlimited */
  packPrice: number;
  currency: Currency;
  color: number;
}

export const AMMO: Record<AmmoId, AmmoDef> = {
  x1: { id: 'x1', name: 'x1 Standard', mult: 1, packPrice: 0, currency: 'credits', color: 0xff5050 },
  x2: { id: 'x2', name: 'x2 Plasma', mult: 2, packPrice: 1000, currency: 'credits', color: 0x50ff8a },
  x3: { id: 'x3', name: 'x3 Void', mult: 3, packPrice: 300, currency: 'aether', color: 0x6ab8ff },
};
export const AMMO_IDS: AmmoId[] = ['x1', 'x2', 'x3'];
export const AMMO_PACK = 100;

export interface RocketDef {
  id: string;
  name: string;
  damage: number;
  /** units/s */
  speed: number;
  /** homing turn rate, rad/s */
  turn: number;
  /** fuel in seconds; fizzles after */
  life: number;
  /** time between launches while auto-fire is on */
  cooldown: number;
  /** area damage radius (0 = single target) */
  splash: number;
  /** launches this many at once (swarm) */
  count?: number;
  /** splits into submunitions near the target (cluster) */
  split?: { into: string; count: number; range: number };
  /** not sold in the shop (submunitions) */
  hidden?: boolean;
  pack: number;
  price: number;
  currency: Currency;
  minLevel: number;
  color: number;
  desc: string;
}

export const ROCKETS: Record<string, RocketDef> = {
  dart: { id: 'dart', name: 'Dart Rocket', damage: 700, speed: 780, turn: 3.6, life: 1.6, cooldown: 3000, splash: 0, pack: 20, price: 1000, currency: 'credits', minLevel: 1, color: 0xffb04a, desc: 'Fast and agile. Hard to dodge.' },
  hammer: { id: 'hammer', name: 'Hammer Rocket', damage: 1600, speed: 600, turn: 2.4, life: 2.2, cooldown: 4000, splash: 0, pack: 20, price: 4000, currency: 'credits', minLevel: 3, color: 0xff6a3a, desc: 'Heavy warhead. Boost can outrun it.' },
  swarm: { id: 'swarm', name: 'Swarm Pod', damage: 260, count: 6, speed: 950, turn: 4.6, life: 0.95, cooldown: 5000, splash: 0, pack: 10, price: 5000, currency: 'credits', minLevel: 4, color: 0x7dff6a, desc: '6 fast mini-rockets. Can\'t be outrun, overwhelms point defense.' },
  cluster: { id: 'cluster', name: 'Cluster Rocket', damage: 300, speed: 560, turn: 2.2, life: 2.4, cooldown: 5000, splash: 0, split: { into: 'bomblet', count: 5, range: 260 }, pack: 10, price: 6000, currency: 'credits', minLevel: 5, color: 0xffe14a, desc: 'Splits into 5 unguided bomblets near the target.' },
  bomblet: { id: 'bomblet', name: 'Bomblet', damage: 380, speed: 620, turn: 0, life: 0.6, cooldown: 0, splash: 90, pack: 0, price: 0, currency: 'credits', minLevel: 99, color: 0xffe14a, desc: '', hidden: true },
  nova: { id: 'nova', name: 'Nova Rocket', damage: 3200, speed: 680, turn: 3.0, life: 2.0, cooldown: 4000, splash: 0, pack: 10, price: 120, currency: 'aether', minLevel: 6, color: 0xc06bff, desc: 'Premium high-yield warhead.' },
  torpedo: { id: 'torpedo', name: 'Starbreaker Nuke', damage: 8000, speed: 330, turn: 1.2, life: 4.5, cooldown: 9000, splash: 160, pack: 5, price: 150, currency: 'aether', minLevel: 8, color: 0x4ff0ff, desc: 'Slow and devastating. Easy prey for point defense — and fast ships.' },
};
export const ROCKET_IDS = Object.keys(ROCKETS);
/** launch only when the target is within this fraction of the rocket's flight distance */
export const ROCKET_LAUNCH_FACTOR = 0.8;
export const rocketRange = (r: RocketDef) => r.speed * r.life * ROCKET_LAUNCH_FACTOR;

export interface NpcDef {
  id: string;
  name: string;
  hull: number;
  shield: number;
  damage: number;
  speed: number;
  aggressive: boolean;
  aggroRange: number;
  xp: number;
  credits: number;
  aether: number;
  size: number;
  color: number;
  /** NPC fires this rocket type periodically */
  rocket?: string;
  rocketEvery?: number;
}

export const NPCS: Record<string, NpcDef> = {
  mite: { id: 'mite', name: 'Mite', hull: 500, shield: 200, damage: 25, speed: 280, aggressive: false, aggroRange: 0, xp: 400, credits: 400, aether: 2, size: 26, color: 0x9dff6a },
  skarn: { id: 'skarn', name: 'Skarn', hull: 1400, shield: 1000, damage: 70, speed: 300, aggressive: false, aggroRange: 0, xp: 800, credits: 900, aether: 4, size: 34, color: 0xffa04a },
  reaver: { id: 'reaver', name: 'Reaver', hull: 8000, shield: 4000, damage: 170, speed: 260, aggressive: true, aggroRange: 450, xp: 3200, credits: 3500, aether: 15, size: 48, color: 0xff3d5a, rocket: 'dart', rocketEvery: 9000 },
  wraith: { id: 'wraith', name: 'Wraith', hull: 12000, shield: 8000, damage: 260, speed: 370, aggressive: true, aggroRange: 550, xp: 6000, credits: 7000, aether: 25, size: 44, color: 0xb36bff, rocket: 'swarm', rocketEvery: 11000 },
  hydra: { id: 'hydra', name: 'Hydra', hull: 60000, shield: 30000, damage: 520, speed: 210, aggressive: true, aggroRange: 600, xp: 25000, credits: 40000, aether: 150, size: 96, color: 0xff2e88, rocket: 'hammer', rocketEvery: 5000 },
};

export interface PortalDef {
  x: number;
  y: number;
  to: string;
  /** where you arrive in the destination sector */
  toX: number;
  toY: number;
}

export interface SectorDef {
  id: string;
  name: string;
  owner: FactionId | null;
  pvp: boolean;
  /** pilot level required to enter */
  minLevel: number;
  width: number;
  height: number;
  base: { x: number; y: number } | null;
  portals: PortalDef[];
  npcs: { type: string; count: number }[];
  bonusBoxes: number;
  /** background tint for nebula */
  tint: number;
  tint2: number;
}

const W = 8000;
const H = 5000;

function home(id: string, name: string, owner: FactionId, tint: number, tint2: number, riftPortal: PortalDef): SectorDef {
  return {
    id,
    name,
    owner,
    pvp: true, // enemies who sneak in can be fought, except in the safe zone
    minLevel: 1,
    width: W,
    height: H,
    base: { x: 900, y: 900 },
    portals: [riftPortal],
    npcs: [
      { type: 'mite', count: 26 },
      { type: 'skarn', count: 16 },
      { type: 'reaver', count: 5 },
    ],
    bonusBoxes: 30,
    tint,
    tint2,
  };
}

export const SECTORS: Record<string, SectorDef> = {
  'solari-prime': home('solari-prime', 'Solari Prime', 'solari', 0x5a3a10, 0x2a1050, { x: 7200, y: 4300, to: 'rift', toX: 4000, toY: 900 }),
  'vex-hollow': home('vex-hollow', 'Vex Hollow', 'vex', 0x4a0f3a, 0x10204a, { x: 7200, y: 4300, to: 'rift', toX: 1100, toY: 4100 }),
  'nova-reach': home('nova-reach', 'Nova Reach', 'nova', 0x0a3a4a, 0x1a1050, { x: 7200, y: 4300, to: 'rift', toX: 6900, toY: 4100 }),
  rift: {
    id: 'rift',
    name: 'The Rift',
    owner: null,
    pvp: true,
    minLevel: 4,
    width: W,
    height: H,
    base: null,
    portals: [
      { x: 4000, y: 600, to: 'solari-prime', toX: 6900, toY: 4000 },
      { x: 800, y: 4400, to: 'vex-hollow', toX: 6900, toY: 4000 },
      { x: 7200, y: 4400, to: 'nova-reach', toX: 6900, toY: 4000 },
    ],
    npcs: [
      { type: 'reaver', count: 14 },
      { type: 'wraith', count: 9 },
      { type: 'hydra', count: 1 },
    ],
    bonusBoxes: 40,
    tint: 0x3a0a1a,
    tint2: 0x0a0a3a,
  },
};
export const SECTOR_IDS = Object.keys(SECTORS);

// ---- Tunables ---------------------------------------------------------------
export const TICK_RATE = 20;
export const LASER_RANGE = 650;
export const LASER_COOLDOWN_MS = 1000;
export const BOOST_MULT = 1.6;
export const BOOST_DURATION_MS = 4000;
export const BOOST_COOLDOWN_MS = 18000;
export const SHIELD_ABSORB = 0.8;
/** Repair Pulse module heals over this duration */
export const REPAIR_PULSE_MS = 5000;
export const SHIELD_REGEN_DELAY_MS = 5000;
export const SHIELD_REGEN_PCT = 0.05;
export const HULL_REPAIR_DELAY_MS = 10000;
export const HULL_REPAIR_PCT = 0.02;
export const SAFE_ZONE_RADIUS = 700;

// ---- Fleet prototype: mining + escorts (branch claude/fleet-prototype) -------------------
export const ORE = { id: 'iridite', name: 'Iridite', color: 0x5ff2d0 };
/** cargo hold capacity (ore units) per ship; ships not listed use DEFAULT_CARGO */
export const CARGO: Record<string, number> = { sparrow: 120, wasp: 100, falcon: 200, bastion: 320, phantom: 220, raptor: 160, spectre: 200, warden: 400 };
export const DEFAULT_CARGO = 150;
export const MINING = { range: 420, perSecond: 18 };
export const ASTEROIDS_PER_SECTOR = 20;

export interface EscortDef {
  id: string;
  name: string;
  hull: number;
  shield: number;
  /** damage per second against the flagship's target */
  damage: number;
  range: number;
  size: number;
  /** ore cost, built instantly at your base */
  cost: number;
}
export const ESCORTS: Record<string, EscortDef> = {
  lancer: { id: 'lancer', name: 'Lancer Escort', hull: 3000, shield: 1500, damage: 55, range: 600, size: 22, cost: 100 },
};
export const FLEET = {
  maxEscorts: 2,
  /** share of damage aimed at the flagship that escorts absorb while alive and close */
  screenShare: 0.8,
  screenRange: 450,
};
/** how far past the sector edge pilots can fly (the radiation zone) */
export const BORDER_ZONE = 800;
/** radiation damage per second as a fraction of max hull (same time-to-death for every ship); ignores shields */
export const RADIATION_PCT = 0.05;
/** purchasable radiation shield buff */
export const RAD_SHIELD = { id: 'radshield', name: 'Radiation Shield (10 min)', minutes: 10, price: 1500, currency: 'credits' as const };
export const PORTAL_RADIUS = 220;
export const JUMP_DELAY_MS = 1000;
export const BOX_PICKUP_RADIUS = 50;
export const VIEW_RADIUS = 2200;
export const NPC_LEASH = 1800;
export const MAX_LEVEL = 20;
export const PVP_HONOR = 100;
export const CHAT_MAX = 140;
export const CRIT_CHANCE = 0.1;
export const CRIT_MULT = 1.5;
export const ELITE_CHANCE = 0.02;
export const ELITE_HP_MULT = 2;
export const ELITE_REWARD_MULT = 5;
export const STREAK_WINDOW_MS = 12000;
/** pilots at or below this level can't be attacked by players in home sectors */
export const NEWBIE_PVP_LEVEL = 3;

export const STARTER = {
  ship: 'sparrow',
  credits: 2000,
  aether: 0,
  items: { pl1: 1, sg1: 1 } as Record<string, number>,
  loadout: { lasers: ['pl1'], gens: ['sg1'], modules: [] as string[] },
  ammo: { x1: 0, x2: 100, x3: 0 } as Record<AmmoId, number>,
  rockets: { dart: 30 } as Record<string, number>,
};
