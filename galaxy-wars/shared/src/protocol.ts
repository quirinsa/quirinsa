import type { AmmoId, FactionId } from './data';

export interface Loadout {
  lasers: string[];
  gens: string[];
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
}

export enum EntKind {
  Player = 0,
  Npc = 1,
  Box = 2,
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
  x: number;
  y: number;
}

/** Compact per-tick entity state: [id, x, y, angle*100, hp%, shield%, flags] */
export type EntState = [number, number, number, number, number, number, number];
export const FLAG_ATTACKING = 1;
export const FLAG_BOOST = 2;
export const FLAG_SAFE = 4;
export const FLAG_JUMPING = 8;

export type Fx =
  | { k: 'laser'; a: number; b: number; ammo: AmmoId; n: number }
  | { k: 'rocket'; a: number; b: number }
  | { k: 'hit'; id: number; dmg: number; crit?: boolean }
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
  | { t: 'target'; id: number | null }
  | { t: 'attack'; on: boolean }
  | { t: 'ammo'; ammo: AmmoId }
  | { t: 'ability'; a: 'rocket' | 'boost' }
  | { t: 'jump' }
  | { t: 'respawn' }
  | { t: 'chat'; text: string }
  | { t: 'buy'; item: string; qty?: number }
  | { t: 'equip'; loadout: Loadout }
  | { t: 'ship'; id: string }
  | { t: 'ping'; ts: number };

// ---------------- server -> client ----------------
export type ServerMsg =
  | { t: 'welcome'; you: number; pilot: PilotProfile; sector: SectorInfo; serverTime: number }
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
  | { t: 'toast'; text: string; kind?: 'reward' | 'info' | 'error' | 'level' }
  | { t: 'chat'; from: string; f: FactionId | null; text: string }
  | { t: 'dead'; by: string }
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
