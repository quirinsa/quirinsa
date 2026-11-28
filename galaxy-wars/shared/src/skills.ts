// Pilot skill tree: 1 point per level after level 1.
export interface SkillDef {
  id: string;
  name: string;
  icon: string;
  max: number;
  /** effect per rank, as a fraction (0.05 = +5%) */
  per: number;
  desc: (rank: number) => string;
}

const pct = (n: number) => `${Math.round(n * 100)}%`;

export const SKILLS: SkillDef[] = [
  { id: 'gunnery', name: 'Gunnery', icon: '🎯', max: 5, per: 0.05, desc: (r) => `+${pct(0.05 * r)} laser damage` },
  { id: 'shields', name: 'Shield Tuning', icon: '🛡', max: 5, per: 0.06, desc: (r) => `+${pct(0.06 * r)} max shield` },
  { id: 'hull', name: 'Hull Plating', icon: '🧱', max: 5, per: 0.06, desc: (r) => `+${pct(0.06 * r)} max hull` },
  { id: 'engines', name: 'Engines', icon: '🚀', max: 5, per: 0.03, desc: (r) => `+${pct(0.03 * r)} speed` },
  { id: 'repair', name: 'Repair Drones', icon: '🔧', max: 3, per: 0.3, desc: (r) => `+${pct(0.3 * r)} shield & hull regeneration` },
  { id: 'rockets', name: 'Ordnance', icon: '💥', max: 3, per: 0.12, desc: (r) => `+${pct(0.12 * r)} rocket damage, −${pct(0.08 * r)} cooldown` },
  { id: 'salvage', name: 'Salvage', icon: '💰', max: 5, per: 0.06, desc: (r) => `+${pct(0.06 * r)} credits from kills` },
  { id: 'fortune', name: 'Fortune', icon: '💎', max: 5, per: 0.06, desc: (r) => `+${pct(0.06 * r)} aether from kills` },
];

export const RESPEC_COST = { currency: 'aether' as const, price: 100 };

export const skillPointsTotal = (level: number) => Math.max(0, level - 1);
export const skillPointsSpent = (skills: Record<string, number> | undefined) => Object.values(skills ?? {}).reduce((a, b) => a + b, 0);
export const skillPointsFree = (level: number, skills: Record<string, number> | undefined) => skillPointsTotal(level) - skillPointsSpent(skills);

export function skillMods(skills: Record<string, number> | undefined) {
  const r = (id: string) => Math.min(SKILLS.find((s) => s.id === id)!.max, skills?.[id] ?? 0);
  return {
    damage: 1 + 0.05 * r('gunnery'),
    shield: 1 + 0.06 * r('shields'),
    hull: 1 + 0.06 * r('hull'),
    speed: 1 + 0.03 * r('engines'),
    regen: 1 + 0.3 * r('repair'),
    rocketDamage: 1 + 0.12 * r('rockets'),
    rocketCooldown: 1 - 0.08 * r('rockets'),
    credits: 1 + 0.06 * r('salvage'),
    aether: 1 + 0.06 * r('fortune'),
  };
}
