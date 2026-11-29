// Persistent per-device client settings.
import { emit } from './state';

export interface Settings {
  sfx: number;
  music: number;
  haptics: boolean;
  /** single tap on an enemy locks AND attacks */
  tapAttack: boolean;
  joystick: boolean;
  leftHanded: boolean;
  uiScale: number;
  quality: 'auto' | 'high' | 'medium' | 'low';
  /** cap at 30 fps */
  batterySaver: boolean;
  v?: number;
}

const KEY = 'gw.settings';
const defaults: Settings = { sfx: 0.8, music: 0.45, haptics: true, tapAttack: false, joystick: false, leftHanded: false, uiScale: 1, quality: 'auto', batterySaver: false };

function load(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    // migrate old haptics flag
    if (localStorage.getItem('gw.haptics') === '0') raw.haptics ??= false;
    // v2: tapping an enemy only selects it by default (playtest feedback)
    if ((raw.v ?? 1) < 2) raw.tapAttack = false;
    raw.v = 2;
    return { ...defaults, ...raw };
  } catch {
    return { ...defaults };
  }
}

export const settings: Settings = load();

export function setSetting<K extends keyof Settings>(key: K, value: Settings[K]) {
  settings[key] = value;
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* ignore */
  }
  emit('settings');
}

/** One-time flags (tips shown, popups seen). */
export const once = {
  has(key: string) {
    try {
      return localStorage.getItem('gw.once.' + key) === '1';
    } catch {
      return false;
    }
  },
  mark(key: string) {
    try {
      localStorage.setItem('gw.once.' + key, '1');
    } catch {
      /* ignore */
    }
  },
};
