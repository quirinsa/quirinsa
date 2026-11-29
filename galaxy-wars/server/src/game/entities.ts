import type { AmmoId, EscortDef, FactionId, ItemDef, NpcDef, PilotProfile, RocketDef, ServerMsg } from '@gw/shared';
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
  /** equipped guns with skill multipliers applied */
  guns: ItemDef[];
  maxRange: number;
  rocketsOn: boolean;
  rocketType: string;
  moduleReadyAt: Record<string, number>;
  repairUntil: number;
  repairPerSec: number;
  /** phase cloak: invisible to enemies until this time (broken by firing) */
  cloakUntil: number;
  /** point defense module id -> ready time */
  pdReadyAt: Record<string, number>;
  ammo: AmmoId;
  rocketReadyAt: number;
  boostReadyAt: number;
  jumpAt: number;
  jumpPortal: number;
  lastDealtAt: number;
  lastChatAt: number;
  /** radiation damage accumulated for the next damage number */
  radAccum?: number;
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
  nextRocketAt: number;
}

/** A homing projectile. */
export interface Rocket extends Base {
  kind: EntKind.Rocket;
  def: RocketDef;
  ownerId: number;
  targetId: number | null;
  /** seconds of fuel left */
  life: number;
  damage: number;
}

export type BoxType = 'credits' | 'aether' | 'ammo' | 'ore';

export interface Box extends Base {
  kind: EntKind.Box;
  type: BoxType;
  amount: number;
}

/** Fleet prototype: an escort ship that follows its flagship and screens it. */
export interface Escort extends ShipBase {
  kind: EntKind.Escort;
  def: EscortDef;
  ownerId: number;
  faction: FactionId;
  slot: number;
}

/** Fleet prototype: a mineable asteroid. */
export interface Asteroid extends Base {
  kind: EntKind.Asteroid;
  ore: number;
  maxOre: number;
  variant: number;
}

export type Ent = Player | Npc | Box | Rocket | Escort | Asteroid;
export type Ship = Player | Npc | Escort;

export const isShip = (e: Ent): e is Ship => e.kind === EntKind.Player || e.kind === EntKind.Npc || e.kind === EntKind.Escort;
