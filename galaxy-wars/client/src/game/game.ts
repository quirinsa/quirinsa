import { Application, BitmapFont, BitmapText, Container, Graphics, Sprite, Text, TilingSprite, type Texture } from 'pixi.js';
import {
  AMMO,
  EntKind,
  FACTIONS,
  FLAG_ATTACKING,
  FLAG_BOOST,
  FLAG_JUMPING,
  FLAG_SAFE,
  FLAG_CLOAK,
  LASER_RANGE,
  NPCS,
  PORTAL_RADIUS,
  ROCKETS,
  BORDER_ZONE,
  SAFE_ZONE_RADIUS,
  SECTORS,
  SHIPS,
  lerpAngle,
  shipStats,
  type EntDef,
  type Fx,
  type SectorDef,
  type ServerMsg,
} from '@gw/shared';
import { Tex } from './textures';
import { frameFor, spriteSet, type SpriteSet } from './sprites';
import { emit, state } from '../state';
import type { Net } from '../net';
import { haptic } from '../haptics';
import { music, sfx } from '../audio';
import { settings } from '../settings';
import { on as onState } from '../state';

/** Name color for an NPC based on how dangerous it is for the current ship. */
export function threat(npcId: string, elite: boolean): { color: string; skull: boolean } {
  const def = NPCS[npcId];
  const p = state.pilot;
  if (!def || !p) return { color: '#ff8a8a', skull: false };
  const st = shipStats(p.ship, p.loadout, p.skills);
  const mine = (st.maxHull + st.maxShield) * Math.max(30, st.laserDamage);
  const k = elite ? 2 : 1;
  const theirs = (def.hull + def.shield) * k * def.damage * k;
  const r = theirs / mine;
  if (r < 0.15) return { color: '#7dff9b', skull: false };
  if (r < 0.7) return { color: '#ffd36a', skull: false };
  if (r < 2.5) return { color: '#ff7a5a', skull: false };
  return { color: '#ff3b4e', skull: true };
}

function npcLabel(def: EntDef) {
  const t = threat(def.t, !!def.e);
  return { text: (t.skull ? '☠ ' : '') + (def.e ? '★ ' : '') + (def.name ?? ''), fill: def.e ? '#ffd34a' : t.color };
}

const INTERP_DELAY = 110;

interface Sample {
  t: number;
  x: number;
  y: number;
  a: number;
  hp: number;
  sh: number;
  flags: number;
}

class EntView {
  root = new Container();
  body = new Container();
  sprite: Sprite;
  engine?: Sprite;
  shieldFx?: Sprite;
  label?: Text;
  bars?: Graphics;
  samples: Sample[] = [];
  x = 0;
  y = 0;
  a = 0;
  hp = 100;
  sh = 0;
  flags = 0;
  size: number;
  shieldFlash = 0;
  hitFlash = 0;
  flashFx?: Sprite;
  lastHp = 100;
  /** pre-rendered rotation frames, if art exists for this ship/NPC */
  sheet: SpriteSet | null = null;
  accent?: Sprite;

  constructor(public def: EntDef, isMe: boolean) {
    let tex: Texture;
    let size: number;
    if (def.k === EntKind.Player) {
      tex = Tex.ship(def.t, def.f ?? 'nova');
      size = (SHIPS[def.t]?.size ?? 34) * 2.4;
    } else if (def.k === EntKind.Npc) {
      tex = Tex.npc(def.t);
      size = (NPCS[def.t]?.size ?? 30) * 2.4;
    } else if (def.k === EntKind.Escort) {
      tex = Tex.escort(def.f ?? 'nova');
      size = 22 * 2.4;
    } else if (def.k === EntKind.Asteroid) {
      tex = Tex.asteroid(Number(def.t) || 0);
      size = 150 + (Number(def.t) || 0) * 25;
    } else if (def.k === EntKind.Rocket) {
      tex = Tex.rocket(def.t, ROCKETS[def.t]?.color ?? 0xffb04a);
      size = def.t === 'torpedo' ? 84 : def.t === 'swarm' ? 40 : def.t === 'bomblet' ? 32 : 62;
    } else {
      tex = Tex.box(def.t);
      size = 56;
    }
    this.size = size;
    this.x = def.x;
    this.y = def.y;
    this.sheet = def.k === EntKind.Player ? spriteSet('ships', def.t) : def.k === EntKind.Npc ? spriteSet('npcs', def.t) : null;
    this.sprite = new Sprite(this.sheet ? this.sheet.frames[0] : tex);
    this.sprite.anchor.set(0.5);
    this.sprite.width = this.sprite.height = size * (this.sheet?.scale ?? 1);
    if (this.sheet?.accent && def.k === EntKind.Player) {
      this.accent = new Sprite(this.sheet.accent[0]);
      this.accent.anchor.set(0.5);
      this.accent.tint = FACTIONS[def.f ?? 'nova'].color;
      this.accent.width = this.accent.height = this.sprite.width;
    }

    if (def.k === EntKind.Player || def.k === EntKind.Npc || def.k === EntKind.Escort) {
      const color = def.k === EntKind.Player || def.k === EntKind.Escort ? FACTIONS[def.f ?? 'nova'].color : NPCS[def.t]?.color ?? 0xff4444;
      this.engine = new Sprite(Tex.glow());
      this.engine.anchor.set(0.5);
      this.engine.tint = color;
      this.engine.blendMode = 'add';
      this.engine.width = this.engine.height = size * 0.7;
      this.engine.alpha = 0.6;
      this.body.addChild(this.engine);
      this.shieldFx = new Sprite(Tex.ring());
      this.shieldFx.anchor.set(0.5);
      this.shieldFx.tint = 0x66b8ff;
      this.shieldFx.blendMode = 'add';
      this.shieldFx.width = this.shieldFx.height = size * 1.25;
      this.shieldFx.alpha = 0;
      this.root.addChild(this.shieldFx);
      this.flashFx = new Sprite(Tex.glow());
      this.flashFx.anchor.set(0.5);
      this.flashFx.blendMode = 'add';
      this.flashFx.width = this.flashFx.height = size * 1.1;
      this.flashFx.alpha = 0;
      this.root.addChild(this.flashFx);

      const nl = def.k === EntKind.Npc ? npcLabel(def) : def.k === EntKind.Escort ? { text: def.o === state.myId ? 'Escort' : `${def.name} escort`, fill: def.f === state.pilot?.faction ? '#7dff9b' : FACTIONS[def.f ?? 'nova'].css } : null;
      const name = def.k === EntKind.Player ? `[${def.lvl}] ${def.name}${def.title ? `\n«${def.title}»` : ''}` : nl!.text;
      const escortFill = def.k === EntKind.Escort ? nl!.fill : null;
      const fill = isMe ? '#ffffff' : escortFill ?? (def.k === EntKind.Player ? (def.f === state.pilot?.faction ? '#7dff9b' : FACTIONS[def.f ?? 'nova'].css) : nl!.fill);
      if (def.e) {
        const halo = new Sprite(Tex.glow());
        halo.anchor.set(0.5);
        halo.tint = 0xffc83a;
        halo.blendMode = 'add';
        halo.alpha = 0.55;
        halo.width = halo.height = size * 1.9;
        this.body.addChild(halo);
      }
      this.label = new Text({
        text: name,
        style: { fontFamily: 'Rajdhani, system-ui, sans-serif', fontSize: 24, fontWeight: '700', fill, align: 'center', lineHeight: 24, stroke: { color: '#000000', width: 4 } },
      });
      this.label.anchor.set(0.5, 0);
      this.label.scale.set(0.5);
      this.label.y = size * 0.5 + 6;
      this.bars = new Graphics();
      this.bars.y = size * 0.5 + 24;
      this.root.addChild(this.label, this.bars);
    }
    this.body.addChild(this.sprite);
    if (this.accent) this.body.addChild(this.accent);
    this.root.addChildAt(this.body, 0);
  }

  refreshThreat() {
    if (this.def.k !== EntKind.Npc || !this.label) return;
    const nl = npcLabel(this.def);
    this.label.text = nl.text;
    this.label.style.fill = nl.fill;
  }

  push(s: Sample) {
    this.samples.push(s);
    if (this.samples.length > 12) this.samples.shift();
  }

  /** Interpolate between buffered samples at render time `t`. */
  interpolate(t: number) {
    const s = this.samples;
    if (!s.length) return;
    let i = s.length - 1;
    while (i > 0 && s[i - 1].t > t) i--;
    const b = s[i];
    const a = s[i - 1];
    if (!a || t >= b.t) {
      // extrapolate a tiny bit to hide jitter, but never far
      this.x += (b.x - this.x) * 0.35;
      this.y += (b.y - this.y) * 0.35;
      this.a = lerpAngle(this.a, b.a, 0.35);
    } else {
      const k = Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t || 1)));
      this.x = a.x + (b.x - a.x) * k;
      this.y = a.y + (b.y - a.y) * k;
      this.a = lerpAngle(a.a, b.a, k);
    }
    this.hp = b.hp;
    this.sh = b.sh;
    this.flags = b.flags;
  }

  drawBars() {
    if (!this.bars) return;
    const w = 50;
    const g = this.bars;
    g.clear();
    g.rect(-w / 2 - 1, -1, w + 2, 9).fill({ color: 0x000000, alpha: 0.6 });
    g.rect(-w / 2, 0, (w * this.hp) / 100, 3.5).fill(this.hp > 30 ? 0x3cff7a : 0xff4a4a);
    if (this.sh > 0) g.rect(-w / 2, 4.5, (w * this.sh) / 100, 2.5).fill(0x4aa8ff);
  }
}

/** Reusable sprites: avoids allocating/destroying GPU objects every frame (less GC = less heat). */
class SpritePool {
  private free: Sprite[] = [];
  constructor(private parent: Container) {}
  get(tex: Texture): Sprite {
    const s = this.free.pop() ?? this.parent.addChild(new Sprite());
    s.texture = tex;
    s.visible = true;
    s.anchor.set(0.5);
    s.rotation = 0;
    s.alpha = 1;
    s.tint = 0xffffff;
    s.blendMode = 'add';
    s.scale.set(1);
    return s;
  }
  release(s: Sprite) {
    s.visible = false;
    this.free.push(s);
  }
}

const QUALITY = [
  { name: 'high', res: 2, particles: 1 },
  { name: 'medium', res: 1.5, particles: 0.55 },
  { name: 'low', res: 1, particles: 0.25 },
];
const MAX_PARTICLES = 450;

interface Particle {
  s: Sprite;
  vx: number;
  vy: number;
  life: number;
  max: number;
  grow: number;
  startScale: number;
  startAlpha: number;
}

interface Beam {
  glow: Sprite;
  core: Sprite;
  from: number;
  to: number;
  off: number;
  life: number;
  max: number;
  cls: string;
}

interface Rocket {
  s: Sprite;
  from: { x: number; y: number };
  to: number;
  t: number;
}

interface FloatText {
  t: BitmapText;
  life: number;
  vy: number;
}

export class Game {
  app = new Application();
  world = new Container();
  bgFar = new Container();
  layerStatic = new Container();
  layerBoxes = new Container();
  layerShips = new Container();
  layerFx = new Container();
  layerText = new Container();
  layerScreen = new Container();
  pool = new SpritePool(this.layerFx);
  private textPool: BitmapText[] = [];
  quality = 0;
  private fpsSamples: number[] = [];
  private lastQualityChange = 0;
  private visHandler = () => (document.hidden ? this.app.ticker.stop() : this.app.ticker.start());
  arrows: { s: Sprite; used: boolean }[] = [];
  rangeRing!: Graphics;
  stickGfx!: Graphics;
  attackers = new Map<number, number>();
  lastCombatAt = 0;
  private stick: { id: number; ox: number; oy: number; dx: number; dy: number; lastSend: number } | null = null;
  private lastAuto = { t: 0, id: -1 };
  stars: TilingSprite[] = [];
  ents = new Map<number, EntView>();
  particles: Particle[] = [];
  beams: Beam[] = [];
  rockets: Rocket[] = [];
  texts: FloatText[] = [];
  spinners: { s: Sprite; v: number }[] = [];
  selector!: Sprite;
  destMarker!: Sprite;
  camX = 0;
  camY = 0;
  zoom = 1;
  shake = 0;
  serverOffset: number | null = null;
  sectorDef: SectorDef | null = null;
  // own-ship prediction
  me = { x: 0, y: 0, a: 0, destX: 0, destY: 0, init: false };
  private pointer: { id: number; down: boolean; lastSend: number; startX: number; startY: number; moved: boolean } | null = null;
  private lastTap = { id: -1, t: 0 };
  private unsub: (() => void) | null = null;
  private resizeObs?: ResizeObserver;

  constructor(private net: Net) {}

  async mount(el: HTMLElement) {
    await this.app.init({
      resizeTo: el,
      antialias: true,
      background: 0x02030a,
      resolution: Math.min(window.devicePixelRatio || 1, QUALITY[0].res),
      autoDensity: true,
      preference: 'webgl',
      powerPreference: 'high-performance',
    });
    el.appendChild(this.app.canvas);
    this.app.canvas.style.touchAction = 'none';

    for (const [density, seed, alpha] of [
      [260, 1, 0.55],
      [140, 7, 0.8],
      [50, 13, 1],
    ] as const) {
      const ts = new TilingSprite({ texture: Tex.stars(density, seed), width: 100, height: 100 });
      ts.alpha = alpha;
      this.stars.push(ts);
    }
    this.app.stage.addChild(...this.stars, this.bgFar, this.world, this.layerScreen);
    this.rangeRing = new Graphics();
    this.drawRangeRings();
    this.rangeRing.visible = false;
    this.stickGfx = new Graphics();
    this.stickGfx.visible = false;
    this.layerScreen.addChild(this.stickGfx);
    this.world.addChild(this.layerStatic, this.layerBoxes, this.layerShips, this.layerFx, this.layerText);

    this.selector = new Sprite(Tex.selector());
    this.selector.anchor.set(0.5);
    this.selector.visible = false;
    this.selector.blendMode = 'add';
    this.destMarker = new Sprite(Tex.ring());
    this.destMarker.anchor.set(0.5);
    this.destMarker.tint = 0x7de8ff;
    this.destMarker.blendMode = 'add';
    this.destMarker.alpha = 0;
    this.layerBoxes.addChild(this.destMarker, this.rangeRing);
    this.layerShips.addChild(this.selector);

    this.onResize();
    this.resizeObs = new ResizeObserver(() => this.onResize());
    this.resizeObs.observe(el);
    this.bindInput();
    this.unsub = this.net.on((m) => this.onMsg(m));
    this.app.ticker.add((t) => this.frame(t.deltaMS));
    BitmapFont.install({
      name: 'gw-dmg',
      style: { fontFamily: 'Rajdhani, system-ui, sans-serif', fontSize: 48, fontWeight: '800', fill: '#ffffff', stroke: { color: '#000000', width: 7 } },
      chars: [['0', '9'], ',!+'],
      resolution: 1,
    });
    document.addEventListener('visibilitychange', this.visHandler);
    this.applySettings();
    this.unsubSettings = onState('settings', () => this.applySettings());
  }

  private unsubSettings: (() => void) | null = null;

  /** Frame cap + quality level from settings ('auto' adapts at runtime). */
  applySettings() {
    this.app.ticker.maxFPS = settings.batterySaver ? 30 : 60;
    const fixed = settings.quality === 'auto' ? null : ['high', 'medium', 'low'].indexOf(settings.quality);
    if (fixed !== null) this.setQuality(fixed);
    else if (this.isLowEndGuess()) this.setQuality(Math.max(this.quality, 1));
  }

  private isLowEndGuess() {
    const cores = navigator.hardwareConcurrency ?? 8;
    return cores <= 4;
  }

  setQuality(q: number) {
    q = Math.max(0, Math.min(QUALITY.length - 1, q));
    this.quality = q;
    this.lastQualityChange = performance.now();
    this.fpsSamples = [];
    const res = Math.min(window.devicePixelRatio || 1, QUALITY[q].res);
    if (this.app.renderer && this.app.renderer.resolution !== res) this.app.renderer.resize(this.app.screen.width, this.app.screen.height, res);
  }

  /** Auto quality: step down when the device can't hold its frame target. */
  private adaptQuality(dtMs: number) {
    if (settings.quality !== 'auto') return;
    this.fpsSamples.push(1000 / Math.max(1, dtMs));
    if (this.fpsSamples.length < 180) return;
    const avg = this.fpsSamples.reduce((a, b) => a + b, 0) / this.fpsSamples.length;
    this.fpsSamples = [];
    const target = settings.batterySaver ? 30 : 60;
    const since = performance.now() - this.lastQualityChange;
    if (avg < target * 0.82 && since > 6000 && this.quality < QUALITY.length - 1) this.setQuality(this.quality + 1);
  }

  destroy() {
    this.unsubSettings?.();
    document.removeEventListener('visibilitychange', this.visHandler);
    this.unsub?.();
    this.resizeObs?.disconnect();
    this.app.destroy(true, { children: true });
  }

  private onResize() {
    const w = this.app.screen.width;
    const h = this.app.screen.height;
    // keep roughly the same world area visible on every device
    this.zoom = Math.max(Math.min(w, h) / 600, Math.max(w, h) / 1350);
    for (const s of this.stars) {
      s.width = w;
      s.height = h;
    }
  }

  // ---------------------------------------------------------------- sector

  private buildSector(id: string) {
    const def = SECTORS[id];
    this.sectorDef = def;
    this.layerStatic.removeChildren();
    this.bgFar.removeChildren();
    this.spinners = [];
    for (const v of this.ents.values()) v.root.destroy({ children: true });
    this.ents.clear();
    this.selector.visible = false;

    // nebulae on a slow parallax layer
    let seed = id.length * 31;
    const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    for (let i = 0; i < 9; i++) {
      const n = new Sprite(Tex.nebula(def.tint, def.tint2));
      n.anchor.set(0.5);
      n.x = rnd() * def.width * 0.45;
      n.y = rnd() * def.height * 0.45;
      n.width = n.height = 1400 + rnd() * 1600;
      n.rotation = rnd() * 6;
      n.blendMode = 'add';
      n.alpha = 0.9;
      this.bgFar.addChild(n);
    }

    // sector border
    const border = new Graphics();
    border.rect(0, 0, def.width, def.height).stroke({ color: 0x3a6aff, alpha: 0.35, width: 6 });
    for (let x = 0; x <= def.width; x += 500) border.moveTo(x, 0).lineTo(x, def.height);
    for (let y = 0; y <= def.height; y += 500) border.moveTo(0, y).lineTo(def.width, y);
    border.stroke({ color: 0x4a6aaa, alpha: 0.06, width: 2 });
    // radiation zone beyond the edge: red haze + hazard stripes
    const rad = new Graphics();
    const Z = BORDER_ZONE;
    const W = def.width;
    const H = def.height;
    for (const [x, y, w, h] of [
      [-Z, -Z, W + 2 * Z, Z],
      [-Z, H, W + 2 * Z, Z],
      [-Z, 0, Z, H],
      [W, 0, Z, H],
    ])
      rad.rect(x, y, w, h).fill({ color: 0xff2a3a, alpha: 0.1 });
    for (let t = -Z; t < W + Z; t += 160) {
      rad.moveTo(t, -Z).lineTo(t + 80, 0);
      rad.moveTo(t, H + Z).lineTo(t + 80, H);
    }
    for (let t = 0; t < H; t += 160) {
      rad.moveTo(-Z, t).lineTo(0, t + 80);
      rad.moveTo(W + Z, t).lineTo(W, t + 80);
    }
    rad.stroke({ color: 0xff3a4a, alpha: 0.22, width: 10 });
    rad.rect(0, 0, W, H).stroke({ color: 0xff3a4a, alpha: 0.7, width: 8 });
    this.layerStatic.addChild(rad, border);

    if (def.base && def.owner) {
      const safe = new Graphics();
      safe.circle(def.base.x, def.base.y, SAFE_ZONE_RADIUS).fill({ color: FACTIONS[def.owner].color, alpha: 0.035 }).stroke({ color: FACTIONS[def.owner].color, alpha: 0.25, width: 3 });
      const glow = new Sprite(Tex.glow());
      glow.anchor.set(0.5);
      glow.position.set(def.base.x, def.base.y);
      glow.width = glow.height = 900;
      glow.tint = FACTIONS[def.owner].color;
      glow.alpha = 0.35;
      glow.blendMode = 'add';
      const ring = new Sprite(Tex.stationRing(def.owner));
      ring.anchor.set(0.5);
      ring.position.set(def.base.x, def.base.y);
      ring.width = ring.height = 520;
      const hub = new Sprite(Tex.stationHub(def.owner));
      hub.anchor.set(0.5);
      hub.position.set(def.base.x, def.base.y);
      hub.width = hub.height = 220;
      const label = this.makeLabel(`${FACTIONS[def.owner].name} Station`, FACTIONS[def.owner].css, 34);
      label.position.set(def.base.x, def.base.y + 290);
      this.layerStatic.addChild(safe, glow, ring, hub, label);
      this.spinners.push({ s: ring, v: 0.05 }, { s: hub, v: -0.12 });
    }
    for (const p of def.portals) {
      const glow = new Sprite(Tex.glow());
      glow.anchor.set(0.5);
      glow.position.set(p.x, p.y);
      glow.width = glow.height = PORTAL_RADIUS * 3;
      glow.tint = 0x3a8bff;
      glow.alpha = 0.5;
      glow.blendMode = 'add';
      const a = new Sprite(Tex.portal());
      a.anchor.set(0.5);
      a.position.set(p.x, p.y);
      a.width = a.height = PORTAL_RADIUS * 1.6;
      a.blendMode = 'add';
      const b = new Sprite(Tex.portal());
      b.anchor.set(0.5);
      b.position.set(p.x, p.y);
      b.width = b.height = PORTAL_RADIUS * 1.2;
      b.blendMode = 'add';
      const label = this.makeLabel(`⇢ ${SECTORS[p.to].name}`, '#9fdcff', 30);
      label.position.set(p.x, p.y + PORTAL_RADIUS * 0.85);
      this.layerStatic.addChild(glow, a, b, label);
      this.spinners.push({ s: a, v: 0.6 }, { s: b, v: -1.1 });
    }
  }

  private makeLabel(text: string, fill: string, size: number) {
    const t = new Text({ text, style: { fontFamily: 'Rajdhani, system-ui, sans-serif', fontSize: size, fontWeight: '700', fill, stroke: { color: '#000', width: 5 }, letterSpacing: 2 } });
    t.anchor.set(0.5, 0);
    return t;
  }

  // ---------------------------------------------------------------- network

  private onMsg(m: ServerMsg) {
    switch (m.t) {
      case 'welcome':
        state.devTools = !!m.devTools;
        state.myId = m.you;
        state.pilot = m.pilot;
        state.sector = m.sector;
        state.dead = false;
        this.me.init = false;
        this.buildSector(m.sector.id);
        emit('pilot');
        emit('sector');
        emit('dead');
        break;
      case 'sector':
        state.sector = m.sector;
        state.dead = false;
        this.buildSector(m.sector.id);
        this.me = { x: m.x, y: m.y, a: this.me.a, destX: m.x, destY: m.y, init: true };
        this.camX = m.x;
        this.camY = m.y;
        this.warpFlash();
        sfx('jump');
        emit('sector');
        emit('dead');
        break;
      case 'pilot':
        state.pilot = m.pilot;
        for (const v of this.ents.values()) v.refreshThreat();
        this.drawRangeRings();
        emit('pilot');
        break;
      case 'loot':
        this.lootBurst(m.x, m.y, m.credits, m.aether);
        break;
      case 'dead':
        state.dead = m.by;
        state.recap = m.recap;
        haptic('heavy');
        emit('dead');
        break;
      case 'snap':
        this.onSnap(m);
        break;
    }
  }

  private onSnap(m: Extract<ServerMsg, { t: 'snap' }>) {
    const local = performance.now();
    const est = m.time - local;
    if (this.serverOffset === null || est > this.serverOffset) this.serverOffset = est;
    else this.serverOffset += (est - this.serverOffset) * 0.05;

    if (m.g) for (const id of m.g) this.removeEnt(id);
    if (m.n)
      for (const d of m.n) {
        if (this.ents.has(d.i)) this.removeEnt(d.i);
        const v = new EntView(d, d.i === state.myId);
        this.ents.set(d.i, v);
        (d.k === EntKind.Box ? this.layerBoxes : this.layerShips).addChild(v.root);
      }
    for (const [id, x, y, a, hp, sh, flags] of m.e) {
      const v = this.ents.get(id);
      if (!v) continue;
      v.push({ t: m.time, x, y, a: a / 100, hp, sh, flags });
      if (id === state.myId) this.reconcile(x, y);
    }
    const prevHp = state.me?.hp ?? 0;
    state.me = m.me;
    if (m.me.hp < prevHp - 1) {
      this.shake = Math.min(14, this.shake + 4);
      this.lastCombatAt = performance.now();
    }
    if (m.me.attacking) this.lastCombatAt = performance.now();
    if (m.fx) for (const f of m.fx) this.playFx(f);
    emit('me');
  }

  private removeEnt(id: number) {
    const v = this.ents.get(id);
    if (!v) return;
    v.root.destroy({ children: true });
    this.ents.delete(id);
  }

  private reconcile(sx: number, sy: number) {
    const me = this.me;
    if (!me.init) {
      me.x = me.destX = sx;
      me.y = me.destY = sy;
      this.camX = sx;
      this.camY = sy;
      me.init = true;
      return;
    }
    const ex = sx - me.x;
    const ey = sy - me.y;
    const err = Math.hypot(ex, ey);
    const moving = Math.hypot(me.destX - me.x, me.destY - me.y) > 2;
    if (err > 260) {
      me.x = sx;
      me.y = sy;
    } else if (!moving) {
      me.x += ex * 0.25;
      me.y += ey * 0.25;
    } else if (err > (state.me?.speed ?? 300) * 0.35) {
      me.x += ex * 0.08;
      me.y += ey * 0.08;
    }
  }

  // ---------------------------------------------------------------- input

  private screenToWorld(sx: number, sy: number) {
    const w = this.app.screen.width;
    const h = this.app.screen.height;
    return { x: (sx - w / 2) / this.zoom + this.camX, y: (sy - h / 2) / this.zoom + this.camY };
  }

  private pick(wx: number, wy: number): EntView | null {
    let best: EntView | null = null;
    let bestD = Infinity;
    for (const v of this.ents.values()) {
      if (v.def.k === EntKind.Box || v.def.k === EntKind.Rocket || v.def.i === state.myId || (v.def.k === EntKind.Escort && v.def.o === state.myId)) continue;
      const r = Math.max(60, v.size * 0.6) + 24 / this.zoom;
      const d = Math.hypot(v.x - wx, v.y - wy);
      if (d < r && d < bestD) {
        best = v;
        bestD = d;
      }
    }
    return best;
  }

  moveTo(x: number, y: number, marker = true) {
    if (state.dead || !this.sectorDef) return;
    const def = this.sectorDef;
    this.me.destX = Math.max(-BORDER_ZONE + 30, Math.min(def.width + BORDER_ZONE - 30, x));
    this.me.destY = Math.max(-BORDER_ZONE + 30, Math.min(def.height + BORDER_ZONE - 30, y));
    this.net.send({ t: 'move', x: Math.round(this.me.destX), y: Math.round(this.me.destY) });
    if (marker) {
      this.destMarker.position.set(this.me.destX, this.me.destY);
      this.destMarker.alpha = 0.9;
      this.destMarker.width = this.destMarker.height = 70;
    }
  }

  private bindInput() {
    const c = this.app.canvas;
    c.addEventListener('pointerdown', (e) => {
      if (this.pointer?.down) return;
      c.setPointerCapture(e.pointerId);
      const r = c.getBoundingClientRect();
      const wp = this.screenToWorld(e.clientX - r.left, e.clientY - r.top);
      const hit = this.pick(wp.x, wp.y);
      if (hit) {
        const now = performance.now();
        const hostile = !(hit.def.k === EntKind.Player && hit.def.f === state.pilot?.faction);
        this.net.send({ t: 'target', id: hit.def.i, attack: settings.tapAttack && hostile });
        if (this.lastTap.id === hit.def.i && now - this.lastTap.t < 350) this.net.send({ t: 'attack', on: true });
        this.lastTap = { id: hit.def.i, t: now };
        haptic('light');
        sfx('lock');
        this.pointer = null;
        return;
      }
      const sx = e.clientX - r.left;
      const sy = e.clientY - r.top;
      const stickSide = settings.leftHanded ? sx > this.app.screen.width * 0.5 : sx < this.app.screen.width * 0.5;
      if (settings.joystick && stickSide && !this.stick) {
        this.stick = { id: e.pointerId, ox: sx, oy: sy, dx: 0, dy: 0, lastSend: 0 };
        this.pointer = null;
        return;
      }
      this.pointer = { id: e.pointerId, down: true, lastSend: performance.now(), startX: e.clientX, startY: e.clientY, moved: false };
      this.moveTo(wp.x, wp.y);
    });
    c.addEventListener('pointermove', (e) => {
      if (this.stick && this.stick.id === e.pointerId) {
        const r = c.getBoundingClientRect();
        let dx = e.clientX - r.left - this.stick.ox;
        let dy = e.clientY - r.top - this.stick.oy;
        const len = Math.hypot(dx, dy);
        const max = 60;
        if (len > max) {
          dx = (dx / len) * max;
          dy = (dy / len) * max;
        }
        this.stick.dx = dx / max;
        this.stick.dy = dy / max;
        return;
      }
      const p = this.pointer;
      if (!p?.down || p.id !== e.pointerId) return;
      if (Math.hypot(e.clientX - p.startX, e.clientY - p.startY) > 8) p.moved = true;
      const now = performance.now();
      if (now - p.lastSend < 90) return;
      p.lastSend = now;
      const r = c.getBoundingClientRect();
      const wp = this.screenToWorld(e.clientX - r.left, e.clientY - r.top);
      this.moveTo(wp.x, wp.y, false);
    });
    const up = (e: PointerEvent) => {
      if (this.pointer?.id === e.pointerId) this.pointer = null;
      if (this.stick?.id === e.pointerId) {
        // stop where we are
        if (Math.hypot(this.stick.dx, this.stick.dy) > 0.2) this.moveTo(this.me.x + Math.cos(this.me.a) * 30, this.me.y + Math.sin(this.me.a) * 30, false);
        this.stick = null;
      }
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);

    window.addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.code === 'Space') this.net.send({ t: 'attack', on: !state.me?.attacking });
      if (e.key === 't' || e.key === 'Tab') {
        e.preventDefault();
        this.autoTarget();
      }
      if (e.key === '1') this.net.send({ t: 'ability', a: 'rocket' });
      if (e.key === '2') this.net.send({ t: 'ability', a: 'boost' });
      if (e.key === 'j') this.net.send({ t: 'jump' });
    });
  }

  // ---------------------------------------------------------------- fx

  private pos(id: number) {
    if (id === state.myId) return this.me;
    return this.ents.get(id);
  }

  private particle(tex: Texture, x: number, y: number, o: { vx?: number; vy?: number; life?: number; size?: number; tint?: number; grow?: number; alpha?: number; optional?: boolean }) {
    if (o.optional && (Math.random() > QUALITY[this.quality].particles || this.particles.length > MAX_PARTICLES)) return;
    if (this.particles.length > MAX_PARTICLES * 1.3) return;
    const s = this.pool.get(tex);
    s.position.set(x, y);
    s.tint = o.tint ?? 0xffffff;
    const size = o.size ?? 20;
    s.width = s.height = size;
    s.alpha = o.alpha ?? 1;
    this.particles.push({ s, vx: o.vx ?? 0, vy: o.vy ?? 0, life: o.life ?? 500, max: o.life ?? 500, grow: o.grow ?? 0, startScale: s.scale.x, startAlpha: s.alpha });
  }

  private explosion(x: number, y: number, big: boolean) {
    const glow = Tex.glow();
    const n = big ? 46 : 22;
    this.particle(glow, x, y, { size: big ? 520 : 260, life: 380, tint: 0xfff2c8, grow: 0.6 });
    this.particle(Tex.ring(), x, y, { size: 60, life: big ? 700 : 450, tint: 0xffa040, grow: big ? 9 : 5 });
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (big ? 260 : 160) * (0.3 + Math.random());
      this.particle(glow, x, y, {
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: 14 + Math.random() * (big ? 46 : 26),
        life: 500 + Math.random() * 700,
        tint: Math.random() < 0.5 ? 0xff7a2a : 0xffd27a,
        grow: -0.6,
        optional: true,
      });
    }
    const d = Math.hypot(x - this.me.x, y - this.me.y);
    if (d < 900) {
      this.shake = Math.min(20, this.shake + (big ? 14 : 6) * (1 - d / 900));
      haptic(big ? 'heavy' : 'medium');
    }
  }

  private floatText(x: number, y: number, text: string, color: string, size = 30) {
    let t = this.textPool.pop();
    if (!t) {
      t = new BitmapText({ text, style: { fontFamily: 'gw-dmg', fontSize: 48 } });
      t.anchor.set(0.5);
      this.layerText.addChild(t);
    }
    t.text = text;
    t.tint = color;
    t.visible = true;
    t.alpha = 1;
    // constant on-screen size regardless of camera zoom, so numbers stay readable on phones
    t.scale.set((size / 48) * (0.75 / this.zoom));
    t.position.set(x + (Math.random() - 0.5) * 30, y - 30);
    this.texts.push({ t, life: 1100, vy: -90 / this.zoom });
  }

  private warpFlash() {
    this.particle(Tex.glow(), this.me.x, this.me.y, { size: 900, life: 600, tint: 0x8fd8ff, grow: -0.5 });
    this.particle(Tex.ring(), this.me.x, this.me.y, { size: 400, life: 600, tint: 0x8fd8ff, grow: -0.9 });
  }

  private playFx(f: Fx) {
    switch (f.k) {
      case 'laser': {
        const from = this.pos(f.a);
        const to = this.pos(f.b);
        if (!from || !to) return;
        const shooter = this.ents.get(f.a);
        const isNpc = shooter?.def.k === EntKind.Npc;
        const ammoColor = isNpc ? (NPCS[shooter!.def.t]?.color ?? 0xff4040) : AMMO[f.ammo].color;
        const classes = f.w?.length ? f.w : ['pulse'];
        const mine = f.a === state.myId;
        const vol = mine ? 1 : this.near(from.x, from.y) * 0.6;
        classes.forEach((cls, ci) => {
          const off = (ci - (classes.length - 1) / 2) * 14;
          if (cls === 'gatling') {
            // tracer rounds that visibly travel to the target
            const ang = Math.atan2(to.y - from.y, to.x - from.x);
            const d = Math.hypot(to.x - from.x, to.y - from.y);
            for (let k = 0; k < 6; k++) {
              const sp = 1800;
              this.particle(Tex.glow(), from.x - Math.sin(ang) * off, from.y + Math.cos(ang) * off, {
                vx: Math.cos(ang) * sp + (Math.random() - 0.5) * 80,
                vy: Math.sin(ang) * sp + (Math.random() - 0.5) * 80,
                size: 16,
                life: Math.min(500, (d / sp) * 1000) + k * 25,
                tint: 0xffd27a,
              });
            }
            if (vol > 0) sfx('gatling', vol);
          } else {
            const life = cls === 'beam' ? 650 : cls === 'rail' ? 320 : 260;
            const color = cls === 'rail' ? 0xd8f4ff : cls === 'beam' ? (isNpc ? ammoColor : 0x5ab8ff) : ammoColor;
            const n = cls === 'pulse' ? Math.min(3, Math.max(1, Math.ceil(f.n / 2))) : 1;
            for (let k = 0; k < n; k++) {
              const glow = this.pool.get(Tex.beam());
              glow.anchor.set(0, 0.5);
              glow.tint = color;
              const core = this.pool.get(Tex.beam());
              core.anchor.set(0, 0.5);
              this.beams.push({ glow, core, from: f.a, to: f.b, off: off + (k - (n - 1) / 2) * 12, life, max: life, cls });
            }
            if (vol > 0) sfx(cls === 'rail' ? 'rail' : cls === 'beam' ? 'beam' : f.ammo === 'x3' ? 'laser3' : f.ammo === 'x2' ? 'laser2' : isNpc ? 'npcLaser' : 'laser1', vol);
          }
        });
        // muzzle flash at the shooter, impact sparks at the target
        this.particle(Tex.glow(), from.x, from.y, { size: 70, life: 140, tint: ammoColor });
        for (let k = 0; k < 6; k++) {
          const a = Math.random() * Math.PI * 2;
          this.particle(Tex.glow(), to.x, to.y, { vx: Math.cos(a) * 220, vy: Math.sin(a) * 220, size: 12, life: 260, tint: 0xfff2c8, grow: -0.7, optional: true });
        }
        if (mine) haptic('light');
        if (f.b === state.myId) this.attackers.set(f.a, performance.now());
        break;
      }
      case 'blast': {
        this.rocketBlast(f.x, f.y, f.radius, f.color ?? 0xffa040, !!f.big);
        break;
      }
      case 'fizzle':
        this.particle(Tex.glow(), f.x, f.y, { size: 60, life: 500, tint: 0x9098a8, grow: 1.2, alpha: 0.5 });
        break;
      case 'module': {
        const v = this.pos(f.id);
        if (!v) return;
        const mine = f.id === state.myId;
        if (f.m === 'shieldBoost') {
          this.particle(Tex.ring(), v.x, v.y, { size: 80, life: 600, tint: 0x4aa8ff, grow: 3 });
          this.particle(Tex.glow(), v.x, v.y, { size: 220, life: 500, tint: 0x4aa8ff, grow: 0.4, alpha: 0.6 });
          if (mine) sfx('shieldUp');
        } else if (f.m === 'repair') {
          for (let k = 0; k < 16; k++) {
            const a = (k / 16) * Math.PI * 2;
            this.particle(Tex.glow(), v.x + Math.cos(a) * 50, v.y + Math.sin(a) * 50, { vx: 0, vy: -60, size: 18, life: 900, tint: 0x5dff9a, grow: -0.5 });
          }
          if (mine) sfx('repair');
        } else if (f.m === 'flare') {
          for (let k = 0; k < 10; k++) {
            const a = Math.random() * Math.PI * 2;
            this.particle(Tex.glow(), v.x, v.y, { vx: Math.cos(a) * 320, vy: Math.sin(a) * 320, size: 34, life: 1100, tint: 0xfff0a0, grow: -0.4 });
          }
          if (this.near(v.x, v.y) > 0) sfx('flare', this.near(v.x, v.y));
        }
        break;
      }
      case 'rocket':
        break;
      case 'mine': {
        const from = this.pos(f.a);
        const to = this.pos(f.b);
        if (!from || !to) return;
        const glow = this.pool.get(Tex.beam());
        glow.anchor.set(0, 0.5);
        glow.tint = 0x5ff2d0;
        const core = this.pool.get(Tex.beam());
        core.anchor.set(0, 0.5);
        this.beams.push({ glow, core, from: f.a, to: f.b, off: 0, life: 900, max: 900, cls: 'beam' });
        for (let k = 0; k < 6; k++) {
          const a = Math.random() * Math.PI * 2;
          this.particle(Tex.glow(), to.x + Math.cos(a) * 40, to.y + Math.sin(a) * 40, { vx: (from.x - to.x) * 0.9, vy: (from.y - to.y) * 0.9, size: 14, life: 900, tint: 0x7dffe0, grow: -0.6 });
        }
        if (f.a === state.myId) sfx('beam', 0.5);
        break;
      }
      case 'intercept': {
        // point defense: a quick tracer from the ship to the rocket, then a small pop
        const from = this.pos(f.a);
        if (from) {
          const ang = Math.atan2(f.y - from.y, f.x - from.x);
          const d = Math.hypot(f.x - from.x, f.y - from.y);
          for (let k = 0; k < 4; k++)
            this.particle(Tex.glow(), from.x, from.y, { vx: Math.cos(ang) * d * 6, vy: Math.sin(ang) * d * 6, size: 12, life: 160, tint: 0xbff4ff });
        }
        this.particle(Tex.glow(), f.x, f.y, { size: 110, life: 260, tint: 0xd8f4ff, grow: 0.4 });
        this.particle(Tex.ring(), f.x, f.y, { size: 30, life: 300, tint: 0x9fdcff, grow: 2.5 });
        const vol = this.near(f.x, f.y);
        if (vol > 0) sfx('pd', vol);
        break;
      }
      case 'hit': {
        const v = this.pos(f.id);
        if (!v) return;
        const ev = this.ents.get(f.id);
        const shieldPart = f.s ?? 0;
        const hullPart = f.dmg - shieldPart;
        if (ev && shieldPart > 0) ev.shieldFlash = 1;
        if (ev) ev.hitFlash = 1;
        const mine = f.id === state.myId;
        const big = f.r ? 1.5 : 1;
        const bang = f.crit ? '!' : '';
        if (hullPart > 0) this.floatText(v.x, v.y, Math.round(hullPart).toLocaleString('en-US') + bang, mine ? '#ff4a4a' : f.r ? '#ffb347' : f.crit ? '#ff9a2a' : '#fff3a0', (f.crit ? 44 : 32) * big);
        if (shieldPart > 0) this.floatText(v.x + 34, v.y - 14, Math.round(shieldPart).toLocaleString('en-US') + bang, mine ? '#8ac8ff' : '#6ad2ff', (f.crit ? 38 : 28) * big);
        if (f.crit) this.particle(Tex.ring(), v.x, v.y, { size: 40, life: 260, tint: 0xffa83a, grow: 3 });
        if (mine) {
          haptic('medium');
          sfx('hurt');
          if (f.r) this.shake = Math.min(20, this.shake + 8);
        } else if (!f.r && this.near(v.x, v.y) > 0) sfx(f.crit ? 'crit' : shieldPart > hullPart ? 'shieldHit' : 'hit', this.near(v.x, v.y));
        break;
      }
      case 'boom': {
        this.explosion(f.x, f.y, !!f.big);
        const vol = this.near(f.x, f.y);
        if (vol > 0) sfx(f.big ? 'bigBoom' : 'boom', vol);
        break;
      }
      case 'pickup':
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          this.particle(Tex.glow(), f.x, f.y, { vx: Math.cos(a) * 140, vy: Math.sin(a) * 140, size: 18, life: 450, tint: 0xfff07a, grow: -0.8 });
        }
        haptic('light');
        if (this.near(f.x, f.y) > 0.8) sfx('pickup');
        break;
    }
  }

  /** Rocket explosion: bigger and brighter than a laser hit, sized to the blast radius. */
  private rocketBlast(x: number, y: number, radius: number, color: number, big: boolean) {
    const glow = Tex.glow();
    this.particle(glow, x, y, { size: radius * 3.2, life: 320, tint: 0xfff6dc, grow: 0.3 });
    this.particle(glow, x, y, { size: radius * 2.2, life: 650, tint: color, grow: 0.5, alpha: 0.9 });
    this.particle(Tex.ring(), x, y, { size: 40, life: 520, tint: color, grow: (radius * 2.4) / 40 });
    const n = big ? 40 : 24;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = radius * (1.5 + Math.random() * 2.5);
      this.particle(glow, x, y, { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, size: 14 + Math.random() * 26, life: 450 + Math.random() * 600, tint: Math.random() < 0.5 ? color : 0xffd27a, grow: -0.6, optional: i > 10 });
    }
    for (let i = 0; i < 6; i++) this.particle(glow, x + (Math.random() - 0.5) * radius, y + (Math.random() - 0.5) * radius, { size: radius * 1.2, life: 1400, tint: 0x6a6f7a, grow: 0.9, alpha: 0.3, optional: true });
    const d = Math.hypot(x - this.me.x, y - this.me.y);
    if (d < 1100) {
      this.shake = Math.min(22, this.shake + (big ? 12 : 6) * (1 - d / 1100));
      sfx(big ? 'bigBoom' : 'boom', Math.max(0.3, 1 - d / 1100));
      haptic(big ? 'heavy' : 'medium');
    }
  }

  /** Optimal + max range of the equipped guns. */
  myRange() {
    const p = state.pilot;
    if (!p) return { optimal: LASER_RANGE, max: LASER_RANGE };
    const st = shipStats(p.ship, p.loadout, p.skills);
    return { optimal: st.optimal, max: st.maxRange };
  }

  private drawRangeRings() {
    if (!this.rangeRing) return;
    const { optimal, max } = this.myRange();
    const g = this.rangeRing;
    g.clear();
    g.circle(0, 0, max).stroke({ color: 0xffffff, alpha: 0.18, width: 3 });
    if (optimal < max - 20) g.circle(0, 0, optimal).stroke({ color: 0xffffff, alpha: 0.35, width: 3 });
  }

  /** 0..1 volume falloff by distance from our ship. */
  private near(x: number, y: number) {
    const d = Math.hypot(x - this.me.x, y - this.me.y);
    return d > 1600 ? 0 : 1 - d / 1600;
  }

  /** Credits/aether particles that fly from the kill into our ship. */
  private lootBurst(x: number, y: number, credits: number, aether: number) {
    const n = Math.min(14, 4 + Math.floor(credits / 500));
    const na = Math.min(8, aether > 0 ? 2 + Math.floor(aether / 5) : 0);
    const spawn = (tint: number, i: number) => {
      const s = this.pool.get(Tex.glow());
      s.tint = tint;
      s.width = s.height = 26;
      s.position.set(x, y);
      const a = Math.random() * Math.PI * 2;
      const sp = 120 + Math.random() * 160;
      this.coins.push({ s, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: -i * 0.03 });
    };
    for (let i = 0; i < n; i++) spawn(0xffd34a, i);
    for (let i = 0; i < na; i++) spawn(0xc06bff, n + i);
  }
  coins: { s: Sprite; vx: number; vy: number; t: number }[] = [];

  // ---------------------------------------------------------------- helpers for the HUD

  hostiles(): EntView[] {
    const out: EntView[] = [];
    for (const v of this.ents.values()) {
      if (v.def.i === state.myId || v.def.k === EntKind.Box || v.def.k === EntKind.Rocket || v.def.k === EntKind.Asteroid) continue;
      if ((v.def.k === EntKind.Player || v.def.k === EntKind.Escort) && v.def.f === state.pilot?.faction) continue;
      out.push(v);
    }
    return out.sort((a, b) => Math.hypot(a.x - this.me.x, a.y - this.me.y) - Math.hypot(b.x - this.me.x, b.y - this.me.y));
  }

  /** Lock the nearest hostile; tapping again quickly cycles to the next one. */
  autoTarget() {
    const near = this.hostiles().filter((v) => Math.hypot(v.x - this.me.x, v.y - this.me.y) < 1600);
    // priority: whoever is shooting us, then targets we can handle, deadly ones last
    const now0 = performance.now();
    const rank = (v: EntView) => {
      if (now0 - (this.attackers.get(v.def.i) ?? 0) < 4000) return 0;
      if (v.def.k === EntKind.Npc && threat(v.def.t, !!v.def.e).skull) return 2;
      return 1;
    };
    const list = near.map((v, i) => ({ v, r: rank(v) * 1000 + i })).sort((a, b) => a.r - b.r).map((x) => x.v);
    if (!list.length) {
      sfx('error');
      return false;
    }
    const now = performance.now();
    let pick = list[0];
    const cur = state.me?.target;
    if (cur != null && now - this.lastAuto.t < 4000) {
      const i = list.findIndex((v) => v.def.i === cur);
      if (i >= 0) pick = list[(i + 1) % list.length];
    }
    this.lastAuto = { t: now, id: pick.def.i };
    this.net.send({ t: 'target', id: pick.def.i, attack: settings.tapAttack });
    sfx('lock');
    haptic('light');
    return true;
  }

  /** Autopilot to base (or the portal home) / nearest portal. */
  navTo(kind: 'home' | 'portal') {
    const def = this.sectorDef;
    if (!def) return;
    if (kind === 'home' && def.base) return this.moveTo(def.base.x, def.base.y);
    const home = state.pilot ? FACTIONS[state.pilot.faction].homeSector : '';
    const portals = kind === 'home' ? def.portals.filter((p) => p.to === home) : def.portals;
    const p = (portals.length ? portals : def.portals).slice().sort((a, b) => Math.hypot(a.x - this.me.x, a.y - this.me.y) - Math.hypot(b.x - this.me.x, b.y - this.me.y))[0];
    if (p) this.moveTo(p.x, p.y);
  }

  /** World point the tutorial wants the player to look at. */
  tutorialTarget(): { x: number; y: number } | null {
    const step = state.pilot?.tutorial ?? -1;
    const def = this.sectorDef;
    if (step < 0 || !def) return null;
    if (step === 0 && def.base) {
      const a = Math.atan2(def.height / 2 - def.base.y, def.width / 2 - def.base.x);
      return { x: def.base.x + Math.cos(a) * 1000, y: def.base.y + Math.sin(a) * 1000 };
    }
    const want = step === 1 ? EntKind.Box : step === 2 || step === 3 ? EntKind.Npc : -1;
    if (want < 0) return null;
    let best: EntView | null = null;
    let bd = Infinity;
    for (const v of this.ents.values()) {
      if (v.def.k !== want) continue;
      if (want === EntKind.Npc && v.def.t !== 'mite' && v.def.t !== 'skarn') continue;
      const d = Math.hypot(v.x - this.me.x, v.y - this.me.y);
      if (d < bd) {
        bd = d;
        best = v;
      }
    }
    return best ? { x: best.x, y: best.y } : null;
  }

  // ---------------------------------------------------------------- frame

  private frame(dtMs: number) {
    this.adaptQuality(dtMs);
    const dt = Math.min(0.05, dtMs / 1000);
    const renderT = performance.now() + (this.serverOffset ?? 0) - INTERP_DELAY;

    // own ship prediction
    const me = this.me;
    const meView = this.ents.get(state.myId);
    if (me.init && meView && !state.dead) {
      const jumping = (meView.flags & FLAG_JUMPING) !== 0;
      const dx = me.destX - me.x;
      const dy = me.destY - me.y;
      const d = Math.hypot(dx, dy);
      const step = (state.me?.speed ?? 300) * dt;
      if (!jumping && d > 1) {
        if (d <= step) {
          me.x = me.destX;
          me.y = me.destY;
        } else {
          me.x += (dx / d) * step;
          me.y += (dy / d) * step;
        }
      }
      const tgt = state.me?.attacking && state.me.target !== null ? this.ents.get(state.me.target) : undefined;
      const want = tgt ? Math.atan2(tgt.y - me.y, tgt.x - me.x) : d > 4 ? Math.atan2(dy, dx) : me.a;
      me.a = lerpAngle(me.a, want, Math.min(1, dt * 12));
    }

    for (const v of this.ents.values()) {
      if (v.def.i === state.myId) {
        v.interpolate(renderT); // keep hp/flags fresh
        v.x = me.x;
        v.y = me.y;
        v.a = me.a;
      } else v.interpolate(renderT);
      v.root.position.set(v.x, v.y);
      if (v.def.k === EntKind.Rocket) {
        v.body.rotation = v.a;
        const col = ROCKETS[v.def.t]?.color ?? 0xffb04a;
        const tx = v.x - Math.cos(v.a) * v.size * 0.3;
        const ty = v.y - Math.sin(v.a) * v.size * 0.3;
        this.particle(Tex.glow(), tx, ty, { size: 30, life: 380, tint: col, grow: -0.6, alpha: 0.85 });
        this.particle(Tex.glow(), tx, ty, { size: 40, life: 900, tint: 0x8890a0, grow: 0.8, alpha: 0.25, optional: true });
        continue;
      }
      if (v.def.k === EntKind.Asteroid) {
        v.sprite.rotation += dt * 0.06 * ((v.def.i % 2) * 2 - 1);
        v.sprite.alpha = 0.55 + 0.45 * (v.hp / 100);
        continue;
      }
      if (v.def.k === EntKind.Box) {
        v.sprite.rotation += dt * 1.5;
        v.sprite.scale.set((v.size / 96) * (1 + Math.sin(performance.now() / 250 + v.def.i) * 0.08));
        continue;
      }
      if (v.sheet) {
        // pre-rendered art: pick the frame for this heading instead of rotating the sprite
        const fi = frameFor(v.sheet, v.a);
        v.sprite.texture = v.sheet.frames[fi];
        if (v.accent && v.sheet.accent) v.accent.texture = v.sheet.accent[fi];
        v.body.rotation = 0;
      } else v.body.rotation = v.a;
      if (v.label) {
        const ls = 0.5 / this.zoom;
        v.label.scale.set(ls);
        v.label.y = v.size * 0.5 + 4 / this.zoom;
        v.bars!.scale.set(Math.min(2, 0.9 / this.zoom));
        v.bars!.y = v.label.y + 15 / this.zoom;
      }
      const moving = v.samples.length > 1 && Math.hypot(v.samples[v.samples.length - 1].x - v.samples[v.samples.length - 2].x, v.samples[v.samples.length - 1].y - v.samples[v.samples.length - 2].y) > 1;
      const isMoving = v.def.i === state.myId ? Math.hypot(me.destX - me.x, me.destY - me.y) > 2 : moving;
      const boost = (v.flags & FLAG_BOOST) !== 0;
      if (v.engine) {
        if (v.sheet) {
          v.engine.position.set(-Math.cos(v.a) * v.size * 0.38, -Math.sin(v.a) * v.size * 0.38);
          v.engine.rotation = v.a;
        } else v.engine.x = -v.size * 0.38;
        v.engine.alpha = isMoving ? (boost ? 1 : 0.75) : 0.3;
        v.engine.scale.x = v.engine.scale.y * (boost ? 2.2 : isMoving ? 1.4 : 1);
      }
      if (isMoving && Math.random() < (boost ? 1 : 0.55)) {
        const bx = v.x - Math.cos(v.a) * v.size * 0.42;
        const by = v.y - Math.sin(v.a) * v.size * 0.42;
        const col = v.def.k === EntKind.Player ? FACTIONS[v.def.f ?? 'nova'].color : NPCS[v.def.t]?.color ?? 0xffffff;
        this.particle(Tex.glow(), bx, by, { size: boost ? 34 : 22, life: boost ? 500 : 340, tint: col, grow: -0.7, alpha: 0.7, optional: true });
      }
      if (v.shieldFx) {
        v.shieldFlash = Math.max(0, v.shieldFlash - dt * 4);
        v.shieldFx.alpha = v.shieldFlash * 0.9;
        v.shieldFx.scale.set((v.size * 1.25) / 256 * (1 + (1 - v.shieldFlash) * 0.15));
      }
      if (v.flashFx) {
        v.hitFlash = Math.max(0, v.hitFlash - dt * 7);
        v.flashFx.alpha = v.hitFlash * 0.55;
      }
      v.root.alpha =
        (v.flags & FLAG_JUMPING) !== 0
          ? 0.5 + Math.sin(performance.now() / 50) * 0.3
          : (v.flags & FLAG_CLOAK) !== 0
            ? 0.28 + Math.sin(performance.now() / 180) * 0.08
            : 1;
      if (v.hp !== v.lastHp || v.bars?.width === 0) {
        v.drawBars();
        v.lastHp = v.hp;
      } else if (v.shieldFlash > 0) v.drawBars();
      void FLAG_ATTACKING;
    }

    // selector
    const tid = state.me?.target ?? null;
    const t = tid !== null ? this.ents.get(tid) : undefined;
    if (t) {
      this.selector.visible = true;
      this.selector.position.set(t.x, t.y);
      this.selector.width = this.selector.height = t.size * 1.5;
      this.selector.rotation += dt * (state.me?.attacking ? 3 : 0.8);
      const friendly = t.def.k === EntKind.Player && t.def.f === state.pilot?.faction;
      this.selector.tint = friendly ? 0x7dff9b : state.me?.attacking ? 0xff3a3a : 0xffc04a;
    } else this.selector.visible = false;

    if (this.destMarker.alpha > 0) {
      this.destMarker.alpha = Math.max(0, this.destMarker.alpha - dt * 1.6);
      this.destMarker.width = this.destMarker.height = this.destMarker.width * (1 - dt * 0.8);
    }

    // beams
    this.beams = this.beams.filter((b) => {
      b.life -= dtMs;
      const from = this.pos(b.from);
      const to = this.pos(b.to);
      if (b.life <= 0 || !from || !to) {
        this.pool.release(b.glow);
        this.pool.release(b.core);
        return false;
      }
      const ang = Math.atan2(to.y - from.y, to.x - from.x);
      const nx = -Math.sin(ang) * b.off;
      const ny = Math.cos(ang) * b.off;
      const len = Math.hypot(to.x - from.x, to.y - from.y);
      const k = b.life / b.max;
      const thick = b.cls === 'rail' ? [26, 4] : b.cls === 'beam' ? [16 + Math.sin(performance.now() / 40) * 4, 6] : [28, 8];
      const alpha = b.cls === 'beam' ? Math.min(1, k * 2.5) : k;
      for (const [s, th] of [
        [b.glow, thick[0]],
        [b.core, thick[1]],
      ] as const) {
        s.position.set(from.x + nx, from.y + ny);
        s.rotation = ang;
        s.width = len;
        s.height = th * (0.6 + 0.4 * k);
        s.alpha = alpha;
      }
      return true;
    });

    // rockets
    this.rockets = this.rockets.filter((r) => {
      r.t += dtMs / 380;
      const to = this.pos(r.to);
      if (!to || r.t >= 1) {
        if (to) this.explosion(to.x, to.y, false);
        this.pool.release(r.s);
        return false;
      }
      const e = r.t * r.t;
      r.s.position.set(r.from.x + (to.x - r.from.x) * e, r.from.y + (to.y - r.from.y) * e);
      this.particle(Tex.glow(), r.s.x, r.s.y, { size: 26, life: 300, tint: 0xff8a3a, grow: -0.8, alpha: 0.8, optional: true });
      return true;
    });

    // particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dtMs;
      if (p.life <= 0) {
        this.pool.release(p.s);
        this.particles[i] = this.particles[this.particles.length - 1];
        this.particles.pop();
        continue;
      }
      const k = p.life / p.max;
      p.s.x += p.vx * dt;
      p.s.y += p.vy * dt;
      p.vx *= 0.97;
      p.vy *= 0.97;
      p.s.scale.set(p.startScale * Math.max(0.01, 1 + p.grow * (1 - k)));
      p.s.alpha = p.startAlpha * k;
    }
    // floating texts
    this.texts = this.texts.filter((f) => {
      f.life -= dtMs;
      if (f.life <= 0) {
        f.t.visible = false;
        this.textPool.push(f.t);
        return false;
      }
      f.t.y += f.vy * dt;
      f.t.alpha = Math.min(1, f.life / 300);
      return true;
    });
    for (const sp of this.spinners) sp.s.rotation += sp.v * dt;

    // joystick steering
    if (this.stick) {
      const st = this.stick;
      const mag = Math.hypot(st.dx, st.dy);
      const now = performance.now();
      if (mag > 0.15 && now - st.lastSend > 90) {
        st.lastSend = now;
        this.moveTo(me.x + (st.dx / mag) * 420, me.y + (st.dy / mag) * 420, false);
      }
      const g = this.stickGfx;
      g.clear();
      g.circle(st.ox, st.oy, 60).fill({ color: 0x0a1428, alpha: 0.35 }).stroke({ color: 0x7fd4ff, alpha: 0.5, width: 2 });
      g.circle(st.ox + st.dx * 60, st.oy + st.dy * 60, 26).fill({ color: 0x7fd4ff, alpha: 0.55 });
      g.visible = true;
    } else this.stickGfx.visible = false;

    // laser range ring while a target is locked
    if (t && me.init) {
      const inRange = Math.hypot(t.x - me.x, t.y - me.y) <= this.myRange().max;
      this.rangeRing.visible = true;
      this.rangeRing.position.set(me.x, me.y);
      this.rangeRing.tint = inRange ? 0x5dff9a : 0xff5a5a;
      this.rangeRing.alpha = inRange ? 0.35 : 0.6 + Math.sin(performance.now() / 120) * 0.2;
    } else this.rangeRing.visible = false;

    // loot flying into the ship
    this.coins = this.coins.filter((c) => {
      c.t += dt;
      if (c.t < 0) return true;
      if (c.t < 0.35) {
        c.s.x += c.vx * dt;
        c.s.y += c.vy * dt;
        c.vx *= 0.9;
        c.vy *= 0.9;
        return true;
      }
      const dx = me.x - c.s.x;
      const dy = me.y - c.s.y;
      const d = Math.hypot(dx, dy);
      if (d < 30) {
        this.pool.release(c.s);
        sfx('coin', 0.7);
        return false;
      }
      const sp = 500 + (c.t - 0.35) * 2600;
      c.s.x += (dx / d) * Math.min(d, sp * dt);
      c.s.y += (dy / d) * Math.min(d, sp * dt);
      return true;
    });

    this.updateArrows();
    const inCombat = performance.now() - this.lastCombatAt < 6000;
    music.setState(inCombat ? 1 : 0, this.sectorDef?.id === 'rift');
    void FLAG_SAFE;

    // camera
    if (me.init) {
      this.camX += (me.x - this.camX) * Math.min(1, dt * 8);
      this.camY += (me.y - this.camY) * Math.min(1, dt * 8);
    }
    this.shake *= Math.pow(0.02, dt);
    const sx = (Math.random() - 0.5) * this.shake;
    const sy = (Math.random() - 0.5) * this.shake;
    const w = this.app.screen.width;
    const h = this.app.screen.height;
    this.world.scale.set(this.zoom);
    this.world.position.set(w / 2 - this.camX * this.zoom + sx, h / 2 - this.camY * this.zoom + sy);
    this.bgFar.scale.set(this.zoom);
    this.bgFar.position.set(w / 2 - this.camX * this.zoom * 0.45, h / 2 - this.camY * this.zoom * 0.45);
    this.stars.forEach((s, i) => {
      const f = [0.05, 0.12, 0.25][i];
      s.tilePosition.set(-this.camX * f, -this.camY * f);
    });
  }

  private arrowTex: Texture | null = null;
  private updateArrows() {
    if (!this.arrowTex) {
      const g = new Graphics();
      g.poly([0, -14, 26, 0, 0, 14, 6, 0]).fill(0xffffff);
      this.arrowTex = this.app.renderer.generateTexture(g);
      g.destroy();
    }
    for (const a of this.arrows) a.used = false;
    const w = this.app.screen.width;
    const h = this.app.screen.height;
    const margin = 46;
    const show = (x: number, y: number, tint: number, scale = 1, pulse = false) => {
      const sx = (x - this.camX) * this.zoom + w / 2;
      const sy = (y - this.camY) * this.zoom + h / 2;
      if (sx > 0 && sx < w && sy > 0 && sy < h) return;
      let a = this.arrows.find((q) => !q.used);
      if (!a) {
        const s = new Sprite(this.arrowTex!);
        s.anchor.set(0.5);
        this.layerScreen.addChild(s);
        a = { s, used: false };
        this.arrows.push(a);
      }
      a.used = true;
      const ang = Math.atan2(sy - h / 2, sx - w / 2);
      const k = Math.min((w / 2 - margin) / Math.abs(Math.cos(ang) || 1e-6), (h / 2 - margin) / Math.abs(Math.sin(ang) || 1e-6));
      a.s.position.set(w / 2 + Math.cos(ang) * k, h / 2 + Math.sin(ang) * k);
      a.s.rotation = ang;
      a.s.tint = tint;
      a.s.scale.set(scale * (pulse ? 1 + Math.sin(performance.now() / 150) * 0.15 : 1));
      a.s.alpha = 0.9;
    };
    const now = performance.now();
    for (const [id, t] of this.attackers) {
      if (now - t > 4000) {
        this.attackers.delete(id);
        continue;
      }
      const v = this.ents.get(id);
      if (v) show(v.x, v.y, 0xff3a4a, 1.1, true);
    }
    const tut = this.tutorialTarget();
    if (tut) show(tut.x, tut.y, 0xffe066, 1.3, true);
    const def = this.sectorDef;
    if (def && state.pilot) {
      if (def.base && def.owner === state.pilot.faction) show(def.base.x, def.base.y, FACTIONS[def.owner].color, 0.75);
      for (const p of def.portals) show(p.x, p.y, 0x7fd4ff, 0.75);
    }
    for (const a of this.arrows) a.s.visible = a.used;
  }

  /** Visible entity positions for the minimap. */
  minimapDots() {
    const out: { x: number; y: number; c: string; r: number }[] = [];
    for (const v of this.ents.values()) {
      if (v.def.i === state.myId) continue;
      if (v.def.k === EntKind.Rocket) out.push({ x: v.x, y: v.y, c: '#ffb04a', r: 0.9 });
      else if (v.def.k === EntKind.Asteroid) out.push({ x: v.x, y: v.y, c: '#5ff2d0', r: 1.4 });
      else if (v.def.k === EntKind.Escort) out.push({ x: v.x, y: v.y, c: v.def.f === state.pilot?.faction ? '#7dff9b' : FACTIONS[v.def.f ?? 'nova'].css, r: 1.4 });
      else if (v.def.k === EntKind.Box) out.push({ x: v.x, y: v.y, c: '#ffe27a', r: 1.2 });
      else if (v.def.k === EntKind.Npc) out.push({ x: v.x, y: v.y, c: '#ff4a5a', r: 1.8 });
      else out.push({ x: v.x, y: v.y, c: v.def.f === state.pilot?.faction ? '#7dff9b' : FACTIONS[v.def.f ?? 'nova'].css, r: 2.4 });
    }
    return out;
  }

  targetInfo() {
    const tid = state.me?.target;
    if (tid === null || tid === undefined) return null;
    const v = this.ents.get(tid);
    if (!v) return null;
    return { def: v.def, hp: v.hp, sh: v.sh, dist: Math.hypot(v.x - this.me.x, v.y - this.me.y), inRange: Math.hypot(v.x - this.me.x, v.y - this.me.y) <= this.myRange().max, optimal: Math.hypot(v.x - this.me.x, v.y - this.me.y) <= this.myRange().optimal };
  }
}
