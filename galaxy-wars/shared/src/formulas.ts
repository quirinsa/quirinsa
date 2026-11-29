import { ITEMS, LASER_RANGE, MAX_LEVEL, SHIPS, SHIELD_ABSORB, type DamageType, type ItemDef } from './data';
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
  const guns = lasers.map((id) => ITEMS[id]).filter((it): it is ItemDef => it?.kind === 'laser');
  const laserDamage = guns.reduce((s, it) => s + it.value, 0);
  const maxShield = gens.reduce((s, id) => s + (ITEMS[id]?.kind === 'gen' ? ITEMS[id].value : 0), 0);
  return {
    maxHull: Math.round(ship.hull * m.hull),
    maxShield: Math.round(maxShield * m.shield),
    laserDamage: Math.round(laserDamage * m.damage),
    speed: Math.round(ship.speed * m.speed * (1 + (loadout.modules ?? []).reduce((acc, id) => acc + (ITEMS[id]?.effect === 'speed' ? ITEMS[id].value : 0), 0))),
    laserCount: guns.length,
    /** guns (with skill damage applied) used for per-weapon range falloff */
    guns: guns.map((g) => ({ ...g, value: g.value * m.damage })),
    maxRange: guns.length ? Math.max(...guns.map((g) => g.range ?? LASER_RANGE)) : LASER_RANGE,
    optimal: guns.length ? Math.max(...guns.map((g) => g.optimal ?? LASER_RANGE)) : LASER_RANGE,
  };
}

/** Apply damage to a shield/hull pair. Returns the new values. */
export function applyDamage(hull: number, shield: number, dmg: number) {
  const toShield = Math.min(shield, dmg * SHIELD_ABSORB);
  const toHull = dmg - toShield;
  return { hull: Math.max(0, hull - toHull), shield: shield - toShield };
}

/**
 * Damage with shield/hull multipliers. The shield takes SHIELD_ABSORB of the hit (scaled by vsShield);
 * the rest plus any shield overflow hits the hull (scaled by vsHull).
 * Returns new values plus how much went to each layer, for damage numbers.
 */
export function applyTypedDamage(hull: number, shield: number, dmg: number, vsShield = 1, vsHull = 1) {
  const shieldPart = dmg * SHIELD_ABSORB * vsShield;
  const toShield = Math.min(shield, shieldPart);
  const overflow = vsShield > 0 ? (shieldPart - toShield) / vsShield : 0;
  const toHull = Math.min(hull, (dmg * (1 - SHIELD_ABSORB) + overflow) * vsHull);
  return { hull: hull - toHull, shield: shield - toShield, toShield, toHull };
}

/** Distance falloff: full damage up to optimal, then linear down to 20% at max range, 0 beyond. */
export function rangeFalloff(dist: number, optimal: number, range: number) {
  if (dist <= optimal) return 1;
  if (dist > range) return 0;
  return 1 - 0.8 * ((dist - optimal) / Math.max(1, range - optimal));
}

export const DAMAGE_TYPE_LABEL: Record<DamageType, string> = { energy: 'Energy', kinetic: 'Kinetic' };

/** Validate that a loadout fits the ship and the owned inventory. */
export function validateLoadout(shipId: string, loadout: Loadout, owned: Record<string, number>): boolean {
  const ship = SHIPS[shipId];
  if (!ship) return false;
  loadout.modules ??= [];
  if (!Array.isArray(loadout.lasers) || !Array.isArray(loadout.gens) || !Array.isArray(loadout.modules)) return false;
  if (loadout.lasers.length > ship.laserSlots || loadout.gens.length > ship.genSlots || loadout.modules.length > ship.moduleSlots) return false;
  if (new Set(loadout.modules).size !== loadout.modules.length) return false;
  const used: Record<string, number> = {};
  for (const id of loadout.lasers) {
    if (ITEMS[id]?.kind !== 'laser') return false;
    used[id] = (used[id] ?? 0) + 1;
  }
  for (const id of loadout.gens) {
    if (ITEMS[id]?.kind !== 'gen') return false;
    used[id] = (used[id] ?? 0) + 1;
  }
  for (const id of loadout.modules) {
    if (ITEMS[id]?.kind !== 'module') return false;
    used[id] = (used[id] ?? 0) + 1;
  }
  return Object.entries(used).every(([id, n]) => (owned[id] ?? 0) >= n);
}

/** Fill free slots with the best owned items. Used after buying to auto-equip. */
export function autoEquip(p: Pick<PilotProfile, 'ship' | 'items'>): Loadout {
  const ship = SHIPS[p.ship];
  const pick = (kind: 'laser' | 'gen' | 'module', slots: number) => {
    const pool: string[] = [];
    Object.entries(p.items)
      .filter(([id]) => ITEMS[id]?.kind === kind)
      .sort((a, b) => ITEMS[b[0]].value - ITEMS[a[0]].value)
      .forEach(([id, n]) => {
        for (let i = 0; i < n; i++) pool.push(id);
      });
    return pool.slice(0, slots);
  };
  const modules = [...new Set(pick('module', 99))].slice(0, ship.moduleSlots);
  return { lasers: pick('laser', ship.laserSlots), gens: pick('gen', ship.genSlots), modules };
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
