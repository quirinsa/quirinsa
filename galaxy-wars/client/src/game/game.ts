import { Application, Container, Graphics, Sprite, Text, TilingSprite, type Texture } from 'pixi.js';
import {
  AMMO,
  EntKind,
  FACTIONS,
  FLAG_ATTACKING,
  FLAG_BOOST,
  FLAG_JUMPING,
  NPCS,
  PORTAL_RADIUS,
  SAFE_ZONE_RADIUS,
  SECTORS,
  SHIPS,
  lerpAngle,
  type EntDef,
  type Fx,
  type SectorDef,
  type ServerMsg,
} from '@gw/shared';
import { Tex } from './textures';
import { emit, state } from '../state';
import type { Net } from '../net';
import { haptic } from '../haptics';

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
  lastHp = 100;

  constructor(public def: EntDef, isMe: boolean) {
    let tex: Texture;
    let size: number;
    if (def.k === EntKind.Player) {
      tex = Tex.ship(def.t, def.f ?? 'nova');
      size = (SHIPS[def.t]?.size ?? 34) * 2.4;
    } else if (def.k === EntKind.Npc) {
      tex = Tex.npc(def.t);
      size = (NPCS[def.t]?.size ?? 30) * 2.4;
    } else {
      tex = Tex.box(def.t);
      size = 56;
    }
    this.size = size;
    this.x = def.x;
    this.y = def.y;
    this.sprite = new Sprite(tex);
    this.sprite.anchor.set(0.5);
    this.sprite.width = this.sprite.height = size;

    if (def.k !== EntKind.Box) {
      const color = def.k === EntKind.Player ? FACTIONS[def.f ?? 'nova'].color : NPCS[def.t]?.color ?? 0xff4444;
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

      const name = def.k === EntKind.Player ? `[${def.lvl}] ${def.name}` : def.name ?? '';
      const fill = isMe ? '#ffffff' : def.k === EntKind.Player ? (def.f === state.pilot?.faction ? '#7dff9b' : FACTIONS[def.f ?? 'nova'].css) : '#ff8a8a';
      this.label = new Text({
        text: name,
        style: { fontFamily: 'Rajdhani, system-ui, sans-serif', fontSize: 24, fontWeight: '700', fill, stroke: { color: '#000000', width: 4 } },
      });
      this.label.anchor.set(0.5, 0);
      this.label.scale.set(0.5);
      this.label.y = size * 0.5 + 6;
      this.bars = new Graphics();
      this.bars.y = size * 0.5 + 24;
      this.root.addChild(this.label, this.bars);
    }
    this.body.addChild(this.sprite);
    this.root.addChildAt(this.body, 0);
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
}

interface Rocket {
  s: Sprite;
  from: { x: number; y: number };
  to: number;
  t: number;
}

interface FloatText {
  t: Text;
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
      resolution: Math.min(window.devicePixelRatio || 1, 2),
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
    this.app.stage.addChild(...this.stars, this.bgFar, this.world);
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
    this.layerBoxes.addChild(this.destMarker);
    this.layerShips.addChild(this.selector);

    this.onResize();
    this.resizeObs = new ResizeObserver(() => this.onResize());
    this.resizeObs.observe(el);
    this.bindInput();
    this.unsub = this.net.on((m) => this.onMsg(m));
    this.app.ticker.add((t) => this.frame(t.deltaMS));
  }

  destroy() {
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
    this.layerStatic.addChild(border);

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
        emit('sector');
        emit('dead');
        break;
      case 'pilot':
        state.pilot = m.pilot;
        emit('pilot');
        break;
      case 'dead':
        state.dead = m.by;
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
    if (m.me.hp < prevHp - 1) this.shake = Math.min(14, this.shake + 4);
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
      if (v.def.k === EntKind.Box || v.def.i === state.myId) continue;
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
    this.me.destX = Math.max(30, Math.min(def.width - 30, x));
    this.me.destY = Math.max(30, Math.min(def.height - 30, y));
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
        this.net.send({ t: 'target', id: hit.def.i });
        if (this.lastTap.id === hit.def.i && now - this.lastTap.t < 350) this.net.send({ t: 'attack', on: true });
        this.lastTap = { id: hit.def.i, t: now };
        haptic('light');
        this.pointer = null;
        return;
      }
      this.pointer = { id: e.pointerId, down: true, lastSend: performance.now(), startX: e.clientX, startY: e.clientY, moved: false };
      this.moveTo(wp.x, wp.y);
    });
    c.addEventListener('pointermove', (e) => {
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
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);

    window.addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.code === 'Space') this.net.send({ t: 'attack', on: !state.me?.attacking });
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

  private particle(tex: Texture, x: number, y: number, o: { vx?: number; vy?: number; life?: number; size?: number; tint?: number; grow?: number; alpha?: number }) {
    const s = new Sprite(tex);
    s.anchor.set(0.5);
    s.blendMode = 'add';
    s.position.set(x, y);
    s.tint = o.tint ?? 0xffffff;
    const size = o.size ?? 20;
    s.width = s.height = size;
    s.alpha = o.alpha ?? 1;
    this.layerFx.addChild(s);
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
      });
    }
    const d = Math.hypot(x - this.me.x, y - this.me.y);
    if (d < 900) {
      this.shake = Math.min(20, this.shake + (big ? 14 : 6) * (1 - d / 900));
      haptic(big ? 'heavy' : 'medium');
    }
  }

  private floatText(x: number, y: number, text: string, color: string, size = 30) {
    const t = new Text({ text, style: { fontFamily: 'Rajdhani, system-ui, sans-serif', fontSize: size, fontWeight: '800', fill: color, stroke: { color: '#000', width: 5 } } });
    t.anchor.set(0.5);
    t.scale.set(0.55);
    t.position.set(x + (Math.random() - 0.5) * 30, y - 30);
    this.layerText.addChild(t);
    this.texts.push({ t, life: 900, vy: -70 });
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
        const color = isNpc ? (NPCS[shooter!.def.t]?.color ?? 0xff4040) : AMMO[f.ammo].color;
        const n = Math.min(3, Math.max(1, Math.ceil(f.n / 2)));
        for (let i = 0; i < n; i++) {
          const glow = new Sprite(Tex.beam());
          glow.anchor.set(0, 0.5);
          glow.tint = color;
          glow.blendMode = 'add';
          const core = new Sprite(Tex.beam());
          core.anchor.set(0, 0.5);
          core.blendMode = 'add';
          this.layerFx.addChild(glow, core);
          this.beams.push({ glow, core, from: f.a, to: f.b, off: (i - (n - 1) / 2) * 12, life: 170 });
        }
        this.particle(Tex.glow(), from.x, from.y, { size: 50, life: 120, tint: color });
        if (f.a === state.myId) haptic('light');
        break;
      }
      case 'rocket': {
        const from = this.pos(f.a);
        if (!from) return;
        const s = new Sprite(Tex.glow());
        s.anchor.set(0.5);
        s.tint = 0xffb050;
        s.blendMode = 'add';
        s.width = s.height = 40;
        this.layerFx.addChild(s);
        this.rockets.push({ s, from: { x: from.x, y: from.y }, to: f.b, t: 0 });
        break;
      }
      case 'hit': {
        const v = this.pos(f.id);
        if (!v) return;
        const ev = this.ents.get(f.id);
        if (ev && ev.sh > 0) ev.shieldFlash = 1;
        const mine = f.id === state.myId;
        this.floatText(v.x, v.y, f.dmg.toLocaleString('en-US'), mine ? '#ff5a5a' : '#fff3a0', mine ? 30 : 32);
        if (mine) haptic('medium');
        break;
      }
      case 'boom':
        this.explosion(f.x, f.y, !!f.big);
        break;
      case 'pickup':
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          this.particle(Tex.glow(), f.x, f.y, { vx: Math.cos(a) * 140, vy: Math.sin(a) * 140, size: 18, life: 450, tint: 0xfff07a, grow: -0.8 });
        }
        haptic('light');
        break;
    }
  }

  // ---------------------------------------------------------------- frame

  private frame(dtMs: number) {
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
      if (v.def.k === EntKind.Box) {
        v.sprite.rotation += dt * 1.5;
        v.sprite.scale.set((v.size / 96) * (1 + Math.sin(performance.now() / 250 + v.def.i) * 0.08));
        continue;
      }
      v.body.rotation = v.a;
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
        v.engine.x = -v.size * 0.38;
        v.engine.alpha = isMoving ? (boost ? 1 : 0.75) : 0.3;
        v.engine.scale.x = v.engine.scale.y * (boost ? 2.2 : isMoving ? 1.4 : 1);
      }
      if (isMoving && Math.random() < (boost ? 1 : 0.55)) {
        const bx = v.x - Math.cos(v.a) * v.size * 0.42;
        const by = v.y - Math.sin(v.a) * v.size * 0.42;
        const col = v.def.k === EntKind.Player ? FACTIONS[v.def.f ?? 'nova'].color : NPCS[v.def.t]?.color ?? 0xffffff;
        this.particle(Tex.glow(), bx, by, { size: boost ? 34 : 22, life: boost ? 500 : 340, tint: col, grow: -0.7, alpha: 0.7 });
      }
      if (v.shieldFx) {
        v.shieldFlash = Math.max(0, v.shieldFlash - dt * 4);
        v.shieldFx.alpha = v.shieldFlash * 0.8;
      }
      v.root.alpha = (v.flags & FLAG_JUMPING) !== 0 ? 0.5 + Math.sin(performance.now() / 50) * 0.3 : 1;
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
        b.glow.destroy();
        b.core.destroy();
        return false;
      }
      const ang = Math.atan2(to.y - from.y, to.x - from.x);
      const nx = -Math.sin(ang) * b.off;
      const ny = Math.cos(ang) * b.off;
      const len = Math.hypot(to.x - from.x, to.y - from.y);
      const k = b.life / 170;
      for (const [s, th] of [
        [b.glow, 18],
        [b.core, 5],
      ] as const) {
        s.position.set(from.x + nx, from.y + ny);
        s.rotation = ang;
        s.width = len;
        s.height = th * (0.6 + 0.4 * k);
        s.alpha = k;
      }
      return true;
    });

    // rockets
    this.rockets = this.rockets.filter((r) => {
      r.t += dtMs / 380;
      const to = this.pos(r.to);
      if (!to || r.t >= 1) {
        if (to) this.explosion(to.x, to.y, false);
        r.s.destroy();
        return false;
      }
      const e = r.t * r.t;
      r.s.position.set(r.from.x + (to.x - r.from.x) * e, r.from.y + (to.y - r.from.y) * e);
      this.particle(Tex.glow(), r.s.x, r.s.y, { size: 26, life: 300, tint: 0xff8a3a, grow: -0.8, alpha: 0.8 });
      return true;
    });

    // particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dtMs;
      if (p.life <= 0) {
        p.s.destroy();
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
        f.t.destroy();
        return false;
      }
      f.t.y += f.vy * dt;
      f.t.alpha = Math.min(1, f.life / 300);
      return true;
    });
    for (const sp of this.spinners) sp.s.rotation += sp.v * dt;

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

  /** Visible entity positions for the minimap. */
  minimapDots() {
    const out: { x: number; y: number; c: string; r: number }[] = [];
    for (const v of this.ents.values()) {
      if (v.def.i === state.myId) continue;
      if (v.def.k === EntKind.Box) out.push({ x: v.x, y: v.y, c: '#ffe27a', r: 1.2 });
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
    return { def: v.def, hp: v.hp, sh: v.sh, dist: Math.hypot(v.x - this.me.x, v.y - this.me.y) };
  }
}
