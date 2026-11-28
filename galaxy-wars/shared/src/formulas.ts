import { ITEMS, MAX_LEVEL, SHIPS, SHIELD_ABSORB } from './data';
import { skillMods } from './skills';
import type { Loadout, PilotProfile } from './protocol';

/** Total XP required to reach `level`. Level 1 = 0, level 2 = 10k, level 3 = 30k ... */
export function xpForLevel(level: number): number {
  return 10000 * (Math.pow(2, level - 1) - 1);
}

export function levelForXp(xp: number): number {
  let lvl = 1;
  while (lvl < MAX_LEVEL && xp >= xpForLevel(lvl + 1)) lvl++;
  return lvl;
}

export function shipStats(shipId: string, loadout: Loadout, skills?: Record<string, number>) {
  const m = skillMods(skills);
  const ship = SHIPS[shipId] ?? SHIPS.sparrow;
  const lasers = loadout.lasers.slice(0, ship.laserSlots);
  const gens = loadout.gens.slice(0, ship.genSlots);
  const laserDamage = lasers.reduce((s, id) => s + (ITEMS[id]?.kind === 'laser' ? ITEMS[id].value : 0), 0);
  const maxShield = gens.reduce((s, id) => s + (ITEMS[id]?.kind === 'gen' ? ITEMS[id].value : 0), 0);
  return {
    maxHull: Math.round(ship.hull * m.hull),
    maxShield: Math.round(maxShield * m.shield),
    laserDamage: Math.round(laserDamage * m.damage),
    speed: Math.round(ship.speed * m.speed),
    laserCount: lasers.length,
  };
}

/** Apply damage to a shield/hull pair. Returns the new values. */
export function applyDamage(hull: number, shield: number, dmg: number) {
  const toShield = Math.min(shield, dmg * SHIELD_ABSORB);
  const toHull = dmg - toShield;
  return { hull: Math.max(0, hull - toHull), shield: shield - toShield };
}

/** Validate that a loadout fits the ship and the owned inventory. */
export function validateLoadout(shipId: string, loadout: Loadout, owned: Record<string, number>): boolean {
  const ship = SHIPS[shipId];
  if (!ship) return false;
  if (!Array.isArray(loadout.lasers) || !Array.isArray(loadout.gens)) return false;
  if (loadout.lasers.length > ship.laserSlots || loadout.gens.length > ship.genSlots) return false;
  const used: Record<string, number> = {};
  for (const id of loadout.lasers) {
    if (ITEMS[id]?.kind !== 'laser') return false;
    used[id] = (used[id] ?? 0) + 1;
  }
  for (const id of loadout.gens) {
    if (ITEMS[id]?.kind !== 'gen') return false;
    used[id] = (used[id] ?? 0) + 1;
  }
  return Object.entries(used).every(([id, n]) => (owned[id] ?? 0) >= n);
}

/** Fill free slots with the best owned items. Used after buying to auto-equip. */
export function autoEquip(p: Pick<PilotProfile, 'ship' | 'items'>): Loadout {
  const ship = SHIPS[p.ship];
  const pick = (kind: 'laser' | 'gen', slots: number) => {
    const pool: string[] = [];
    Object.entries(p.items)
      .filter(([id]) => ITEMS[id]?.kind === kind)
      .sort((a, b) => ITEMS[b[0]].value - ITEMS[a[0]].value)
      .forEach(([id, n]) => {
        for (let i = 0; i < n; i++) pool.push(id);
      });
    return pool.slice(0, slots);
  };
  return { lasers: pick('laser', ship.laserSlots), gens: pick('gen', ship.genSlots) };
}

export function dist2(ax: number, ay: number, bx: number, by: number) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

export function clamp(v: number, lo: number, hi: number) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerpAngle(a: number, b: number, t: number) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

export function formatNum(n: number): string {
  return Math.floor(n).toLocaleString('en-US');
}
