import { AMMO, AMMO_IDS, BOOST_COOLDOWN_MS, EntKind, FACTIONS, NPCS, ROCKET_COOLDOWN_MS, SECTORS, xpForLevel, type AmmoId, type ServerMsg } from '@gw/shared';
import { emit, on, state } from '../state';
import type { Game } from '../game/game';
import type { Net } from '../net';
import { $, fmt, h } from './dom';
import { openMenu } from './menu';

const ICON = {
  attack: `<svg viewBox="0 0 24 24"><path d="M12 2v5M12 17v5M2 12h5M17 12h5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="12" r="5.5" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/></svg>`,
  rocket: `<svg viewBox="0 0 24 24"><path d="M5 19l3-3m6-11c3 0 5 2 5 5l-7 7-5-5 7-7zM9 12l-4 1-2 3 4-1M12 15l-1 4-3 2 1-4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/></svg>`,
  boost: `<svg viewBox="0 0 24 24"><path d="M13 2L4 14h7l-1 8 9-12h-7z" fill="currentColor"/></svg>`,
  jump: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3.5" fill="currentColor"/></svg>`,
  menu: `<svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>`,
  chat: `<svg viewBox="0 0 24 24"><path d="M4 5h16v10H9l-5 4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>`,
};

export function mountHud(root: HTMLElement, game: Game, net: Net) {
  const el = h('div', { class: 'hud' });
  el.innerHTML = `
    <div class="hud-top-left panel">
      <div class="pilot-row">
        <div class="emblem"></div>
        <div class="pilot-meta">
          <div class="pilot-name"></div>
          <div class="xp"><div class="xp-fill"></div></div>
        </div>
      </div>
      <div class="currency"><span class="cr"></span><span class="ae"></span></div>
    </div>
    <div class="hud-top-center target panel hidden">
      <div class="target-head"><span class="target-name"></span><span class="target-dist"></span><button class="target-close" aria-label="Clear target">✕</button></div>
      <div class="bar hp"><i></i></div>
      <div class="bar sh"><i></i></div>
    </div>
    <div class="hud-top-right">
      <div class="minimap panel"><canvas width="300" height="188"></canvas><div class="sector-name"></div></div>
      <div class="top-buttons">
        <span class="ping"></span>
        <button class="icon-btn btn-menu" aria-label="Menu">${ICON.menu}</button>
      </div>
    </div>
    <div class="toasts"></div>
    <div class="safe-badge hidden">SAFE ZONE</div>
    <div class="hud-bottom-left">
      <div class="chat-log"></div>
      <form class="chat-form hidden"><input maxlength="140" placeholder="Say something…" enterkeyhint="send" /></form>
      <div class="self panel">
        <button class="icon-btn btn-chat" aria-label="Chat">${ICON.chat}</button>
        <div class="self-bars">
          <div class="bar hp big"><i></i><span></span></div>
          <div class="bar sh big"><i></i><span></span></div>
        </div>
      </div>
    </div>
    <div class="hud-bottom-right">
      <button class="act act-jump hidden" aria-label="Jump">${ICON.jump}<b>JUMP</b></button>
      <div class="act-cluster">
        <button class="act act-ammo" aria-label="Ammo"><b class="ammo-name">x1</b><small class="ammo-count">∞</small></button>
        <button class="act act-boost" aria-label="Boost">${ICON.boost}<div class="cd"></div></button>
        <button class="act act-rocket" aria-label="Rocket">${ICON.rocket}<div class="cd"></div></button>
        <button class="act act-attack" aria-label="Attack">${ICON.attack}</button>
      </div>
    </div>
    <div class="death hidden">
      <div class="death-card panel">
        <h2>SHIP DESTROYED</h2>
        <p class="death-by"></p>
        <button class="btn primary btn-respawn">Repair &amp; Respawn</button>
      </div>
    </div>
    <div class="conn hidden">Reconnecting…</div>
  `;
  root.appendChild(el);

  const q = (s: string) => $(s, el);
  const stop = (e: Event) => e.stopPropagation();
  el.querySelectorAll('button, .panel, form').forEach((b) => b.addEventListener('pointerdown', stop));

  // ---- buttons
  q('.act-attack').addEventListener('click', () => {
    if (state.me?.target == null) return toast('Tap an enemy to lock a target', 'info');
    net.send({ t: 'attack', on: !state.me.attacking });
  });
  q('.act-rocket').addEventListener('click', () => net.send({ t: 'ability', a: 'rocket' }));
  q('.act-boost').addEventListener('click', () => net.send({ t: 'ability', a: 'boost' }));
  q('.act-jump').addEventListener('click', () => net.send({ t: 'jump' }));
  q('.act-ammo').addEventListener('click', () => {
    const cur = AMMO_IDS.indexOf(state.me?.ammo ?? 'x1');
    for (let i = 1; i <= 3; i++) {
      const next = AMMO_IDS[(cur + i) % 3];
      if (next === 'x1' || (state.pilot?.ammo[next] ?? 0) > 0) {
        net.send({ t: 'ammo', ammo: next });
        return;
      }
    }
  });
  q('.target-close').addEventListener('click', () => net.send({ t: 'target', id: null }));
  q('.btn-menu').addEventListener('click', () => openMenu(net));
  q('.btn-respawn').addEventListener('click', () => net.send({ t: 'respawn' }));
  const chatForm = q('.chat-form') as HTMLFormElement;
  const chatInput = chatForm.querySelector('input')!;
  q('.btn-chat').addEventListener('click', () => {
    chatForm.classList.toggle('hidden');
    if (!chatForm.classList.contains('hidden')) chatInput.focus();
  });
  chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = chatInput.value.trim();
    if (text) net.send({ t: 'chat', text });
    chatInput.value = '';
    chatForm.classList.add('hidden');
    chatInput.blur();
  });

  // minimap tap → fly there
  const mm = q('.minimap canvas') as HTMLCanvasElement;
  mm.addEventListener('click', (e) => {
    const def = state.sector && SECTORS[state.sector.id];
    if (!def) return;
    const r = mm.getBoundingClientRect();
    game.moveTo(((e.clientX - r.left) / r.width) * def.width, ((e.clientY - r.top) / r.height) * def.height);
  });

  // ---- toasts
  const toastsEl = q('.toasts');
  function toast(text: string, kind: string = 'info') {
    const t = h('div', { class: `toast ${kind}` }, text);
    toastsEl.prepend(t);
    while (toastsEl.children.length > 4) toastsEl.lastElementChild!.remove();
    setTimeout(() => t.classList.add('out'), kind === 'level' ? 3500 : 2400);
    setTimeout(() => t.remove(), kind === 'level' ? 4000 : 2900);
  }

  // ---- chat log
  const chatLog = q('.chat-log');
  function addChat(m: Extract<ServerMsg, { t: 'chat' }>) {
    const line = h('div', { class: 'chat-line' }, h('b', { style: { color: m.f ? FACTIONS[m.f].css : '#fff' } }, m.from + ': '), m.text);
    chatLog.append(line);
    while (chatLog.children.length > 5) chatLog.firstElementChild!.remove();
    setTimeout(() => line.classList.add('fade'), 12000);
  }

  const off = net.on((m) => {
    if (m.t === 'toast') toast(m.text, m.kind);
    if (m.t === 'chat') addChat(m);
    if (m.t === 'kicked') toast(m.reason, 'error');
  });

  // ---- reactive renders
  const renderPilot = () => {
    const p = state.pilot;
    if (!p) return;
    const f = FACTIONS[p.faction];
    (q('.emblem') as HTMLElement).style.setProperty('--fc', f.css);
    q('.emblem').textContent = String(p.level);
    q('.pilot-name').textContent = p.name;
    const lo = xpForLevel(p.level);
    const hi = xpForLevel(p.level + 1);
    (q('.xp-fill') as HTMLElement).style.width = `${Math.min(100, ((p.xp - lo) / (hi - lo)) * 100)}%`;
    q('.cr').textContent = fmt(p.credits);
    q('.ae').textContent = fmt(p.aether);
    renderAmmo();
  };
  const renderAmmo = () => {
    const a: AmmoId = state.me?.ammo ?? 'x1';
    const btn = q('.act-ammo') as HTMLElement;
    btn.style.setProperty('--ac', '#' + AMMO[a].color.toString(16).padStart(6, '0'));
    q('.ammo-name').textContent = a;
    q('.ammo-count').textContent = a === 'x1' ? '∞' : fmt(state.pilot?.ammo[a] ?? 0);
  };
  const setBar = (sel: string, pct: number, label?: string) => {
    const b = q(sel) as HTMLElement;
    (b.querySelector('i') as HTMLElement).style.width = `${Math.max(0, Math.min(100, pct))}%`;
    const s = b.querySelector('span');
    if (s && label !== undefined) s.textContent = label;
  };
  let lastAmmo = '';
  const renderMe = () => {
    const me = state.me;
    if (!me) return;
    setBar('.self .hp', (me.hp / me.maxHp) * 100, `${fmt(me.hp)} / ${fmt(me.maxHp)}`);
    setBar('.self .sh', me.maxSh ? (me.sh / me.maxSh) * 100 : 0, me.maxSh ? `${fmt(me.sh)} / ${fmt(me.maxSh)}` : 'no shield');
    q('.act-attack').classList.toggle('on', me.attacking);
    q('.act-attack').classList.toggle('armed', me.target !== null);
    q('.act-jump').classList.toggle('hidden', !me.nearPortal);
    q('.safe-badge').classList.toggle('hidden', !me.safe);
    (q('.act-rocket .cd') as HTMLElement).style.setProperty('--p', String(me.rocketCd / ROCKET_COOLDOWN_MS));
    (q('.act-boost .cd') as HTMLElement).style.setProperty('--p', String(me.boostCd / BOOST_COOLDOWN_MS));
    const key = me.ammo + (state.pilot?.ammo[me.ammo] ?? 0);
    if (key !== lastAmmo) {
      lastAmmo = key;
      renderAmmo();
    }
  };
  const renderSector = () => {
    q('.sector-name').textContent = state.sector?.name ?? '';
  };
  const renderDead = () => {
    q('.death').classList.toggle('hidden', !state.dead);
    if (state.dead) q('.death-by').textContent = `Destroyed by ${state.dead}`;
  };
  const renderConn = () => q('.conn').classList.toggle('hidden', state.connected);
  const renderPing = () => (q('.ping').textContent = state.ping ? `${state.ping} ms` : '');

  const unsubs = [on('pilot', renderPilot), on('me', renderMe), on('sector', renderSector), on('dead', renderDead), on('conn', renderConn), on('ping', renderPing)];
  renderPilot();
  renderSector();

  // target frame + minimap at 10 Hz
  const ctx = mm.getContext('2d')!;
  const iv = setInterval(() => {
    const info = game.targetInfo();
    const tf = q('.target');
    tf.classList.toggle('hidden', !info);
    if (info) {
      const d = info.def;
      const name = d.k === EntKind.Player ? `[${d.lvl}] ${d.name}` : d.name ?? '';
      const nameEl = q('.target-name');
      nameEl.textContent = name;
      nameEl.style.color = d.k === EntKind.Npc ? '#ff8a8a' : d.f === state.pilot?.faction ? '#7dff9b' : FACTIONS[d.f!].css;
      q('.target-dist').textContent = `${Math.round(info.dist)}m`;
      setBar('.target .hp', info.hp);
      setBar('.target .sh', info.sh);
      void NPCS;
    }
    drawMinimap();
  }, 100);

  function drawMinimap() {
    const def = state.sector && SECTORS[state.sector.id];
    if (!def) return;
    const W = mm.width;
    const H = mm.height;
    const sx = W / def.width;
    const sy = H / def.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(8,14,30,0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(90,140,255,0.12)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= def.width; x += 1000) {
      ctx.beginPath();
      ctx.moveTo(x * sx, 0);
      ctx.lineTo(x * sx, H);
      ctx.stroke();
    }
    for (let y = 0; y <= def.height; y += 1000) {
      ctx.beginPath();
      ctx.moveTo(0, y * sy);
      ctx.lineTo(W, y * sy);
      ctx.stroke();
    }
    if (def.base && def.owner) {
      ctx.fillStyle = FACTIONS[def.owner].css;
      ctx.globalAlpha = 0.2;
      ctx.beginPath();
      ctx.arc(def.base.x * sx, def.base.y * sy, 700 * sx, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillRect(def.base.x * sx - 4, def.base.y * sy - 4, 8, 8);
    }
    for (const p of def.portals) {
      ctx.strokeStyle = '#7fd4ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x * sx, p.y * sy, 5, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const d of game.minimapDots()) {
      ctx.fillStyle = d.c;
      ctx.beginPath();
      ctx.arc(d.x * sx, d.y * sy, d.r * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
    // view rect + me
    const vw = game.app.screen.width / game.zoom;
    const vh = game.app.screen.height / game.zoom;
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect((game.camX - vw / 2) * sx, (game.camY - vh / 2) * sy, vw * sx, vh * sy);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(game.me.x * sx, game.me.y * sy, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  return () => {
    off();
    unsubs.forEach((u) => u());
    clearInterval(iv);
    el.remove();
    emit('hud-unmounted');
  };
}
