import { ESCORTS, FLEET, ORE, CARGO, DEFAULT_CARGO, RAD_SHIELD, DAMAGE_TYPE_LABEL, ROCKETS, rocketRange, type ItemDef, RESPEC_COST, SKILLS, skillPointsFree, ACHIEVEMENTS, AMMO, AMMO_PACK, FACTIONS, ITEMS, NPCS, SHIPS, SHIP_IDS, STREAK_REWARDS, formatNum, missionLabel, titleOf, type Currency, type FactionId, type Loadout, type DevAction } from '@gw/shared';
import { api, legalUrl, serverUrl } from '../api';
import { emit, on, state } from '../state';
import type { Net } from '../net';
import { h } from './dom';
import { setHaptics } from '../haptics';
import { setSetting, settings as cfg } from '../settings';
import { sfx } from '../audio';
import { escortDataUrl, shipDataUrl } from '../game/textures';

export type Tab = 'missions' | 'skills' | 'fleet' | 'hangar' | 'shop' | 'pilots' | 'settings' | 'test';
let current: Tab = 'hangar';

const price = (n: number, c: Currency, freeLabel = true) => h('span', { class: `price ${c}` }, n === 0 && freeLabel ? 'FREE' : formatNum(n));

export function openMenu(net: Net, tab?: Tab) {
  if (tab) current = tab;
  else if (state.pilot?.daily.missions.some((m) => !m.claimed && m.progress >= m.target)) current = 'missions';
  const overlay = h('div', { class: 'menu-overlay' });
  const sheet = h('div', { class: 'menu panel' });
  const tabs = h('div', { class: 'tabs' });
  const body = h('div', { class: 'menu-body' });
  const wallet = h('div', { class: 'wallet' });
  const close = h('button', { class: 'icon-btn close', 'aria-label': 'Close', onclick: () => destroy() }, '✕');
  sheet.append(h('div', { class: 'menu-head' }, tabs, wallet, close), body);
  overlay.append(sheet);
  overlay.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    if (e.target === overlay) destroy();
  });
  document.body.append(overlay);

  const labels: Partial<Record<Tab, string>> = { missions: 'Missions', skills: 'Skills', fleet: 'Fleet', hangar: 'Hangar', shop: 'Shop', pilots: 'Pilots', settings: 'Settings' };
  if (state.devTools) labels.test = '⚡ Test';
  const render = () => {
    tabs.replaceChildren(
      ...(Object.keys(labels) as Tab[]).map((t) =>
        h(
          'button',
          { class: `tab ${t === current ? 'active' : ''}`, onclick: () => ((current = t), sfx('tap'), render()) },
          labels[t] ?? t,
          (t === 'missions' && state.pilot?.daily.missions.some((m) => !m.claimed && m.progress >= m.target)) ||
            (t === 'skills' && state.pilot && skillPointsFree(state.pilot.level, state.pilot.skills) > 0)
            ? h('i', { class: 'dot' })
            : null,
        ),
      ),
    );
    const p = state.pilot;
    if (p) wallet.replaceChildren(price(p.credits, 'credits', false), price(p.aether, 'aether', false));
    const scroll = body.scrollTop;
    body.replaceChildren(
      current === 'test' ? testTools(net) : current === 'missions' ? missions(net) : current === 'skills' ? skills(net) : current === 'fleet' ? fleet(net) : current === 'hangar' ? hangar(net) : current === 'shop' ? shop(net) : current === 'pilots' ? pilots() : settings(destroy),
    );
    body.scrollTop = scroll;
  };
  // iOS drops a tap if the button is replaced between touch start and end, so never rebuild the
  // menu while a finger/mouse is down on it; apply the pending update right after release.
  let pointerDown = false;
  let pending = false;
  overlay.addEventListener('pointerdown', () => (pointerDown = true), true);
  const release = () => {
    pointerDown = false;
    if (pending) {
      pending = false;
      setTimeout(render, 0);
    }
  };
  overlay.addEventListener('pointerup', release, true);
  overlay.addEventListener('pointercancel', release, true);
  const off = on('pilot', () => {
    if (current === 'pilots' || current === 'settings' || current === 'test') return;
    if (pointerDown) pending = true;
    else render();
  });
  render();

  function destroy() {
    off();
    overlay.remove();
  }
}

function hangar(net: Net) {
  const p = state.pilot!;
  const ship = SHIPS[p.ship];
  const lo: Loadout = { lasers: [...p.loadout.lasers], gens: [...p.loadout.gens], modules: [...(p.loadout.modules ?? [])] };

  const ships = h(
    'div',
    { class: 'ship-row' },
    ...SHIP_IDS.map((id) => {
      const s = SHIPS[id];
      const owned = p.ownedShips.includes(id);
      const locked = !owned && p.level < s.minLevel;
      const active = p.ship === id;
      return h(
        'button',
        {
          class: `ship-card ${active ? 'active' : ''} ${owned ? 'owned' : ''} ${locked ? 'locked' : ''}`,
          onclick: () => {
            if (active) return;
            if (locked) return;
            if (!owned && !confirm(`Buy ${s.name} for ${formatNum(s.price)} ${s.currency}?`)) return;
            net.send({ t: 'ship', id });
          },
        },
        h('img', { src: shipPreview(id, p.faction), alt: '' }),
        h('b', {}, s.name),
        s.role ? h('span', { class: 'role' }, s.role) : null,
        h('small', {}, `${formatNum(s.hull)} HP · ${s.laserSlots}L/${s.genSlots}G/${s.moduleSlots}M · ${s.speed} spd`),
        active
          ? h('span', { class: 'tag' }, 'ACTIVE')
          : owned
            ? h('span', { class: 'tag ghost' }, 'SWITCH')
            : locked
              ? h('span', { class: 'tag lock' }, `🔒 LEVEL ${s.minLevel}`)
              : price(s.price, s.currency),
      );
    }),
  );

  const slotRow = (kind: 'lasers' | 'gens' | 'modules', slots: number) =>
    h(
      'div',
      { class: 'slots' },
      ...Array.from({ length: slots }, (_, i) => {
        const id = lo[kind][i];
        return h(
          'button',
          {
            class: `slot ${id ? 'filled' : ''} ${kind}`,
            title: id ? 'Tap to unequip' : 'Empty slot',
            onclick: () => {
              if (!id) return;
              lo[kind].splice(i, 1);
              net.send({ t: 'equip', loadout: lo });
            },
          },
          id ? ITEMS[id].name.split(' ')[0] : '+',
        );
      }),
    );

  const used: Record<string, number> = {};
  [...lo.lasers, ...lo.gens, ...lo.modules].forEach((id) => (used[id] = (used[id] ?? 0) + 1));
  const inv = Object.entries(p.items)
    .filter(([, n]) => n > 0)
    .map(([id, n]) => {
      const it = ITEMS[id];
      const free = n - (used[id] ?? 0);
      const kind = it.kind === 'laser' ? 'lasers' : it.kind === 'gen' ? 'gens' : 'modules';
      const max = it.kind === 'laser' ? ship.laserSlots : it.kind === 'gen' ? ship.genSlots : ship.moduleSlots;
      return h(
        'button',
        {
          class: 'inv-item',
          disabled: free <= 0 || lo[kind].length >= max,
          onclick: () => {
            lo[kind].push(id);
            net.send({ t: 'equip', loadout: lo });
          },
        },
        h('b', {}, it.name),
        h('small', {}, `${itemStats(it)} · ${free} free / ${n}`),
      );
    });

  return h(
    'div',
    { class: 'hangar' },
    h('h3', {}, 'Ships'),
    ships,
    h('h3', {}, `Lasers  ${lo.lasers.length}/${ship.laserSlots}`),
    slotRow('lasers', ship.laserSlots),
    h('h3', {}, `Generators  ${lo.gens.length}/${ship.genSlots}`),
    slotRow('gens', ship.genSlots),
    h('h3', {}, `Modules  ${lo.modules.length}/${ship.moduleSlots}`),
    slotRow('modules', ship.moduleSlots),
    h('h3', {}, 'Rockets'),
    h('p', { class: 'hint' }, ROCKET_IDS_OWNED(p).map((r) => `${ROCKETS[r].name}: ${formatNum(p.rockets[r] ?? 0)}`).join(' · ') || 'None — buy rockets in the Shop.'),
    h('h3', {}, 'Inventory — tap to equip'),
    h('div', { class: 'inv' }, ...inv),
  );
}

type ShopCat = 'weapons' | 'rockets' | 'defense' | 'modules' | 'ammo';
let shopCat: ShopCat = 'weapons';

const CLASS_LABEL: Record<string, string> = { pulse: 'Pulse', beam: 'Beam', gatling: 'Gatling', rail: 'Railgun' };

/** One-line stat summary used in shop and hangar. */
function itemStats(it: ItemDef) {
  if (it.kind === 'laser') {
    const vs = (it.vsShield ?? 1) > (it.vsHull ?? 1) ? 'strong vs shields' : 'strong vs hull';
    return `${CLASS_LABEL[it.cls ?? 'pulse']} · ${it.value} dmg/s · ${DAMAGE_TYPE_LABEL[it.dmgType ?? 'energy']} (${vs}) · range ${it.optimal}–${it.range}`;
  }
  if (it.kind === 'gen') return it.desc;
  if (it.passive) return `${it.desc} · passive`;
  return `${it.desc} · cooldown ${Math.round((it.cooldown ?? 0) / 1000)}s`;
}

const ROCKET_IDS_OWNED = (p: { rockets: Record<string, number> }) => Object.keys(ROCKETS).filter((r) => (p.rockets[r] ?? 0) > 0);

function shop(net: Net) {
  const p = state.pilot!;
  const lvl = p.level;
  const equippedCount = (id: string) => [...p.loadout.lasers, ...p.loadout.gens, ...(p.loadout.modules ?? [])].filter((x) => x === id).length;
  const row = (name: string, desc: string, cost: number, cur: Currency, item: string, opts: { qty?: number; minLevel?: number; badge?: string; owned?: string } = {}) =>
    h(
      'div',
      { class: 'shop-item' },
      h(
        'div',
        { class: 'shop-main' },
        h('b', {}, name, opts.badge ? h('span', { class: `badge-cls ${opts.badge.toLowerCase()}` }, opts.badge) : null),
        h('small', {}, desc),
        opts.owned ? h('small', { class: 'owned' }, opts.owned) : null,
      ),
      lvl < (opts.minLevel ?? 1)
        ? h('span', { class: 'tag lock' }, `🔒 LEVEL ${opts.minLevel}`)
        : h('button', { class: 'btn buy', onclick: () => net.send({ t: 'buy', item, qty: opts.qty ?? 1 }) }, price(cost, cur)),
    );
  const equippedGuns = p.loadout.lasers.map((id) => ITEMS[id]).filter(Boolean);
  const weakest = equippedGuns.length ? equippedGuns.reduce((a, b) => (a.value <= b.value ? a : b)) : null;
  const compare = (it: ItemDef) => {
    if (it.kind !== 'laser' || !weakest || weakest.id === it.id) return '';
    const d = it.value - weakest.value;
    const r = (it.range ?? 0) - (weakest.range ?? 0);
    return ` · vs ${weakest.name.split(' ')[0]}: ${d >= 0 ? '+' : ''}${d} dmg, ${r >= 0 ? '+' : ''}${r} range`;
  };
  const itemRow = (it: ItemDef) =>
    row(it.name, itemStats(it) + compare(it), it.price, it.currency, it.id, {
      minLevel: it.minLevel,
      badge: it.kind === 'laser' ? CLASS_LABEL[it.cls ?? 'pulse'] : undefined,
      owned: (p.items[it.id] ?? 0) > 0 ? `owned ${p.items[it.id]} · equipped ${equippedCount(it.id)}` : undefined,
    });

  const cats: Record<ShopCat, string> = { weapons: 'Weapons', rockets: 'Rockets', defense: 'Shields', modules: 'Modules', ammo: 'Ammo' };
  const body = h('div', {});
  const render = () => {
    const items = Object.values(ITEMS);
    let content: (Node | null)[] = [];
    if (shopCat === 'weapons') {
      content = [
        h('p', { class: 'hint' }, 'Energy weapons tear through shields, kinetic weapons through hull. Damage drops off between optimal and max range.'),
        ...items.filter((i) => i.kind === 'laser').sort((a, b) => a.minLevel - b.minLevel).map(itemRow),
      ];
    } else if (shopCat === 'rockets') {
      content = [
        h('p', { class: 'hint' }, 'Turn rockets ON with the rocket button: they fire automatically at your target. Rockets fly and can be dodged — fast ships can outrun slow ones.'),
        ...Object.values(ROCKETS).filter((r) => !r.hidden).map((r) =>
          row(
            `${r.name} ×${r.pack}`,
            `${r.count ? `${r.count}× ` : ''}${formatNum(r.damage)} dmg${r.split ? ` (splits into ${r.split.count}× ${formatNum(ROCKETS[r.split.into].damage)})` : ''}${r.splash ? ` · area ${r.splash}` : ''} · speed ${r.speed} · range ${Math.round(rocketRange(r))} · every ${r.cooldown / 1000}s · ${r.desc}`,
            r.price,
            r.currency,
            r.id,
            { minLevel: r.minLevel, owned: (p.rockets[r.id] ?? 0) > 0 ? `you have ${formatNum(p.rockets[r.id])}` : undefined },
          ),
        ),
      ];
    } else if (shopCat === 'defense') {
      const left = Math.max(0, (p.radShieldUntil ?? 0) - Date.now());
      content = [
        ...items.filter((i) => i.kind === 'gen').map(itemRow),
        row(RAD_SHIELD.name, 'Temporary buff: no damage in the radiation zone past the sector edge. Normal shields don\'t protect there.', RAD_SHIELD.price, RAD_SHIELD.currency, RAD_SHIELD.id, {
          owned: left > 0 ? `active · ${Math.ceil(left / 60000)} min left` : undefined,
        }),
      ];
    } else if (shopCat === 'modules') {
      content = [
        h('p', { class: 'hint' }, 'Every module takes a module slot, so you specialise: damage, defense or speed.'),
        h('h3', {}, 'Active — a button with a cooldown'),
        ...items.filter((i) => i.kind === 'module' && !i.passive).map(itemRow),
        h('h3', {}, 'Passive — always on'),
        ...items.filter((i) => i.kind === 'module' && i.passive).map(itemRow),
      ];
    } else {
      content = (['x2', 'x3'] as const).map((a) =>
        row(`${AMMO[a].name} ×${AMMO_PACK}`, `${AMMO[a].mult}× gun damage`, AMMO[a].packPrice, AMMO[a].currency, a, { owned: `you have ${formatNum(p.ammo[a] ?? 0)}` }),
      );
    }
    body.replaceChildren(...content.filter((x): x is Node => !!x));
  };
  const seg = h(
    'div',
    { class: 'seg shop-cats' },
    ...(Object.keys(cats) as ShopCat[]).map((c) =>
      h(
        'button',
        {
          class: c === shopCat ? 'active' : '',
          onclick: (e: Event) => {
            shopCat = c;
            (e.currentTarget as HTMLElement).parentElement!.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === e.currentTarget));
            render();
          },
        },
        cats[c],
      ),
    ),
  );
  render();
  return h('div', { class: 'shop' }, seg, body, h('p', { class: 'hint' }, 'Ships are bought in the Hangar. New items auto-equip into free slots.'));
}

function pilots() {
  const box = h('div', { class: 'pilots' }, h('p', { class: 'hint' }, 'Loading…'));
  api
    .leaderboard()
    .then(({ rows }) => {
      box.replaceChildren(
        h(
          'table',
          { class: 'board' },
          h('tr', {}, h('th', {}, '#'), h('th', {}, 'Pilot'), h('th', {}, 'Lv'), h('th', {}, 'XP'), h('th', {}, 'Honor')),
          ...rows.map((r, i) =>
            h(
              'tr',
              { class: r.name === state.pilot?.name ? 'me' : '' },
              h('td', {}, String(i + 1)),
              h('td', { style: { color: FACTIONS[r.faction].css } }, r.name),
              h('td', {}, String(r.level)),
              h('td', {}, formatNum(r.xp)),
              h('td', {}, formatNum(r.honor)),
            ),
          ),
        ),
      );
    })
    .catch((e) => box.replaceChildren(h('p', { class: 'hint' }, e.message)));
  return box;
}

/** Fleet prototype: shipyard (only usable at your home station). */
function fleet(net: Net) {
  const p = state.pilot!;
  const me = state.me;
  const atBase = !!me?.atBase;
  const built = p.escorts ?? 0;
  const ore = p.ore ?? 0;
  const cap = CARGO[p.ship] ?? DEFAULT_CARGO;
  const def = ESCORTS.lancer;
  const slots = Array.from({ length: FLEET.maxEscorts }, (_, i) =>
    h('div', { class: `fleet-slot ${i < built ? 'filled' : ''}` }, h('img', { src: escortDataUrl(p.faction, 64), alt: '' }), h('small', {}, i < built ? def.name.split(' ')[0] : 'Empty')),
  );
  return h(
    'div',
    { class: 'fleet' },
    h(
      'div',
      { class: 'fleet-head' },
      h('div', {}, h('b', { class: 'ore' }, `◇ ${formatNum(ore)} ${ORE.name}`), h('small', {}, ' stored at your station')),
      h('small', { class: 'hint' }, `Cargo hold ${formatNum(me?.cargo ?? 0)}/${formatNum(cap)}`),
    ),
    h('h3', {}, `Escorts ${built}/${FLEET.maxEscorts}`),
    h('div', { class: 'fleet-slots' }, ...slots),
    h(
      'div',
      { class: 'shop-item' },
      h(
        'div',
        { class: 'shop-main' },
        h('b', {}, def.name),
        h('small', {}, `${formatNum(def.hull)} hull · ${formatNum(def.shield)} shield · ${def.damage} dmg/s · follows you, fires at your target and absorbs ${Math.round(FLEET.screenShare * 100)}% of the damage aimed at you`),
      ),
      h(
        'button',
        { class: 'btn buy', disabled: !atBase || built >= FLEET.maxEscorts || ore < def.cost, onclick: () => net.send({ t: 'build', id: def.id }) },
        h('span', { class: 'price ore' }, `${def.cost} ${ORE.name}`),
      ),
    ),
    h(
      'p',
      { class: 'hint' },
      atBase
        ? 'Built instantly from ore. Destroyed escorts must be rebuilt, and if your flagship dies the whole fleet and your cargo are lost.'
        : '🔒 The shipyard only works at your home station. Mine Iridite from asteroids (select one, press Attack), then fly home to unload and build.',
    ),
  );
}

/** Test mode only (server started with GW_DEV_TOOLS=1). */
function testTools(net: Net) {
  const btn = (label: string, action: DevAction, hint: string) =>
    h(
      'div',
      { class: 'shop-item' },
      h('div', { class: 'shop-main' }, h('b', {}, label), h('small', {}, hint)),
      h('button', { class: 'btn buy', onclick: () => net.send({ t: 'dev', action }) }, 'Go'),
    );
  let login = '';
  try {
    login = localStorage.getItem('gw.testLogin') ?? '';
  } catch {
    /* ignore */
  }
  return h(
    'div',
    { class: 'test-tools' },
    h('p', { class: 'hint' }, '⚠ Test mode — only available on your dev server, never in the released app.', login ? ` Test login: ${login}` : ''),
    btn('Money', 'money', '+100,000 credits and +10,000 aether'),
    btn('Iridite ore', 'ore', '+500 ore at your station (build escorts in the Fleet tab)'),
    btn('Level up', 'level', '+1 level and a skill point'),
    btn('Jump to level 10', 'level10', 'Unlocks almost every ship, weapon and The Rift'),
    btn('All items', 'items', 'Every gun, shield, module, rocket type and lots of ammo (equip in the Hangar)'),
    btn('All ships', 'ships', 'Own every ship — switch in the Hangar'),
    btn('Repair & reset cooldowns', 'heal', 'Full hull and shield, rockets/boost/modules ready'),
    btn('Jump to The Rift', 'rift', 'PvP zone with Reavers, Wraiths and the Hydra'),
    btn('Restart tutorial', 'tutorial', 'Play the onboarding again'),
  );
}

function skills(net: Net) {
  const p = state.pilot!;
  const free = skillPointsFree(p.level, p.skills);
  return h(
    'div',
    { class: 'skills' },
    h(
      'div',
      { class: 'skill-head' },
      h('div', {}, h('b', { class: 'sp' }, String(free)), h('span', {}, free === 1 ? ' skill point available' : ' skill points available')),
      h('small', { class: 'hint' }, 'You earn 1 point every level.'),
    ),
    h(
      'div',
      { class: 'skill-grid' },
      ...SKILLS.map((k) => {
        const rank = p.skills[k.id] ?? 0;
        const maxed = rank >= k.max;
        return h(
          'div',
          { class: `skill ${rank ? 'has' : ''}` },
          h('div', { class: 'skill-icon' }, k.icon),
          h(
            'div',
            { class: 'skill-main' },
            h('b', {}, k.name),
            h('small', {}, rank ? k.desc(rank) : k.desc(1).replace(/^/, 'Next: ')),
            h('div', { class: 'pips' }, ...Array.from({ length: k.max }, (_, i) => h('i', { class: i < rank ? 'on' : '' }))),
          ),
          h('button', { class: 'btn primary plus', disabled: maxed || free <= 0, onclick: () => net.send({ t: 'skill', id: k.id }) }, maxed ? 'MAX' : '+'),
        );
      }),
    ),
    Object.keys(p.skills).length
      ? h(
          'button',
          {
            class: 'btn ghost respec',
            onclick: () => confirm(`Reset all skill points for ${RESPEC_COST.price} aether?`) && net.send({ t: 'respec' }),
          },
          'Reset skills  ',
          price(RESPEC_COST.price, RESPEC_COST.currency),
        )
      : null,
  );
}

function missions(net: Net) {
  const p = state.pilot!;
  const d = p.daily;
  const reset = new Date();
  reset.setUTCHours(24, 0, 0, 0);
  const hrs = Math.max(0, Math.floor((reset.getTime() - Date.now()) / 3600000));
  const mins = Math.max(0, Math.floor(((reset.getTime() - Date.now()) % 3600000) / 60000));
  const cycle = ((Math.max(1, p.streak.count) - 1) % 7) + 1;

  const mission = (m: (typeof d.missions)[number], i: number) => {
    const done = m.progress >= m.target;
    return h(
      'div',
      { class: `mission ${m.claimed ? 'claimed' : done ? 'done' : ''}` },
      h(
        'div',
        { class: 'mission-main' },
        h('b', {}, missionLabel(m, (id) => NPCS[id]?.name ?? id)),
        h('div', { class: 'mbar' }, h('i', { style: { width: `${(m.progress / m.target) * 100}%` } })),
        h('small', {}, `${formatNum(m.progress)} / ${formatNum(m.target)}`, ' · ', price(m.credits, 'credits'), ' ', price(m.aether, 'aether')),
      ),
      m.claimed
        ? h('span', { class: 'tag' }, 'DONE')
        : done
          ? h('button', { class: 'btn primary', onclick: () => net.send({ t: 'claim', index: i }) }, 'Claim')
          : !d.rerolled
            ? h('button', { class: 'btn ghost', title: 'Swap this mission (once per day)', onclick: () => net.send({ t: 'reroll', index: i }) }, '↻')
            : null,
    );
  };

  const ach = ACHIEVEMENTS.map((a) => {
    const unlocked = p.achievements.includes(a.id);
    const val = Math.min(a.goal, a.value(p.stats, p));
    const active = p.title === a.id;
    return h(
      'div',
      { class: `ach ${unlocked ? 'unlocked' : ''}` },
      h('div', { class: 'ach-icon' }, unlocked ? '🏆' : '🔒'),
      h('div', { class: 'ach-main' }, h('b', {}, a.name), h('small', {}, `${a.desc} · title «${a.title}» · +${a.aether} AE`), !unlocked ? h('div', { class: 'mbar' }, h('i', { style: { width: `${(val / a.goal) * 100}%` } })) : null),
      unlocked
        ? h(
            'button',
            {
              class: `btn ${active ? 'primary' : 'ghost'}`,
              onclick: (e: Event) => {
                const b = e.currentTarget as HTMLButtonElement;
                // instant feedback, the server confirms with a pilot update
                b.textContent = active ? 'Removed' : 'Worn ✓';
                b.className = `btn ${active ? 'ghost' : 'primary'}`;
                sfx('toggleOn');
                net.send({ t: 'title', id: active ? null : a.id });
              },
            },
            active ? 'Worn ✓' : 'Wear',
          )
        : null,
    );
  });

  return h(
    'div',
    { class: 'missions' },
    h('h3', {}, `Login streak — day ${p.streak.count}`),
    h(
      'div',
      { class: 'streak-row small' },
      ...STREAK_REWARDS.map((r, i) =>
        h('div', { class: `streak-day ${i + 1 < cycle ? 'past' : ''} ${i + 1 === cycle ? 'today' : ''}` }, h('small', {}, `Day ${i + 1}`), h('b', { class: r.aether ? 'ae' : 'cr' }, r.aether ? `◆ ${r.aether}` : `◉ ${formatNum(r.credits)}`)),
      ),
    ),
    h('h3', {}, `Daily missions`, h('span', { class: 'h3-note' }, `resets in ${hrs}h ${mins}m${d.rerolled ? '' : ' · 1 free swap'}`)),
    ...d.missions.map(mission),
    h('h3', {}, `Achievements ${p.achievements.length}/${ACHIEVEMENTS.length}`, h('span', { class: 'h3-note' }, p.title ? `wearing «${titleOf(p.title)}»` : 'unlock titles to show under your name')),
    h('div', { class: 'achs' }, ...ach),
  );
}

function settings(close: () => void) {
  const p = state.pilot!;
  const slider = (label: string, key: 'sfx' | 'music') =>
    h(
      'label',
      { class: 'row' },
      h('span', {}, label),
      h('input', {
        type: 'range',
        min: '0',
        max: '1',
        step: '0.05',
        value: String(cfg[key]),
        oninput: (e: Event) => setSetting(key, Number((e.target as HTMLInputElement).value)),
        onchange: () => sfx('laser1'),
      }),
    );
  const toggle = (label: string, key: 'haptics' | 'tapAttack' | 'joystick' | 'leftHanded' | 'batterySaver', hint?: string) =>
    h(
      'label',
      { class: 'row toggle' },
      h('span', {}, label, hint ? h('small', {}, hint) : null),
      h('input', {
        type: 'checkbox',
        ...(cfg[key] ? { checked: true } : {}),
        onchange: (e: Event) => {
          const v = (e.target as HTMLInputElement).checked;
          setSetting(key, v);
          if (key === 'haptics') setHaptics(v);
        },
      }),
    );
  const scale = h(
    'div',
    { class: 'row' },
    h('span', {}, 'HUD size'),
    h(
      'div',
      { class: 'seg' },
      ...[
        ['S', 0.85],
        ['M', 1],
        ['L', 1.15],
      ].map(([l, v]) => h('button', { class: cfg.uiScale === v ? 'active' : '', onclick: (e: Event) => (setSetting('uiScale', v as number), (e.currentTarget as HTMLElement).parentElement!.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === e.currentTarget))) }, l as string)),
    ),
  );
  return h(
    'div',
    { class: 'settings' },
    h('p', {}, `Pilot `, h('b', { style: { color: FACTIONS[p.faction].css } }, p.name), ` · ${FACTIONS[p.faction].name}`),
    h('p', { class: 'hint' }, `Kills ${p.kills} · Honor ${formatNum(p.honor)} · Server ${serverUrl()} · Ping ${state.ping} ms`),
    h('h3', {}, 'Audio'),
    slider('Sound effects', 'sfx'),
    slider('Music', 'music'),
    h('h3', {}, 'Graphics & battery'),
    h(
      'div',
      { class: 'row' },
      h('span', {}, 'Quality', h('small', {}, 'Auto lowers effects if your device struggles')),
      h(
        'div',
        { class: 'seg' },
        ...(['auto', 'high', 'medium', 'low'] as const).map((qv) =>
          h(
            'button',
            {
              class: cfg.quality === qv ? 'active' : '',
              onclick: (e: Event) => {
                setSetting('quality', qv);
                (e.currentTarget as HTMLElement).parentElement!.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === e.currentTarget));
              },
            },
            qv[0].toUpperCase() + qv.slice(1),
          ),
        ),
      ),
    ),
    toggle('Battery saver', 'batterySaver', '30 fps cap — cooler phone, longer sessions'),
    h('h3', {}, 'Controls'),
    toggle('One-tap attack', 'tapAttack', 'Tapping an enemy locks and fires immediately'),
    toggle('Virtual joystick', 'joystick', 'Drag on the left half of the screen to steer'),
    toggle('Left-handed layout', 'leftHanded', 'Buttons on the left, joystick on the right'),
    toggle('Haptic feedback', 'haptics'),
    scale,
    h('p', { class: 'hint' }, 'Tap or hold on space to fly · tap an enemy to lock · tap the minimap to autopilot. Keyboard: Space attack, T/Tab target, 1 rocket, 2 boost, J jump.'),
    h('h3', {}, 'Account'),
    h(
      'p',
      { class: 'hint links' },
      h('a', { href: legalUrl('support'), target: '_blank' }, 'Support'),
      h('a', { href: legalUrl('privacy'), target: '_blank' }, 'Privacy'),
      h('a', { href: legalUrl('terms'), target: '_blank' }, 'Terms'),
    ),
    h(
      'div',
      { class: 'account-btns' },
      h(
        'button',
        {
          class: 'btn',
          onclick: () => {
            close();
            emit('logout');
          },
        },
        'Log out',
      ),
      h(
        'button',
        {
          class: 'btn danger',
          onclick: async () => {
            if (!confirm(`Permanently delete ${p.name} and all progress? This cannot be undone.`)) return;
            const pw = prompt('Enter your password to confirm deletion:');
            if (!pw) return;
            try {
              await api.deleteAccount(pw);
              try {
                localStorage.removeItem('gw.lastName');
              } catch {
                /* ignore */
              }
              alert('Your account has been deleted.');
              close();
              emit('logout');
            } catch (e) {
              alert((e as Error).message);
            }
          },
        },
        'Delete account',
      ),
    ),
  );
}

const previews = new Map<string, string>();
function shipPreview(id: string, faction: FactionId) {
  const key = id + faction;
  if (!previews.has(key)) previews.set(key, shipDataUrl(id, faction));
  return previews.get(key)!;
}
