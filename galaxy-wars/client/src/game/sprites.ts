// Optional pre-rendered sprite sheets (from art/render_sprites.py). Falls back to procedural art.
import { Rectangle, Texture } from 'pixi.js';

interface SheetEntry {
  sheet: string;
  accent: string | null;
  frames: number;
  cols: number;
  size: number;
  scale: number;
}
interface Manifest {
  ships?: Record<string, SheetEntry>;
  npcs?: Record<string, SheetEntry>;
}

export interface SpriteSet {
  frames: Texture[];
  accent: Texture[] | null;
  scale: number;
}

const sets = new Map<string, SpriteSet>();

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((ok, fail) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = fail;
    img.src = url;
  });
}

function slice(img: HTMLImageElement, e: SheetEntry): Texture[] {
  const base = Texture.from(img);
  return Array.from({ length: e.frames }, (_, i) => {
    const r = Math.floor(i / e.cols);
    const c = i % e.cols;
    return new Texture({ source: base.source, frame: new Rectangle(c * e.size, r * e.size, e.size, e.size) });
  });
}

/** Load whatever sheets exist. Never throws — missing art just means procedural fallback. */
export async function loadSprites(base = 'sprites/') {
  let manifest: Manifest;
  try {
    const res = await fetch(base + 'manifest.json', { cache: 'no-cache' });
    if (!res.ok) return;
    manifest = await res.json();
  } catch {
    return;
  }
  const jobs: Promise<void>[] = [];
  for (const kind of ['ships', 'npcs'] as const) {
    for (const [id, e] of Object.entries(manifest[kind] ?? {})) {
      jobs.push(
        (async () => {
          try {
            const img = await loadImage(base + e.sheet);
            const acc = e.accent ? await loadImage(base + e.accent) : null;
            sets.set(`${kind}:${id}`, { frames: slice(img, e), accent: acc ? slice(acc, e) : null, scale: e.scale ?? 1 });
          } catch {
            /* skip broken entry */
          }
        })(),
      );
    }
  }
  await Promise.all(jobs);
}

export const spriteSet = (kind: 'ships' | 'npcs', id: string) => sets.get(`${kind}:${id}`) ?? null;

export function frameFor(set: SpriteSet, angle: number) {
  const n = set.frames.length;
  const a = ((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  return Math.round((a / (Math.PI * 2)) * n) % n;
}
