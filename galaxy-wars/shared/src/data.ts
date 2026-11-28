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
  /** pilot level required to buy */
  minLevel: number;
  /** visual scale for renderer */
  size: number;
  desc: string;
}

export const SHIPS: Record<string, ShipDef> = {
  sparrow: { id: 'sparrow', name: 'Sparrow', price: 0, currency: 'credits', hull: 4000, laserSlots: 1, genSlots: 1, speed: 320, minLevel: 1, size: 34, desc: 'Nimble starter scout.' },
  falcon: { id: 'falcon', name: 'Falcon', price: 25000, currency: 'credits', hull: 12000, laserSlots: 3, genSlots: 3, speed: 300, minLevel: 3, size: 42, desc: 'Reliable frontline fighter.' },
  phantom: { id: 'phantom', name: 'Phantom', price: 5000, currency: 'aether', hull: 20000, laserSlots: 5, genSlots: 4, speed: 345, minLevel: 6, size: 46, desc: 'Fast striker with a deadly bite.' },
  warden: { id: 'warden', name: 'Warden', price: 20000, currency: 'aether', hull: 48000, laserSlots: 8, genSlots: 8, speed: 270, minLevel: 10, size: 60, desc: 'Flagship-class battle cruiser.' },
};
export const SHIP_IDS = Object.keys(SHIPS);

export type ItemKind = 'laser' | 'gen';
export interface ItemDef {
  id: string;
  kind: ItemKind;
  name: string;
  price: number;
  currency: Currency;
  /** damage per shot for lasers, shield points for gens */
  value: number;
  minLevel: number;
  desc: string;
}

export const ITEMS: Record<string, ItemDef> = {
  pl1: { id: 'pl1', kind: 'laser', name: 'PL-1 Pulse Laser', price: 2000, currency: 'credits', value: 80, minLevel: 1, desc: '80 dmg / shot' },
  pl2: { id: 'pl2', kind: 'laser', name: 'PL-2 Pulse Laser', price: 12000, currency: 'credits', value: 120, minLevel: 4, desc: '120 dmg / shot' },
  pl3: { id: 'pl3', kind: 'laser', name: 'PL-3 Prism Laser', price: 1500, currency: 'aether', value: 170, minLevel: 7, desc: '170 dmg / shot' },
  sg1: { id: 'sg1', kind: 'gen', name: 'SG-1 Shield Gen', price: 4000, currency: 'credits', value: 2000, minLevel: 1, desc: '+2,000 shield' },
  sg2: { id: 'sg2', kind: 'gen', name: 'SG-2 Shield Gen', price: 1800, currency: 'aether', value: 4500, minLevel: 5, desc: '+4,500 shield' },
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
}

export const NPCS: Record<string, NpcDef> = {
  mite: { id: 'mite', name: 'Mite', hull: 500, shield: 200, damage: 25, speed: 280, aggressive: false, aggroRange: 0, xp: 400, credits: 400, aether: 2, size: 26, color: 0x9dff6a },
  skarn: { id: 'skarn', name: 'Skarn', hull: 1400, shield: 1000, damage: 70, speed: 300, aggressive: false, aggroRange: 0, xp: 800, credits: 900, aether: 4, size: 34, color: 0xffa04a },
  reaver: { id: 'reaver', name: 'Reaver', hull: 8000, shield: 4000, damage: 170, speed: 260, aggressive: true, aggroRange: 450, xp: 3200, credits: 3500, aether: 15, size: 48, color: 0xff3d5a },
  wraith: { id: 'wraith', name: 'Wraith', hull: 12000, shield: 8000, damage: 260, speed: 370, aggressive: true, aggroRange: 550, xp: 6000, credits: 7000, aether: 25, size: 44, color: 0xb36bff },
  hydra: { id: 'hydra', name: 'Hydra', hull: 60000, shield: 30000, damage: 520, speed: 210, aggressive: true, aggroRange: 600, xp: 25000, credits: 40000, aether: 150, size: 96, color: 0xff2e88 },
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
export const ROCKET_RANGE = 700;
export const ROCKET_DAMAGE = 1200;
export const ROCKET_COOLDOWN_MS = 4000;
export const BOOST_MULT = 1.6;
export const BOOST_DURATION_MS = 4000;
export const BOOST_COOLDOWN_MS = 18000;
export const SHIELD_ABSORB = 0.8;
export const SHIELD_REGEN_DELAY_MS = 5000;
export const SHIELD_REGEN_PCT = 0.05;
export const HULL_REPAIR_DELAY_MS = 10000;
export const HULL_REPAIR_PCT = 0.02;
export const SAFE_ZONE_RADIUS = 700;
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
  loadout: { lasers: ['pl1'], gens: ['sg1'] },
  ammo: { x1: 0, x2: 100, x3: 0 } as Record<AmmoId, number>,
};
