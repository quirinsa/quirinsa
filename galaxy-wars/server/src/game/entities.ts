import type { AmmoId, FactionId, NpcDef, PilotProfile, ServerMsg } from '@gw/shared';
import { EntKind } from '@gw/shared';

let nextId = 1;
export const newId = () => nextId++;

export interface Sink {
  send(msg: ServerMsg): void;
  close(reason: string): void;
}

interface Base {
  id: number;
  x: number;
  y: number;
  angle: number;
}

export interface ShipBase extends Base {
  hull: number;
  maxHull: number;
  shield: number;
  maxShield: number;
  speed: number;
  destX: number;
  destY: number;
  targetId: number | null;
  attacking: boolean;
  lastFire: number;
  lastDamagedAt: number;
  boostUntil: number;
  dead: boolean;
}

export interface Player extends ShipBase {
  kind: EntKind.Player;
  userId: number;
  sink: Sink;
  profile: PilotProfile;
  faction: FactionId;
  laserDamage: number;
  laserCount: number;
  ammo: AmmoId;
  rocketReadyAt: number;
  boostReadyAt: number;
  jumpAt: number;
  jumpPortal: number;
  lastDealtAt: number;
  lastChatAt: number;
  /** kill timestamps for streaks */
  streakTimes: number[];
  /** recent incoming damage for the death recap */
  recentHits: { from: string; dmg: number; t: number }[];
  lifeStart: number;
  dealtLife: number;
  wasSafe: boolean;
  /** ids of entities the client currently knows about */
  known: Set<number>;
}

export type NpcState = 'wander' | 'chase' | 'return';

export interface Npc extends ShipBase {
  kind: EntKind.Npc;
  def: NpcDef;
  elite: boolean;
  homeX: number;
  homeY: number;
  state: NpcState;
  chaseId: number | null;
  orbitDir: number;
  damagers: Map<number, number>;
}

export type BoxType = 'credits' | 'aether' | 'ammo';

export interface Box extends Base {
  kind: EntKind.Box;
  type: BoxType;
  amount: number;
}

export type Ent = Player | Npc | Box;
export type Ship = Player | Npc;

export const isShip = (e: Ent): e is Ship => e.kind !== EntKind.Box;
