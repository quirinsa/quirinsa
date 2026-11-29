import type { AmmoId, FactionId } from './data';
import type { Mission } from './progression';

export interface Loadout {
  lasers: string[];
  gens: string[];
  modules: string[];
}

/** Persistent pilot profile as seen by the owning client. */
export interface PilotProfile {
  id: number;
  name: string;
  faction: FactionId;
  level: number;
  xp: number;
  credits: number;
  aether: number;
  honor: number;
  kills: number;
  ship: string;
  ownedShips: string[];
  items: Record<string, number>;
  loadout: Loadout;
  ammo: Record<AmmoId, number>;
  /** rocket type id -> count */
  rockets: Record<string, number>;
  /** fleet prototype: ore stored at the base, ore in the cargo hold, escorts built */
  ore?: number;
  cargo?: number;
  escorts?: number;
  /** epoch ms until the radiation shield buff runs out */
  radShieldUntil?: number;
  stats: PilotStats;
  achievements: string[];
  /** achievement id whose title is displayed */
  title: string | null;
  daily: { day: string; missions: Mission[]; rerolled: boolean };
  streak: { day: string; count: number };
  /** index of the current tutorial step; -1 = finished or skipped */
  tutorial: number;
  /** skill id -> rank */
  skills: Record<string, number>;
}

export interface PilotStats {
  npcKills: Record<string, number>;
  pvpKills: number;
  elites: number;
  boxes: number;
  creditsEarned: number;
  riftDamage: number;
  bestStreak: number;
}

export enum EntKind {
  Player = 0,
  Npc = 1,
  Box = 2,
  Rocket = 3,
  Escort = 4,
  Asteroid = 5,
}

/** Sent once when an entity enters a client's view. */
export interface EntDef {
  i: number;
  k: EntKind;
  /** ship id / npc id / box type / portal destination */
  t: string;
  name?: string;
  f?: FactionId;
  lvl?: number;
  /** display title (players) */
  title?: string;
  /** elite NPC */
  e?: 1;
  /** owner entity id (escorts) */
  o?: number;
  x: number;
  y: number;
}

/** Compact per-tick entity state: [id, x, y, angle*100, hp%, shield%, flags] */
export type EntState = [number, number, number, number, number, number, number];
export const FLAG_ATTACKING = 1;
export const FLAG_BOOST = 2;
export const FLAG_SAFE = 4;
export const FLAG_JUMPING = 8;
export const FLAG_CLOAK = 16;

export type Fx =
  /** w: weapon classes that fired in this volley */
  | { k: 'laser'; a: number; b: number; ammo: AmmoId; n: number; w?: string[] }
  | { k: 'rocket'; a: number; b: number }
  /** dmg = total; s = portion that hit shields; r = from a rocket */
  | { k: 'hit'; id: number; dmg: number; crit?: 1; s?: number; r?: 1 }
  | { k: 'blast'; x: number; y: number; radius: number; big?: 1; color?: number }
  | { k: 'fizzle'; x: number; y: number }
  | { k: 'module'; id: number; m: string }
  /** mining beam from ship a to asteroid b */
  | { k: 'mine'; a: number; b: number }
  /** point defense shot down a rocket at x,y */
  | { k: 'intercept'; a: number; x: number; y: number }
  | { k: 'boom'; id: number; x: number; y: number; big?: boolean }
  | { k: 'pickup'; id: number; x: number; y: number };

export interface SelfState {
  hp: number;
  maxHp: number;
  sh: number;
  maxSh: number;
  ammo: AmmoId;
  /** ms remaining */
  rocketCd: number;
  rocketCdMax: number;
  rocketsOn: boolean;
  rocketType: string;
  /** fleet prototype */
  cargo: number;
  cargoMax: number;
  escortsAlive: number;
  mining: boolean;
  /** at your own base (shipyard available) */
  atBase: boolean;
  /** inside the radiation zone past the sector edge */
  rad: boolean;
  /** ms of radiation shield buff left */
  radShield: number;
  /** equipped active modules with remaining cooldown */
  modules: { id: string; cd: number; max: number }[];
  boostCd: number;
  target: number | null;
  attacking: boolean;
  nearPortal: boolean;
  safe: boolean;
  speed: number;
}

export interface SectorInfo {
  id: string;
  name: string;
}

// ---------------- client -> server ----------------
export type ClientMsg =
  | { t: 'move'; x: number; y: number }
  | { t: 'target'; id: number | null; attack?: boolean }
  | { t: 'attack'; on: boolean }
  | { t: 'ammo'; ammo: AmmoId }
  | { t: 'ability'; a: 'rocket' | 'boost' }
  | { t: 'rockets'; on: boolean }
  | { t: 'rocketType'; id: string }
  | { t: 'module'; index: number }
  | { t: 'jump' }
  | { t: 'respawn' }
  | { t: 'chat'; text: string }
  | { t: 'buy'; item: string; qty?: number }
  | { t: 'equip'; loadout: Loadout }
  | { t: 'ship'; id: string }
  | { t: 'ping'; ts: number }
  | { t: 'claim'; index: number }
  | { t: 'reroll'; index: number }
  | { t: 'title'; id: string | null }
  | { t: 'tutorial'; skip: true }
  | { t: 'report'; name: string; reason: string }
  | { t: 'build'; id: string }
  /** test tools, only honored when the server runs with GW_DEV_TOOLS=1 */
  | { t: 'dev'; action: DevAction }
  | { t: 'skill'; id: string }
  | { t: 'respec' };

// ---------------- server -> client ----------------
export type ServerMsg =
  | { t: 'welcome'; you: number; pilot: PilotProfile; sector: SectorInfo; serverTime: number; devTools?: boolean }
  | { t: 'sector'; sector: SectorInfo; x: number; y: number }
  | {
      t: 'snap';
      tick: number;
      time: number;
      n?: EntDef[];
      g?: number[];
      e: EntState[];
      fx?: Fx[];
      me: SelfState;
    }
  | { t: 'pilot'; pilot: PilotProfile }
  | { t: 'toast'; text: string; kind?: 'reward' | 'info' | 'error' | 'level' | 'streak' | 'achievement' | 'mission' }
  | { t: 'loot'; x: number; y: number; credits: number; aether: number; xp: number }
  | { t: 'daily'; day: number; credits: number; aether: number }
  | { t: 'chat'; from: string; f: FactionId | null; text: string }
  | { t: 'dead'; by: string; recap: DeathRecap }
  | { t: 'pong'; ts: number; serverTime: number }
  | { t: 'kicked'; reason: string };

// ---------------- REST ----------------
export interface AuthResponse {
  token: string;
  pilot: PilotProfile;
}

export interface LeaderboardRow {
  name: string;
  faction: FactionId;
  level: number;
  xp: number;
  honor: number;
  kills: number;
}

export interface DeathRecap {
  /** damage taken in the last 30s, by source name */
  taken: [string, number][];
  dealt: number;
  lifeSeconds: number;
  tip: string;
}

/** Test-mode actions (server must run with GW_DEV_TOOLS=1, never in production). */
export type DevAction = 'money' | 'level' | 'level10' | 'items' | 'ships' | 'heal' | 'rift' | 'tutorial' | 'ore';
