import type { DeathRecap, PilotProfile, SectorInfo, SelfState } from '@gw/shared';

/** Tiny observable store shared by the renderer and the DOM HUD. */
type Listener = () => void;

export const state = {
  pilot: null as PilotProfile | null,
  sector: null as SectorInfo | null,
  me: null as SelfState | null,
  myId: -1,
  dead: false as false | string,
  recap: null as DeathRecap | null,
  ping: 0,
  connected: false,
  /** server runs in test mode (GW_DEV_TOOLS=1) */
  devTools: false,
};

const listeners = new Map<string, Set<Listener>>();
export function on(key: string, fn: Listener) {
  if (!listeners.has(key)) listeners.set(key, new Set());
  listeners.get(key)!.add(fn);
  return () => listeners.get(key)!.delete(fn);
}
export function emit(key: string) {
  listeners.get(key)?.forEach((fn) => fn());
}
