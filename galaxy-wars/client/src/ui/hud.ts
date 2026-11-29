import {
  AMMO,
  AMMO_IDS,
  BOOST_COOLDOWN_MS,
  EntKind,
  FACTIONS,
  ITEMS,
  ROCKETS,
  ROCKET_IDS,
  NPCS,
  SECTORS,
  SHIPS,
  SHIP_IDS,
  titleOf,
  STREAK_REWARDS,
  skillPointsFree,
  TUTORIAL,
  formatNum,
  xpForLevel,
  type AmmoId,
  type PilotProfile,
  type ServerMsg,
} from '@gw/shared';
import { emit, on, state } from '../state';
import { threat, type Game } from '../game/game';
import type { Net } from '../net';
import { $, fmt, h } from './dom';
import { openMenu } from './menu';
import { sfx } from '../audio';
import { once, settings } from '../settings';

const ICON = {
  attack: `<svg viewBox="0 0 24 24"><path d="M12 2v5M12 17v5M2 12h5M17 12h5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="12" r="5.5" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/></svg>`,
  target: `<svg viewBox="0 0 24 24"><path d="M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg>`,
  rocket: `<svg viewBox="0 0 24 24"><path d="M5 19l3-3m6-11c3 0 5 2 5 5l-7 7-5-5 7-7zM9 12l-4 1-2 3 4-1M12 15l-1 4-3 2 1-4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/></svg>`,
  boost: `<svg viewBox="0 0 24 24"><path d="M13 2L4 14h7l-1 8 9-12h-7z" fill="currentColor"/></svg>`,
  jump: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3.5" fill="currentColor"/></svg>`,
  flare: `<svg viewBox="0 0 24 24"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" fill="currentColor"/><path d="M5 19l2-2M19 19l-2-2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
  shieldBoost: `<svg viewBox="0 0 24 24"><path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 7v8M8 11h8" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>`,
  repair: `<svg viewBox="0 0 24 24"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.2L3 17.8 6.2 21l6.3-6.3a4 4 0 0 0 5.2-5.4l-2.6 2.6-2.4-.6-.6-2.4z" fill="currentColor"/></svg>`,
  cloak: `<svg viewBox="0 0 24 24"><path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3" fill="currentColor"/><path d="M4 20L20 4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>`,
  menu: `<svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>`,
  chat: `<svg viewBox="0 0 24 24"><path d="M4 5h16v10H9l-5 4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>`,
  home: `<svg viewBox="0 0 24 24"><path d="M3 11l9-7 9 7v9h-6v-6H9v6H3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>`,
  portal: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="4 3"/><path d="M9 12h7m-3-3l3 3-3 3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
};

/** Best affordable upgrade, used for the "next upgrade" hint. */
export function recommendUpgrade(p: PilotProfile): { label: string; tab: 'shop' | 'hangar' } | null {
  const ship = SHIPS[p.ship];
  const can = (price: number, cur: 'credits' | 'aether') => p[cur] >= price;
  const order = SHIP_IDS;
  const nextShip = order.slice(order.indexOf(p.ship) + 1).find((id) => !p.ownedShips.includes(id));
  if (nextShip && p.level >= SHIPS[nextShip].minLevel && can(SHIPS[nextShip].price, SHIPS[nextShip].currency)) return { label: `${SHIPS[nextShip].name} ship`, tab: 'hangar' };
  const owned = (id: string) => p.items[id] ?? 0;
  const free = (kind: 'laser' | 'gen') => (kind === 'laser' ? ship.laserSlots - p.loadout.lasers.length : ship.genSlots - p.loadout.gens.length);
  for (const kind of ['gen', 'laser'] as const) {
    // owned spare items that just need equipping
    const used = (id: string) => [...p.loadout.lasers, ...p.loadout.gens].filter((x) => x === id).length;
    const spare = Object.values(ITEMS).find((it) => it.kind === kind && owned(it.id) > used(it.id));
    if (free(kind) > 0 && spare) return { label: `Equip ${spare.name}`, tab: 'hangar' };
    if (free(kind) > 0) {
      const best = Object.values(ITEMS)
        .filter((it) => it.kind === kind && p.level >= it.minLevel && can(it.price, it.currency))
        .sort((a, b) => b.value - a.value)[0];
      if (best) return { label: best.name, tab: 'shop' };
    }
  }
  return null;
}

export function mountHud(root: HTMLElement, game: Game, net: Net) {
  const el = h('div', { class: 'hud' });
  el.innerHTML = `
    <div class="hud-top-left">
      <div class="panel pilot-card">
        <div class="pilot-row">
          <div class="emblem"></div>
          <div class="pilot-meta">
            <div class="pilot-name"></div>
            <div class="pilot-title hidden"></div>
            <div class="xp"><div class="xp-fill"></div></div>
          </div>
        </div>
        <div class="currency"><span class="cr"></span><span class="ae"></span></div>
        <div class="cargo-row" title="Cargo hold — unloads automatically at your station"><span class="cargo-label">◇ Cargo</span><div class="bar cargo"><i></i></div><span class="cargo-val">0</span></div>
      </div>
      <div class="tip panel hidden"><p></p><button class="btn">Got it</button></div>
      <div class="tutorial panel hidden">
        <div class="tut-head"><span class="tut-step"></span><button class="tut-skip">Skip</button></div>
        <b class="tut-title"></b>
        <p class="tut-hint"></p>
      </div>
    </div>
    <div class="hud-top-center target panel hidden">
      <div class="target-head"><span class="target-name"></span><span class="target-dist"></span><button class="target-close" aria-label="Clear target">✕</button></div>
      <div class="bar hp"><i></i></div>
      <div class="bar sh"><i></i></div>
      <div class="target-info"><span class="target-threat"></span><span class="target-stats"></span></div>
      <div class="oor hidden">OUT OF RANGE — fly closer</div>
    </div>
    <div class="hud-top-right">
      <div class="minimap panel"><canvas width="300" height="188"></canvas><div class="sector-name"></div></div>
      <div class="top-buttons">
        <span class="ping"></span>
        <span class="dev-badge hidden">TEST</span>
        <button class="icon-btn btn-menu" aria-label="Menu">${ICON.menu}<i class="badge hidden"></i></button>
        <button class="icon-btn btn-home" aria-label="Fly home">${ICON.home}</button>
        <button class="icon-btn btn-portal" aria-label="Fly to portal">${ICON.portal}</button>
      </div>
    </div>
    <button class="upgrade-pill hidden"></button>
    <div class="toasts"></div>
    <div class="safe-badge hidden">SAFE ZONE</div>
    <div class="rad-warning hidden"></div>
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
      <div class="module-bar"></div>
      <div class="act-cluster">
        <button class="act act-rtype" aria-label="Rocket type"><b class="rtype-name">DART</b><small class="rtype-count">0</small></button>
        <button class="act act-ammo" aria-label="Ammo"><b class="ammo-name">x1</b><small class="ammo-count">∞</small></button>
        <button class="act act-boost" aria-label="Boost">${ICON.boost}<div class="cd"></div></button>
        <button class="act act-target" aria-label="Auto target">${ICON.target}</button>
        <button class="act act-rocket" aria-label="Rockets on/off">${ICON.rocket}<small class="rocket-state">OFF</small><div class="cd"></div></button>
        <button class="act act-attack" aria-label="Attack">${ICON.attack}</button>
      </div>
    </div>
    <div class="level-flash hidden"></div>
    <div class="death hidden">
      <div class="death-card panel">
        <h2>SHIP DESTROYED</h2>
        <p class="death-by"></p>
        <div class="recap"></div>
        <p class="death-tip"></p>
        <button class="btn primary btn-respawn">Repair &amp; Respawn</button>
      </div>
    </div>
    <div class="conn hidden">Reconnecting…</div>
  `;
  root.appendChild(el);

  const q = (s: string) => $(s, el);
  const stop = (e: Event) => e.stopPropagation();
  el.querySelectorAll('button, .panel, form').forEach((b) => b.addEventListener('pointerdown', stop));
  el.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => sfx('tap')));

  // ---- buttons
  q('.act-attack').addEventListener('click', () => {
    if (state.me?.target == null) {
      if (!game.autoTarget()) return void toast('No enemies nearby', 'info');
      setTimeout(() => net.send({ t: 'attack', on: true }), 80);
      return;
    }
    net.send({ t: 'attack', on: !state.me.attacking });
  });
  q('.act-target').addEventListener('click', () => {
    if (!game.autoTarget()) toast('No enemies nearby', 'info');
  });
  const toggleRockets = () => {
    const on = !state.me?.rocketsOn;
    sfx(on ? 'toggleOn' : 'toggleOff');
    net.send({ t: 'rockets', on });
    if (on && state.me?.target == null) toast('Rockets armed — lock a target and they fire automatically', 'info');
  };
  const cycleRocket = () => {
    const owned = ROCKET_IDS.filter((r) => (state.pilot?.rockets[r] ?? 0) > 0);
    if (!owned.length) return toast('No rockets — buy some in the Shop', 'error');
    const i = owned.indexOf(state.me?.rocketType ?? '');
    net.send({ t: 'rocketType', id: owned[(i + 1) % owned.length] });
  };
  q('.act-rocket').addEventListener('click', toggleRockets);
  q('.act-rtype').addEventListener('click', cycleRocket);
  window.addEventListener('keydown', (e) => {
    if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
    if (e.key === 'r') toggleRockets();
    if (e.key === 'q') cycleRocket();
    const mi = ['3', '4', '5'].indexOf(e.key);
    if (mi >= 0) net.send({ t: 'module', index: mi });
  });
  const moduleBar = q('.module-bar');
  let moduleKey = '';
  const renderModules = (mods: { id: string; cd: number; max: number }[]) => {
    const key = mods.map((m) => m.id).join(',');
    if (key !== moduleKey) {
      moduleKey = key;
      moduleBar.replaceChildren(
        ...mods.map((m, i) => {
          const it = ITEMS[m.id];
          const b = h('button', { class: `act mod mod-${it?.effect ?? 'x'}`, 'aria-label': it?.name ?? m.id, title: `${it?.name ?? m.id}: ${it?.desc ?? ''}` });
          b.innerHTML = `${ICON[(it?.effect ?? 'flare') as keyof typeof ICON] ?? ''}<div class="cd"></div>`;
          b.addEventListener('pointerdown', (e) => e.stopPropagation());
          b.addEventListener('click', () => {
            if (it?.effect === 'cloak' && (state.me?.modules[i]?.cd ?? 1) <= 0) sfx('cloak');
            net.send({ t: 'module', index: i });
          });
          return b;
        }),
      );
    }
    mods.forEach((m, i) => {
      const b = moduleBar.children[i] as HTMLElement | undefined;
      if (!b) return;
      (b.querySelector('.cd') as HTMLElement).style.setProperty('--p', String(m.cd / m.max));
      b.classList.toggle('ready', m.cd <= 0);
    });
  };
  q('.act-boost').addEventListener('click', () => {
    if ((state.me?.boostCd ?? 0) <= 0) sfx('boost');
    net.send({ t: 'ability', a: 'boost' });
  });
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
  q('.btn-home').addEventListener('click', () => game.navTo('home'));
  q('.btn-portal').addEventListener('click', () => game.navTo('portal'));
  q('.btn-respawn').addEventListener('click', () => net.send({ t: 'respawn' }));
  q('.tut-skip').addEventListener('click', () => net.send({ t: 'tutorial', skip: true }));
  const pill = q('.upgrade-pill');
  pill.addEventListener('click', () => openMenu(net, (pill.dataset.tab as 'shop' | 'hangar') ?? 'shop'));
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

  // minimap tap → fly there (snaps to portals/base)
  const mm = q('.minimap canvas') as HTMLCanvasElement;
  mm.addEventListener('click', (e) => {
    const def = state.sector && SECTORS[state.sector.id];
    if (!def) return;
    const r = mm.getBoundingClientRect();
    let x = ((e.clientX - r.left) / r.width) * def.width;
    let y = ((e.clientY - r.top) / r.height) * def.height;
    const snaps = [...def.portals, ...(def.base ? [def.base] : [])];
    const near = snaps.find((p) => Math.hypot(p.x - x, p.y - y) < 450);
    if (near) ({ x, y } = near);
    game.moveTo(x, y);
  });

  // ---- toasts
  const toastsEl = q('.toasts');
  function toast(text: string, kind: string = 'info') {
    const t = h('div', { class: `toast ${kind}` }, text);
    toastsEl.prepend(t);
    while (toastsEl.children.length > 4) toastsEl.lastElementChild!.remove();
    const long = kind === 'level' || kind === 'achievement';
    setTimeout(() => t.classList.add('out'), long ? 3800 : 2400);
    setTimeout(() => t.remove(), long ? 4300 : 2900);
    if (kind === 'level') {
      sfx('levelUp');
      const f = q('.level-flash');
      f.classList.remove('hidden');
      f.style.animation = 'none';
      void f.offsetWidth;
      f.style.animation = '';
      setTimeout(() => f.classList.add('hidden'), 1400);
    } else if (kind === 'streak') sfx('streak');
    else if (kind === 'achievement' || kind === 'mission') sfx('mission');
    else if (kind === 'error') sfx('error');
  }

  // ---- first-time tips
  const tipEl = q('.tip');
  let tipShowing = false;
  let tipTimer = 0;
  function tip(key: string, text: string) {
    if (once.has(key) || tipShowing) return;
    once.mark(key);
    tipShowing = true;
    tipEl.querySelector('p')!.textContent = text;
    tipEl.classList.remove('hidden');
    clearTimeout(tipTimer);
    tipTimer = window.setTimeout(() => {
      tipEl.classList.add('hidden');
      tipShowing = false;
    }, 14000);
  }
  tipEl.querySelector('button')!.addEventListener('click', () => {
    tipEl.classList.add('hidden');
    tipShowing = false;
  });

  // ---- login streak popup
  function streakPopup(m: Extract<ServerMsg, { t: 'daily' }>) {
    const cycle = ((m.day - 1) % 7) + 1;
    const ov = h('div', { class: 'menu-overlay' });
    const days = STREAK_REWARDS.map((r, i) =>
      h(
        'div',
        { class: `streak-day ${i + 1 < cycle ? 'past' : ''} ${i + 1 === cycle ? 'today' : ''}` },
        h('small', {}, `Day ${i + 1}`),
        h('b', { class: r.aether ? 'ae' : 'cr' }, r.aether ? `◆ ${r.aether}` : `◉ ${fmt(r.credits)}`),
      ),
    );
    const card = h(
      'div',
      { class: 'panel streak-card' },
      h('h2', {}, `Daily login — day ${m.day}`),
      h('p', { class: 'hint' }, m.day > 1 ? `${m.day}-day streak! Come back tomorrow to keep it going.` : 'Log in every day for bigger rewards. Day 7 pays aether!'),
      h('div', { class: 'streak-row' }, ...days),
      h('p', { class: 'streak-got' }, 'You received ', m.credits ? `${formatNum(m.credits)} credits` : '', m.credits && m.aether ? ' and ' : '', m.aether ? `${m.aether} aether` : ''),
      h('button', { class: 'btn primary wide', onclick: () => ov.remove() }, 'Collect'),
    );
    ov.append(card);
    ov.addEventListener('pointerdown', (e) => e.stopPropagation());
    document.body.append(ov);
    sfx('mission');
  }

  // ---- chat log
  const chatLog = q('.chat-log');
  const muted = new Set<string>(JSON.parse((() => { try { return localStorage.getItem('gw.muted') ?? '[]'; } catch { return '[]'; } })()));
  const saveMuted = () => {
    try {
      localStorage.setItem('gw.muted', JSON.stringify([...muted]));
    } catch {
      /* ignore */
    }
  };
  function chatActions(name: string) {
    if (name === state.pilot?.name) return;
    const ov = h('div', { class: 'menu-overlay' });
    const close = () => ov.remove();
    const isMuted = muted.has(name);
    const card = h(
      'div',
      { class: 'panel action-sheet' },
      h('b', {}, name),
      h('button', { class: 'btn', onclick: () => { isMuted ? muted.delete(name) : muted.add(name); saveMuted(); toast(isMuted ? `${name} unmuted` : `${name} muted — you won't see their messages`); close(); } }, isMuted ? 'Unmute' : 'Mute / block'),
      ...['Harassment', 'Hate speech', 'Cheating', 'Offensive name', 'Spam'].map((reason) =>
        h('button', { class: 'btn ghost', onclick: () => { net.send({ t: 'report', name, reason }); muted.add(name); saveMuted(); close(); } }, `Report: ${reason}`),
      ),
      h('button', { class: 'btn ghost', onclick: close }, 'Cancel'),
    );
    ov.append(card);
    ov.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (e.target === ov) close();
    });
    document.body.append(ov);
  }
  function addChat(m: Extract<ServerMsg, { t: 'chat' }>) {
    if (muted.has(m.from)) return;
    const nameEl = h('b', { class: 'chat-name', style: { color: m.f ? FACTIONS[m.f].css : '#fff' } }, m.from + ': ');
    nameEl.addEventListener('click', () => chatActions(m.from));
    const line = h('div', { class: 'chat-line' }, nameEl, m.text);
    chatLog.append(line);
    while (chatLog.children.length > 5) chatLog.firstElementChild!.remove();
    setTimeout(() => line.classList.add('fade'), 12000);
  }

  const off = net.on((m) => {
    if (m.t === 'toast') toast(m.text, m.kind);
    if (m.t === 'chat') addChat(m);
    if (m.t === 'kicked') toast(m.reason, 'error');
    if (m.t === 'daily') setTimeout(() => streakPopup(m), 800);
    if (m.t === 'sector' && m.sector.id === 'rift') tip('rift', 'Welcome to The Rift — a full PvP zone. Enemy pilots can attack you anywhere here, and the aliens are much tougher. The loot is worth it.');
  });

  // ---- reactive renders
  const renderPilot = () => {
    const p = state.pilot;
    if (!p) return;
    const f = FACTIONS[p.faction];
    (q('.emblem') as HTMLElement).style.setProperty('--fc', f.css);
    q('.emblem').textContent = String(p.level);
    q('.pilot-name').textContent = p.name;
    const tt = titleOf(p.title);
    q('.pilot-title').textContent = tt ? `«${tt}»` : '';
    q('.pilot-title').classList.toggle('hidden', !tt);
    const lo = xpForLevel(p.level);
    const hi = xpForLevel(p.level + 1);
    (q('.xp-fill') as HTMLElement).style.width = `${Math.min(100, ((p.xp - lo) / (hi - lo)) * 100)}%`;
    q('.cr').textContent = fmt(p.credits);
    q('.ae').textContent = fmt(p.aether);
    renderAmmo();
    // tutorial card
    const tut = q('.tutorial');
    const step = p.tutorial >= 0 ? TUTORIAL[p.tutorial] : null;
    tut.classList.toggle('hidden', !step);
    if (step) {
      q('.tut-step').textContent = `TRAINING ${p.tutorial + 1}/${TUTORIAL.length}`;
      q('.tut-title').textContent = step.title;
      q('.tut-hint').textContent = step.hint;
    }
    // missions ready to claim + upgrade hint
    const claimable = p.daily.missions.some((m) => !m.claimed && m.progress >= m.target);
    const rec = recommendUpgrade(p);
    const tutBuy = step?.id === 'buy';
    const points = skillPointsFree(p.level, p.skills) > 0;
    q('.btn-menu .badge').classList.toggle('hidden', !(claimable || rec || tutBuy || points));
    q('.btn-menu').classList.toggle('pulse', claimable || tutBuy || points);
    pill.classList.toggle('hidden', !rec || p.tutorial >= 0);
    if (rec) {
      pill.textContent = `⬆ Upgrade ready: ${rec.label}`;
      pill.dataset.tab = rec.tab;
    }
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
    q('.self .hp').classList.toggle('low', me.hp / me.maxHp < 0.3);
    q('.act-attack').classList.toggle('on', me.attacking);
    q('.act-attack').classList.toggle('armed', me.target !== null);
    q('.act-jump').classList.toggle('hidden', !me.nearPortal);
    q('.safe-badge').classList.toggle('hidden', !me.safe);
    setBar('.cargo-row .cargo', me.cargoMax ? (me.cargo / me.cargoMax) * 100 : 0);
    q('.cargo-val').textContent = `${fmt(me.cargo)}/${fmt(me.cargoMax)}`;
    q('.cargo-row').classList.toggle('full', me.cargo >= me.cargoMax && me.cargoMax > 0);
    const rw = q('.rad-warning');
    rw.classList.toggle('hidden', !me.rad);
    if (me.rad) {
      const shielded = me.radShield > 0;
      rw.classList.toggle('shielded', shielded);
      rw.textContent = shielded
        ? `☢ Radiation zone · shield ${Math.floor(me.radShield / 60000)}:${String(Math.floor(me.radShield / 1000) % 60).padStart(2, '0')}`
        : '☢ RADIATION ZONE — losing 5% hull per second. Fly back!';
    }
    (q('.act-rocket .cd') as HTMLElement).style.setProperty('--p', String(me.rocketCdMax ? me.rocketCd / me.rocketCdMax : 0));
    const rk = ROCKETS[me.rocketType];
    const rocketBtn = q('.act-rocket') as HTMLElement;
    rocketBtn.classList.toggle('on', me.rocketsOn);
    rocketBtn.style.setProperty('--rc', '#' + (rk?.color ?? 0xffb04a).toString(16).padStart(6, '0'));
    q('.rocket-state').textContent = me.rocketsOn ? 'AUTO' : 'OFF';
    const rt = q('.act-rtype') as HTMLElement;
    rt.style.setProperty('--rc', '#' + (rk?.color ?? 0xffb04a).toString(16).padStart(6, '0'));
    q('.rtype-name').textContent = (rk?.name ?? '').split(' ')[0].toUpperCase();
    q('.rtype-count').textContent = fmt(state.pilot?.rockets[me.rocketType] ?? 0);
    renderModules(me.modules ?? []);
    (q('.act-boost .cd') as HTMLElement).style.setProperty('--p', String(me.boostCd / BOOST_COOLDOWN_MS));
    const key = me.ammo + (state.pilot?.ammo[me.ammo] ?? 0);
    if (key !== lastAmmo) {
      lastAmmo = key;
      renderAmmo();
    }
    if (me.nearPortal) tip('portal', 'Tap JUMP to warp to another sector. Your home portal leads to The Rift — the contested PvP zone.');
    if (me.hp / me.maxHp < 0.35 && !state.dead) tip('lowhp', 'Hull critical! Hit Boost (⚡) to escape. Shields regenerate after 5s and your hull repairs after 10s out of combat — or fly home with the house button.');
  };
  const renderSector = () => {
    q('.sector-name').textContent = state.sector?.name ?? '';
    const inHome = state.sector?.id === (state.pilot ? FACTIONS[state.pilot.faction].homeSector : '');
    q('.btn-home').setAttribute('aria-label', inHome ? 'Fly to base' : 'Fly to home portal');
  };
  const renderDead = () => {
    q('.death').classList.toggle('hidden', !state.dead);
    if (!state.dead) return;
    q('.death-by').textContent = `Destroyed by ${state.dead}`;
    const r = state.recap;
    const recap = q('.recap');
    recap.replaceChildren();
    if (r) {
      const max = Math.max(1, ...r.taken.map((t) => t[1]));
      recap.append(
        h('div', { class: 'recap-stats' }, h('span', {}, `Survived ${r.lifeSeconds}s`), h('span', {}, `Damage dealt ${fmt(r.dealt)}`)),
        ...r.taken.map(([name, dmg]) =>
          h('div', { class: 'recap-row' }, h('span', {}, name), h('div', { class: 'recap-bar' }, h('i', { style: { width: `${(dmg / max) * 100}%` } })), h('b', {}, fmt(dmg))),
        ),
      );
      q('.death-tip').textContent = '💡 ' + r.tip;
    } else q('.death-tip').textContent = '';
  };
  const renderConn = () => q('.conn').classList.toggle('hidden', state.connected);
  const renderPing = () => {
    q('.ping').textContent = state.ping ? `${state.ping} ms` : '';
    q('.dev-badge').classList.toggle('hidden', !state.devTools);
  };
  const renderSettings = () => {
    el.classList.toggle('left-handed', settings.leftHanded);
    el.style.setProperty('--ui', String(settings.uiScale));
  };

  const unsubs = [
    on('pilot', renderPilot),
    on('me', renderMe),
    on('sector', renderSector),
    on('dead', renderDead),
    on('conn', renderConn),
    on('ping', renderPing),
    on('settings', renderSettings),
  ];
  renderPilot();
  renderSector();
  renderSettings();
  // iOS Safari shows its address/tab bars; a home-screen web app (or the native app) runs full screen
  const isIos = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const standalone = (navigator as any).standalone === true || matchMedia('(display-mode: standalone)').matches || !!(window as any).Capacitor?.isNativePlatform?.();
  if (isIos && !standalone) setTimeout(() => tip('ios-fullscreen', 'Tip: for full screen without Safari bars, tap Share → "Add to Home Screen" and start Galaxy Wars from your home screen.'), 4000);

  // target frame + minimap at 10 Hz
  const ctx = mm.getContext('2d')!;
  let eliteTipped = false;
  const iv = setInterval(() => {
    const info = game.targetInfo();
    const tf = q('.target');
    tf.classList.toggle('hidden', !info);
    if (info) {
      const d = info.def;
      const name = d.k === EntKind.Player ? `[${d.lvl}] ${d.name}` : d.k === EntKind.Asteroid ? 'Asteroid' : d.k === EntKind.Escort ? `${d.name} escort` : d.name ?? '';
      const nameEl = q('.target-name');
      nameEl.textContent = name;
      nameEl.style.color =
        d.k === EntKind.Asteroid ? '#5ff2d0' : d.k === EntKind.Npc ? (d.e ? '#ffd34a' : '#ff8a8a') : !d.f ? '#ffffff' : d.f === state.pilot?.faction ? '#7dff9b' : FACTIONS[d.f].css;
      q('.target-dist').textContent = `${Math.round(info.dist)}m`;
      setBar('.target .hp', info.hp);
      setBar('.target .sh', info.sh);
      q('.oor').textContent = 'OUT OF RANGE — fly closer';
      q('.oor').classList.toggle('hidden', info.inRange || !state.me?.attacking);
      const tEl = q('.target-threat');
      if (d.k === EntKind.Asteroid) {
        tEl.textContent = 'Iridite';
        tEl.style.color = '#5ff2d0';
        q('.target-stats').textContent = `${info.hp}% ore left · press Attack to mine`;
        q('.oor').textContent = 'TOO FAR — move closer to mine';
        q('.oor').classList.toggle('hidden', info.dist <= 420 || !state.me?.attacking);
      } else if (d.k === EntKind.Escort) {
        tEl.textContent = d.f === state.pilot?.faction ? 'Allied escort' : 'Enemy escort';
        tEl.style.color = d.f === state.pilot?.faction ? '#7dff9b' : '#ff6a6a';
        q('.target-stats').textContent = 'Screens its flagship — destroy it first';
      } else if (d.k === EntKind.Npc) {
        const th = threat(d.t, !!d.e);
        const label = th.skull ? 'Deadly' : th.color === '#ff7a5a' ? 'Dangerous' : th.color === '#ffd36a' ? 'Even fight' : 'Easy';
        tEl.textContent = label;
        tEl.style.color = th.color;
        const nd = NPCS[d.t];
        const k = d.e ? 2 : 1;
        q('.target-stats').textContent = nd ? `${fmt(nd.hull * k)} hull · ${fmt(nd.shield * k)} shield · ${nd.aggressive ? 'aggressive' : 'passive'}${nd.rocket ? ' · rockets' : ''}` : '';
      } else {
        tEl.textContent = d.f === state.pilot?.faction ? 'Ally' : 'Enemy pilot';
        tEl.style.color = d.f === state.pilot?.faction ? '#7dff9b' : '#ff6a6a';
        q('.target-stats').textContent = `${SHIPS[d.t]?.name ?? d.t} · level ${d.lvl}`;
      }
    }
    if (!eliteTipped && game.minimapDots().length) {
      for (const v of game.ents.values())
        if (v.def.e) {
          eliteTipped = true;
          tip('elite', '★ An Elite alien is nearby! Elites glow gold, are twice as tough, and drop 5× rewards.');
          break;
        }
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
    // autopilot line
    if (Math.hypot(game.me.destX - game.me.x, game.me.destY - game.me.y) > 200) {
      ctx.strokeStyle = 'rgba(127,212,255,0.6)';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(game.me.x * sx, game.me.y * sy);
      ctx.lineTo(game.me.destX * sx, game.me.destY * sy);
      ctx.stroke();
      ctx.setLineDash([]);
    }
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
