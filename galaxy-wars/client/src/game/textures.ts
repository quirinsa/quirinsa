// All art is generated at runtime with Canvas2D, then uploaded as Pixi textures.
// Ships face +x (angle 0). Textures are drawn on a [-1,1] unit square.
import { Texture } from 'pixi.js';
import { FACTIONS, NPCS, type FactionId } from '@gw/shared';

type Draw = (ctx: CanvasRenderingContext2D, s: number) => void;

function canvasTex(size: number, draw: Draw, h = size): Texture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = h;
  const ctx = c.getContext('2d')!;
  draw(ctx, size);
  return Texture.from(c);
}

const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
function rgba(n: number, a: number) {
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
function shade(n: number, f: number) {
  const r = Math.min(255, Math.round(((n >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * f));
  const b = Math.min(255, Math.round((n & 255) * f));
  return (r << 16) | (g << 8) | b;
}

function poly(ctx: CanvasRenderingContext2D, pts: number[][], mirror = true) {
  ctx.beginPath();
  const all = mirror ? [...pts, ...pts.slice().reverse().map(([x, y]) => [x, -y])] : pts;
  all.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

function unit(ctx: CanvasRenderingContext2D, s: number) {
  ctx.translate(s / 2, s / 2);
  ctx.scale(s / 2.2, s / 2.2);
  ctx.lineJoin = 'round';
}

function metal(ctx: CanvasRenderingContext2D, base = 0x5a6578) {
  const g = ctx.createLinearGradient(0, -1, 0, 1);
  g.addColorStop(0, hex(shade(base, 0.45)));
  g.addColorStop(0.42, hex(shade(base, 1.6)));
  g.addColorStop(0.5, hex(shade(base, 1.9)));
  g.addColorStop(0.58, hex(shade(base, 1.3)));
  g.addColorStop(1, hex(shade(base, 0.35)));
  return g;
}

function engine(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: number) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.3, rgba(color, 0.9));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function cockpit(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number) {
  const g = ctx.createLinearGradient(x - rx, y - ry, x + rx, y + ry);
  g.addColorStop(0, '#e8fbff');
  g.addColorStop(0.35, '#59d6ff');
  g.addColorStop(1, '#0b2a4a');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.lineWidth = 0.02;
  ctx.stroke();
}

function hullStroke(ctx: CanvasRenderingContext2D, accent: number) {
  ctx.shadowColor = rgba(accent, 0.9);
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(10,14,22,0.9)';
  ctx.lineWidth = 0.035;
  ctx.stroke();
}

const SHIP_DRAW: Record<string, (ctx: CanvasRenderingContext2D, c: number) => void> = {
  sparrow(ctx, c) {
    engine(ctx, -0.62, 0, 0.32, c);
    poly(ctx, [[0.95, 0], [0.2, 0.18], [-0.35, 0.72], [-0.55, 0.66], [-0.4, 0.22], [-0.6, 0.12]]);
    ctx.fillStyle = metal(ctx);
    ctx.fill();
    hullStroke(ctx, c);
    // accents
    ctx.fillStyle = hex(c);
    poly(ctx, [[-0.35, 0.72], [-0.55, 0.66], [-0.47, 0.5], [-0.28, 0.58]], false);
    ctx.fill();
    poly(ctx, [[-0.35, -0.72], [-0.55, -0.66], [-0.47, -0.5], [-0.28, -0.58]], false);
    ctx.fill();
    ctx.strokeStyle = rgba(c, 0.8);
    ctx.lineWidth = 0.025;
    ctx.beginPath();
    ctx.moveTo(0.6, 0);
    ctx.lineTo(-0.3, 0);
    ctx.stroke();
    cockpit(ctx, 0.25, 0, 0.2, 0.08);
  },
  falcon(ctx, c) {
    engine(ctx, -0.72, 0.22, 0.28, c);
    engine(ctx, -0.72, -0.22, 0.28, c);
    poly(ctx, [[1, 0], [0.55, 0.12], [0.25, 0.2], [0.05, 0.85], [-0.25, 0.92], [-0.35, 0.4], [-0.7, 0.34], [-0.62, 0.1]]);
    ctx.fillStyle = metal(ctx, 0x606c80);
    ctx.fill();
    hullStroke(ctx, c);
    ctx.fillStyle = hex(c);
    poly(ctx, [[0.05, 0.85], [-0.25, 0.92], [-0.22, 0.72], [0.02, 0.68]], false);
    ctx.fill();
    poly(ctx, [[0.05, -0.85], [-0.25, -0.92], [-0.22, -0.72], [0.02, -0.68]], false);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    poly(ctx, [[0.2, 0.25], [-0.3, 0.42], [-0.3, 0.3], [0.15, 0.2]], false);
    ctx.fill();
    poly(ctx, [[0.2, -0.25], [-0.3, -0.42], [-0.3, -0.3], [0.15, -0.2]], false);
    ctx.fill();
    // wing cannons
    ctx.fillStyle = '#c9d2e0';
    ctx.fillRect(0.0, 0.62, 0.35, 0.05);
    ctx.fillRect(0.0, -0.67, 0.35, 0.05);
    cockpit(ctx, 0.42, 0, 0.22, 0.085);
  },
  phantom(ctx, c) {
    engine(ctx, -0.78, 0, 0.36, c);
    poly(ctx, [[1, 0.26], [0.95, 0.12], [0.45, 0.08], [0.3, 0.22], [0.1, 0.6], [-0.15, 0.75], [-0.4, 0.5], [-0.55, 0.22], [-0.75, 0.14]]);
    ctx.fillStyle = metal(ctx, 0x3c4458);
    ctx.fill();
    hullStroke(ctx, c);
    ctx.strokeStyle = hex(c);
    ctx.lineWidth = 0.04;
    ctx.shadowColor = hex(c);
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(0.95, 0.2);
    ctx.lineTo(0.3, 0.25);
    ctx.lineTo(-0.15, 0.68);
    ctx.moveTo(0.95, -0.2);
    ctx.lineTo(0.3, -0.25);
    ctx.lineTo(-0.15, -0.68);
    ctx.stroke();
    ctx.shadowBlur = 0;
    cockpit(ctx, 0.12, 0, 0.24, 0.09);
  },
  warden(ctx, c) {
    engine(ctx, -0.8, 0.35, 0.3, c);
    engine(ctx, -0.8, -0.35, 0.3, c);
    engine(ctx, -0.85, 0, 0.3, c);
    // side pods
    for (const sy of [1, -1]) {
      ctx.beginPath();
      ctx.roundRect(-0.7, sy > 0 ? 0.48 : -0.88, 1.15, 0.4, 0.12);
      ctx.fillStyle = metal(ctx, 0x4e5a6e);
      ctx.fill();
      hullStroke(ctx, c);
      ctx.fillStyle = hex(c);
      ctx.fillRect(0.25, sy > 0 ? 0.58 : -0.78, 0.15, 0.2);
    }
    poly(ctx, [[1, 0], [0.75, 0.22], [0.2, 0.36], [-0.3, 0.45], [-0.75, 0.42], [-0.85, 0.15]]);
    ctx.fillStyle = metal(ctx, 0x6a768c);
    ctx.fill();
    hullStroke(ctx, c);
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.lineWidth = 0.02;
    for (const x of [0.4, 0, -0.4]) {
      ctx.beginPath();
      ctx.moveTo(x, -0.38);
      ctx.lineTo(x, 0.38);
      ctx.stroke();
    }
    ctx.fillStyle = hex(c);
    ctx.fillRect(-0.6, -0.05, 1.2, 0.1);
    cockpit(ctx, 0.6, 0, 0.18, 0.1);
  },
};

// ---- v0.2.5 part 2 ships (original designs)
Object.assign(SHIP_DRAW, {
  /** Wasp: slim interceptor needle with forward-swept winglets and twin tail fins */
  wasp(ctx: CanvasRenderingContext2D, c: number) {
    engine(ctx, -0.78, 0.12, 0.26, c);
    engine(ctx, -0.78, -0.12, 0.26, c);
    poly(ctx, [[1, 0], [0.4, 0.08], [0.1, 0.5], [-0.05, 0.52], [0.0, 0.14], [-0.5, 0.16], [-0.75, 0.42], [-0.82, 0.38], [-0.72, 0.1]]);
    ctx.fillStyle = metal(ctx, 0x5a6578);
    ctx.fill();
    hullStroke(ctx, c);
    ctx.fillStyle = hex(c);
    poly(ctx, [[0.1, 0.5], [-0.05, 0.52], [0.0, 0.4], [0.08, 0.38]], false);
    ctx.fill();
    poly(ctx, [[0.1, -0.5], [-0.05, -0.52], [0.0, -0.4], [0.08, -0.38]], false);
    ctx.fill();
    ctx.strokeStyle = rgba(c, 0.9);
    ctx.lineWidth = 0.03;
    ctx.beginPath();
    ctx.moveTo(0.85, 0);
    ctx.lineTo(-0.6, 0);
    ctx.stroke();
    cockpit(ctx, 0.42, 0, 0.18, 0.06);
  },
  /** Bastion: wide armored wedge with heavy plates and twin shield-emitter domes */
  bastion(ctx: CanvasRenderingContext2D, c: number) {
    engine(ctx, -0.82, 0.3, 0.3, c);
    engine(ctx, -0.82, -0.3, 0.3, c);
    poly(ctx, [[0.85, 0], [0.7, 0.3], [0.2, 0.62], [-0.55, 0.7], [-0.8, 0.5], [-0.85, 0.15]]);
    ctx.fillStyle = metal(ctx, 0x4e5a6e);
    ctx.fill();
    hullStroke(ctx, c);
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 0.025;
    for (const x of [0.45, 0.1, -0.25, -0.55]) {
      ctx.beginPath();
      ctx.moveTo(x, -0.6);
      ctx.lineTo(x, 0.6);
      ctx.stroke();
    }
    for (const sy of [1, -1]) {
      const g = ctx.createRadialGradient(-0.2, 0.42 * sy, 0, -0.2, 0.42 * sy, 0.16);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.4, hex(c));
      g.addColorStop(1, rgba(c, 0.2));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(-0.2, 0.42 * sy, 0.14, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = hex(c);
    ctx.fillRect(-0.7, -0.05, 1.3, 0.1);
    cockpit(ctx, 0.55, 0, 0.14, 0.1);
  },
  /** Raptor: long-nosed gunship, wings lined with gun barrels */
  raptor(ctx: CanvasRenderingContext2D, c: number) {
    engine(ctx, -0.8, 0, 0.34, c);
    poly(ctx, [[1, 0], [0.5, 0.1], [0.25, 0.3], [-0.1, 0.88], [-0.35, 0.88], [-0.3, 0.3], [-0.7, 0.24], [-0.75, 0.08]]);
    ctx.fillStyle = metal(ctx, 0x5c6274);
    ctx.fill();
    hullStroke(ctx, c);
    ctx.fillStyle = '#c9d2e0';
    for (const sy of [1, -1])
      for (let i = 0; i < 3; i++) {
        const y = (0.42 + i * 0.16) * sy;
        ctx.fillRect(0.0 - i * 0.08, y - 0.025, 0.42, 0.05);
      }
    ctx.fillStyle = hex(c);
    poly(ctx, [[-0.1, 0.88], [-0.35, 0.88], [-0.32, 0.74], [-0.12, 0.74]], false);
    ctx.fill();
    poly(ctx, [[-0.1, -0.88], [-0.35, -0.88], [-0.32, -0.74], [-0.12, -0.74]], false);
    ctx.fill();
    cockpit(ctx, 0.48, 0, 0.2, 0.07);
  },
  /** Spectre: curved stealth flying wing, dark hull with glowing faction edges */
  spectre(ctx: CanvasRenderingContext2D, c: number) {
    engine(ctx, -0.5, 0.2, 0.22, c);
    engine(ctx, -0.5, -0.2, 0.22, c);
    ctx.beginPath();
    ctx.moveTo(0.95, 0);
    ctx.quadraticCurveTo(0.3, 0.25, -0.2, 0.9);
    ctx.quadraticCurveTo(-0.35, 0.55, -0.6, 0.6);
    ctx.quadraticCurveTo(-0.45, 0.25, -0.55, 0);
    ctx.quadraticCurveTo(-0.45, -0.25, -0.6, -0.6);
    ctx.quadraticCurveTo(-0.35, -0.55, -0.2, -0.9);
    ctx.quadraticCurveTo(0.3, -0.25, 0.95, 0);
    ctx.closePath();
    ctx.fillStyle = metal(ctx, 0x2c3242);
    ctx.fill();
    ctx.shadowColor = hex(c);
    ctx.shadowBlur = 14;
    ctx.strokeStyle = hex(c);
    ctx.lineWidth = 0.035;
    ctx.stroke();
    ctx.shadowBlur = 0;
    cockpit(ctx, 0.35, 0, 0.16, 0.06);
  },
});

const NPC_DRAW: Record<string, (ctx: CanvasRenderingContext2D, c: number) => void> = {
  mite(ctx, c) {
    ctx.shadowColor = hex(c);
    ctx.shadowBlur = 18;
    const spikes = 9;
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const a = (i / (spikes * 2)) * Math.PI * 2;
      const r = i % 2 ? 0.48 : 0.9;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 0.9);
    g.addColorStop(0, hex(shade(c, 1.3)));
    g.addColorStop(0.5, hex(shade(c, 0.6)));
    g.addColorStop(1, hex(shade(c, 0.2)));
    ctx.fillStyle = g;
    ctx.fill();
    ctx.shadowBlur = 0;
    engine(ctx, 0.05, 0, 0.32, c);
  },
  skarn(ctx, c) {
    ctx.shadowColor = hex(c);
    ctx.shadowBlur = 14;
    ctx.fillStyle = hex(shade(c, 0.55));
    for (const sy of [1, -1]) {
      ctx.beginPath();
      ctx.moveTo(0.1, 0.3 * sy);
      ctx.quadraticCurveTo(0.6, 0.85 * sy, 0.95, 0.35 * sy);
      ctx.quadraticCurveTo(0.7, 0.55 * sy, 0.45, 0.22 * sy);
      ctx.closePath();
      ctx.fill();
    }
    ctx.beginPath();
    ctx.ellipse(-0.1, 0, 0.6, 0.45, 0, 0, Math.PI * 2);
    const g = ctx.createRadialGradient(0, -0.1, 0.05, -0.1, 0, 0.6);
    g.addColorStop(0, hex(shade(c, 1.4)));
    g.addColorStop(1, hex(shade(c, 0.3)));
    ctx.fillStyle = g;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 0.03;
    for (const x of [-0.3, -0.05, 0.2]) {
      ctx.beginPath();
      ctx.arc(x, 0, 0.42, -0.9, 0.9);
      ctx.stroke();
    }
    engine(ctx, 0.3, 0.12, 0.08, 0xffffff);
    engine(ctx, 0.3, -0.12, 0.08, 0xffffff);
  },
  reaver(ctx, c) {
    ctx.shadowColor = hex(c);
    ctx.shadowBlur = 16;
    poly(ctx, [[1, 0], [0.35, 0.18], [0.5, 0.55], [0.05, 0.38], [-0.2, 0.9], [-0.4, 0.4], [-0.85, 0.5], [-0.6, 0.12]]);
    ctx.fillStyle = metal(ctx, shade(c, 0.35));
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = hex(c);
    ctx.lineWidth = 0.035;
    ctx.stroke();
    ctx.shadowColor = hex(c);
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(0.8, 0);
    ctx.lineTo(-0.5, 0);
    ctx.moveTo(0.2, 0);
    ctx.lineTo(-0.15, 0.6);
    ctx.moveTo(0.2, 0);
    ctx.lineTo(-0.15, -0.6);
    ctx.stroke();
    ctx.shadowBlur = 0;
    engine(ctx, 0.25, 0, 0.16, c);
  },
  wraith(ctx, c) {
    ctx.shadowColor = hex(c);
    ctx.shadowBlur = 22;
    ctx.beginPath();
    ctx.arc(-0.2, 0, 0.9, -1.25, 1.25);
    ctx.arc(-0.55, 0, 0.75, 1.1, -1.1, true);
    ctx.closePath();
    const g = ctx.createLinearGradient(-1, 0, 1, 0);
    g.addColorStop(0, hex(shade(c, 0.2)));
    g.addColorStop(1, hex(shade(c, 1.2)));
    ctx.fillStyle = g;
    ctx.fill();
    ctx.shadowBlur = 0;
    poly(ctx, [[0.75, 0], [0.2, 0.12], [-0.55, 0.05]]);
    ctx.fillStyle = hex(shade(c, 0.5));
    ctx.fill();
    engine(ctx, 0.35, 0, 0.18, 0xffffff);
  },
  hydra(ctx, c) {
    ctx.shadowColor = hex(c);
    ctx.shadowBlur = 24;
    // necks
    ctx.strokeStyle = hex(shade(c, 0.5));
    ctx.lineCap = 'round';
    ctx.lineWidth = 0.14;
    for (const a of [-0.65, 0, 0.65]) {
      ctx.beginPath();
      ctx.moveTo(-0.1, 0);
      ctx.quadraticCurveTo(0.35, Math.sin(a) * 0.9, 0.7 * Math.cos(a) + 0.05, Math.sin(a) * 0.75);
      ctx.stroke();
    }
    // body
    ctx.beginPath();
    ctx.ellipse(-0.35, 0, 0.55, 0.5, 0, 0, Math.PI * 2);
    const g = ctx.createRadialGradient(-0.3, -0.1, 0.05, -0.35, 0, 0.55);
    g.addColorStop(0, hex(shade(c, 1.4)));
    g.addColorStop(1, hex(shade(c, 0.25)));
    ctx.fillStyle = g;
    ctx.fill();
    // heads
    for (const a of [-0.65, 0, 0.65]) {
      const hx = 0.7 * Math.cos(a) + 0.08;
      const hy = Math.sin(a) * 0.75;
      ctx.beginPath();
      ctx.ellipse(hx, hy, 0.2, 0.13, a * 0.6, 0, Math.PI * 2);
      ctx.fillStyle = hex(shade(c, 0.8));
      ctx.fill();
      engine(ctx, hx + 0.08, hy, 0.09, 0xffffff);
    }
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 0.03;
    for (const r of [0.2, 0.35]) {
      ctx.beginPath();
      ctx.arc(-0.35, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  },
};

/** PNG data URL of a ship, for DOM previews (hangar, faction picker). */
export function shipDataUrl(shipId: string, faction: FactionId, size = 160): string {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  unit(ctx, size);
  ctx.rotate(-Math.PI / 2);
  (SHIP_DRAW[shipId] ?? SHIP_DRAW.sparrow)(ctx, FACTIONS[faction]?.color ?? 0xffffff);
  return c.toDataURL();
}

function drawEscort(ctx: CanvasRenderingContext2D, c: number) {
  engine(ctx, -0.7, 0, 0.3, c);
  poly(ctx, [[0.9, 0], [0.3, 0.16], [0.0, 0.62], [-0.3, 0.6], [-0.2, 0.2], [-0.65, 0.18]]);
  ctx.fillStyle = metal(ctx, 0x56606f);
  ctx.fill();
  hullStroke(ctx, c);
  ctx.fillStyle = hex(c);
  poly(ctx, [[0.0, 0.62], [-0.3, 0.6], [-0.26, 0.46], [-0.02, 0.48]], false);
  ctx.fill();
  poly(ctx, [[0.0, -0.62], [-0.3, -0.6], [-0.26, -0.46], [-0.02, -0.48]], false);
  ctx.fill();
  ctx.fillStyle = '#c9d2e0';
  ctx.fillRect(0.1, -0.05, 0.6, 0.1);
}

/** PNG data URL of the escort for DOM previews (fleet tab). */
export function escortDataUrl(faction: FactionId, size = 96): string {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d')!;
  unit(ctx, size);
  ctx.rotate(-Math.PI / 2);
  drawEscort(ctx, FACTIONS[faction]?.color ?? 0xffffff);
  return cv.toDataURL();
}

const cache = new Map<string, Texture>();
function cached(key: string, make: () => Texture) {
  let t = cache.get(key);
  if (!t) cache.set(key, (t = make()));
  return t;
}

export const Tex = {
  ship(shipId: string, faction: FactionId) {
    const color = FACTIONS[faction]?.color ?? 0xffffff;
    return cached(`ship:${shipId}:${faction}`, () =>
      canvasTex(256, (ctx, s) => {
        unit(ctx, s);
        (SHIP_DRAW[shipId] ?? SHIP_DRAW.sparrow)(ctx, color);
      }),
    );
  },
  npc(id: string) {
    const def = NPCS[id];
    return cached(`npc:${id}`, () =>
      canvasTex(256, (ctx, s) => {
        unit(ctx, s);
        (NPC_DRAW[id] ?? NPC_DRAW.mite)(ctx, def?.color ?? 0xff0000);
      }),
    );
  },
  /** Fleet prototype: faceted asteroid with glowing Iridite crystal veins. */
  asteroid(variant: number) {
    return cached(`asteroid:${variant}`, () =>
      canvasTex(192, (ctx, s) => {
        ctx.translate(s / 2, s / 2);
        let seed = 17 + variant * 31;
        const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
        const pts: [number, number][] = [];
        const n = 9 + variant;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          const r = 62 + rnd() * 24;
          pts.push([Math.cos(a) * r, Math.sin(a) * r]);
        }
        ctx.beginPath();
        pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.closePath();
        const g = ctx.createLinearGradient(-70, -70, 70, 70);
        g.addColorStop(0, '#7a8294');
        g.addColorStop(0.5, '#4a5060');
        g.addColorStop(1, '#22262f');
        ctx.fillStyle = g;
        ctx.fill();
        ctx.strokeStyle = '#11141a';
        ctx.lineWidth = 3;
        ctx.stroke();
        // facets
        ctx.strokeStyle = 'rgba(0,0,0,0.35)';
        ctx.lineWidth = 2;
        for (let i = 0; i < n; i += 2) {
          ctx.beginPath();
          ctx.moveTo(pts[i][0] * 0.95, pts[i][1] * 0.95);
          ctx.lineTo(pts[i][0] * 0.2 + (rnd() - 0.5) * 20, pts[i][1] * 0.2 + (rnd() - 0.5) * 20);
          ctx.stroke();
        }
        // crystal veins
        ctx.shadowColor = '#5ff2d0';
        ctx.shadowBlur = 14;
        ctx.fillStyle = '#7dffe0';
        for (let i = 0; i < 4 + variant; i++) {
          const a = rnd() * Math.PI * 2;
          const r = 15 + rnd() * 40;
          const cx = Math.cos(a) * r;
          const cy = Math.sin(a) * r;
          ctx.beginPath();
          ctx.moveTo(cx, cy - 10);
          ctx.lineTo(cx + 5, cy);
          ctx.lineTo(cx, cy + 10);
          ctx.lineTo(cx - 5, cy);
          ctx.closePath();
          ctx.fill();
        }
      }),
    );
  },
  /** Fleet prototype: small escort gunboat (original design), faction-tinted fins. */
  escort(faction: FactionId) {
    const c = FACTIONS[faction]?.color ?? 0xffffff;
    return cached(`escort:${faction}`, () =>
      canvasTex(128, (ctx, s) => {
        unit(ctx, s);
        drawEscort(ctx, c);
      }),
    );
  },
  /** Small missile sprite facing +x; color = warhead/fin color. */
  rocket(id: string, color: number) {
    return cached(`rocket:${id}`, () =>
      canvasTex(128, (ctx, s) => {
        ctx.translate(s / 2, s / 2);
        const big = id === 'torpedo';
        const L = big ? 50 : 40;
        const W = big ? 11 : 7;
        // exhaust glow
        const g = ctx.createRadialGradient(-L * 0.55, 0, 0, -L * 0.55, 0, 22);
        g.addColorStop(0, 'rgba(255,255,255,1)');
        g.addColorStop(0.35, rgba(color, 0.9));
        g.addColorStop(1, rgba(color, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(-L * 0.55, 0, 22, 0, Math.PI * 2);
        ctx.fill();
        // fins
        ctx.fillStyle = hex(color);
        ctx.beginPath();
        ctx.moveTo(-L * 0.45, 0);
        ctx.lineTo(-L * 0.55, W * 1.9);
        ctx.lineTo(-L * 0.2, W);
        ctx.lineTo(-L * 0.2, -W);
        ctx.lineTo(-L * 0.55, -W * 1.9);
        ctx.closePath();
        ctx.fill();
        // body
        const b = ctx.createLinearGradient(0, -W, 0, W);
        b.addColorStop(0, '#5a6578');
        b.addColorStop(0.45, '#e8eef8');
        b.addColorStop(1, '#3a4252');
        ctx.fillStyle = b;
        ctx.beginPath();
        ctx.moveTo(L * 0.5, 0);
        ctx.quadraticCurveTo(L * 0.35, -W, L * 0.1, -W);
        ctx.lineTo(-L * 0.45, -W);
        ctx.lineTo(-L * 0.45, W);
        ctx.lineTo(L * 0.1, W);
        ctx.quadraticCurveTo(L * 0.35, W, L * 0.5, 0);
        ctx.fill();
        // warhead tip
        ctx.fillStyle = hex(color);
        ctx.shadowColor = hex(color);
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.moveTo(L * 0.5, 0);
        ctx.quadraticCurveTo(L * 0.42, -W * 0.7, L * 0.28, -W * 0.8);
        ctx.lineTo(L * 0.28, W * 0.8);
        ctx.quadraticCurveTo(L * 0.42, W * 0.7, L * 0.5, 0);
        ctx.fill();
      }),
    );
  },
  glow() {
    return cached('glow', () =>
      canvasTex(128, (ctx, s) => {
        const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
        g.addColorStop(0, 'rgba(255,255,255,1)');
        g.addColorStop(0.25, 'rgba(255,255,255,0.55)');
        g.addColorStop(0.6, 'rgba(255,255,255,0.12)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, s, s);
      }),
    );
  },
  ring() {
    return cached('ring', () =>
      canvasTex(256, (ctx, s) => {
        ctx.strokeStyle = 'white';
        ctx.lineWidth = 10;
        ctx.shadowColor = 'white';
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.arc(s / 2, s / 2, s / 2 - 20, 0, Math.PI * 2);
        ctx.stroke();
      }),
    );
  },
  selector() {
    return cached('selector', () =>
      canvasTex(256, (ctx, s) => {
        ctx.translate(s / 2, s / 2);
        ctx.strokeStyle = 'white';
        ctx.lineWidth = 6;
        ctx.shadowColor = 'white';
        ctx.shadowBlur = 8;
        for (let i = 0; i < 4; i++) {
          ctx.beginPath();
          ctx.arc(0, 0, s / 2 - 16, i * (Math.PI / 2) + 0.2, i * (Math.PI / 2) + Math.PI / 2 - 0.2);
          ctx.stroke();
        }
        ctx.fillStyle = 'white';
        for (let i = 0; i < 4; i++) {
          ctx.save();
          ctx.rotate(i * (Math.PI / 2) + Math.PI / 4);
          ctx.beginPath();
          ctx.moveTo(s / 2 - 34, 0);
          ctx.lineTo(s / 2 - 8, -10);
          ctx.lineTo(s / 2 - 8, 10);
          ctx.fill();
          ctx.restore();
        }
      }),
    );
  },
  beam() {
    return cached('beam', () =>
      canvasTex(
        64,
        (ctx) => {
          const g = ctx.createLinearGradient(0, 0, 0, 24);
          g.addColorStop(0, 'rgba(255,255,255,0)');
          g.addColorStop(0.35, 'rgba(255,255,255,0.5)');
          g.addColorStop(0.5, 'rgba(255,255,255,1)');
          g.addColorStop(0.65, 'rgba(255,255,255,0.5)');
          g.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, 64, 24);
        },
        24,
      ),
    );
  },
  box(type: string) {
    const color = type === 'credits' ? 0xffd34a : type === 'aether' ? 0xc06bff : type === 'ore' ? 0x5ff2d0 : 0x5dff9a;
    return cached(`box:${type}`, () =>
      canvasTex(96, (ctx, s) => {
        ctx.translate(s / 2, s / 2);
        ctx.shadowColor = hex(color);
        ctx.shadowBlur = 18;
        ctx.rotate(Math.PI / 4);
        const g = ctx.createLinearGradient(-20, -20, 20, 20);
        g.addColorStop(0, hex(shade(color, 1.5)));
        g.addColorStop(1, hex(shade(color, 0.45)));
        ctx.fillStyle = g;
        ctx.fillRect(-20, -20, 40, 40);
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 3;
        ctx.strokeRect(-20, -20, 40, 40);
        ctx.strokeRect(-9, -9, 18, 18);
      }),
    );
  },
  stationRing(faction: FactionId) {
    const c = FACTIONS[faction].color;
    return cached(`station-ring:${faction}`, () =>
      canvasTex(512, (ctx, s) => {
        ctx.translate(s / 2, s / 2);
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#3a4456';
        ctx.lineWidth = 34;
        ctx.beginPath();
        ctx.arc(0, 0, 200, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#8692a8';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, 216, 0, Math.PI * 2);
        ctx.arc(0, 0, 184, 0, Math.PI * 2);
        ctx.stroke();
        ctx.shadowColor = hex(c);
        ctx.shadowBlur = 20;
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          ctx.strokeStyle = i % 3 === 0 ? hex(c) : 'rgba(200,220,255,0.75)';
          ctx.lineWidth = i % 3 === 0 ? 14 : 6;
          ctx.beginPath();
          ctx.arc(0, 0, 200, a + 0.08, a + 0.36);
          ctx.stroke();
        }
        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#4a5468';
        ctx.lineWidth = 12;
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * 80, Math.sin(a) * 80);
          ctx.lineTo(Math.cos(a) * 184, Math.sin(a) * 184);
          ctx.stroke();
        }
      }),
    );
  },
  stationHub(faction: FactionId) {
    const c = FACTIONS[faction].color;
    return cached(`station-hub:${faction}`, () =>
      canvasTex(256, (ctx, s) => {
        ctx.translate(s / 2, s / 2);
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          ctx.lineTo(Math.cos(a) * 92, Math.sin(a) * 92);
        }
        ctx.closePath();
        const g = ctx.createRadialGradient(-20, -20, 10, 0, 0, 100);
        g.addColorStop(0, '#c4cede');
        g.addColorStop(1, '#2a3242');
        ctx.fillStyle = g;
        ctx.fill();
        ctx.strokeStyle = '#11161f';
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.shadowColor = hex(c);
        ctx.shadowBlur = 30;
        ctx.fillStyle = hex(c);
        ctx.beginPath();
        ctx.arc(0, 0, 34, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'white';
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.fill();
      }),
    );
  },
  portal() {
    return cached('portal', () =>
      canvasTex(256, (ctx, s) => {
        ctx.translate(s / 2, s / 2);
        ctx.lineCap = 'round';
        for (let i = 0; i < 7; i++) {
          const r = 70 + i * 7;
          const a0 = i * 0.9;
          ctx.strokeStyle = `hsla(${190 + i * 14}, 100%, ${60 + i * 4}%, ${0.9 - i * 0.08})`;
          ctx.shadowColor = ctx.strokeStyle;
          ctx.shadowBlur = 14;
          ctx.lineWidth = 7 - i * 0.6;
          ctx.beginPath();
          ctx.arc(0, 0, r, a0, a0 + Math.PI * 1.2);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(0, 0, r, a0 + Math.PI, a0 + Math.PI * 2.0);
          ctx.stroke();
        }
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 72);
        g.addColorStop(0, 'rgba(180,240,255,0.55)');
        g.addColorStop(1, 'rgba(40,80,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, 72, 0, Math.PI * 2);
        ctx.fill();
      }),
    );
  },
  stars(density: number, seed: number) {
    return cached(`stars:${density}:${seed}`, () =>
      canvasTex(512, (ctx, s) => {
        let x = seed * 9301 + 49297;
        const rnd = () => ((x = (x * 9301 + 49297) % 233280) / 233280);
        for (let i = 0; i < density; i++) {
          const px = rnd() * s;
          const py = rnd() * s;
          const r = rnd() < 0.92 ? rnd() * 1.1 + 0.3 : rnd() * 2 + 1.2;
          const hue = rnd();
          ctx.fillStyle = hue < 0.15 ? `rgba(160,200,255,${0.5 + rnd() * 0.5})` : hue < 0.25 ? `rgba(255,220,180,${0.5 + rnd() * 0.5})` : `rgba(255,255,255,${0.3 + rnd() * 0.7})`;
          ctx.beginPath();
          ctx.arc(px, py, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }),
    );
  },
  nebula(c1: number, c2: number) {
    return cached(`nebula:${c1}:${c2}`, () =>
      canvasTex(512, (ctx, s) => {
        for (let i = 0; i < 26; i++) {
          const px = s / 2 + (Math.random() - 0.5) * s * 0.55;
          const py = s / 2 + (Math.random() - 0.5) * s * 0.55;
          const r = 60 + Math.random() * 150;
          const col = Math.random() < 0.55 ? c1 : c2;
          const g = ctx.createRadialGradient(px, py, 0, px, py, r);
          g.addColorStop(0, rgba(shade(col, 1.8), 0.22));
          g.addColorStop(1, rgba(col, 0));
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, s, s);
        }
      }),
    );
  },
};
