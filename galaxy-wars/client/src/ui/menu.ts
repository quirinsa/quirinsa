import { AMMO, AMMO_PACK, FACTIONS, ITEMS, SHIPS, SHIP_IDS, formatNum, type Currency, type FactionId, type Loadout } from '@gw/shared';
import { api, serverUrl } from '../api';
import { emit, on, state } from '../state';
import type { Net } from '../net';
import { h } from './dom';
import { setHaptics } from '../haptics';
import { shipDataUrl } from '../game/textures';

type Tab = 'hangar' | 'shop' | 'pilots' | 'settings';
let current: Tab = 'hangar';

const price = (n: number, c: Currency) => h('span', { class: `price ${c}` }, n === 0 ? 'FREE' : formatNum(n));

export function openMenu(net: Net) {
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

  const labels: Record<Tab, string> = { hangar: 'Hangar', shop: 'Shop', pilots: 'Pilots', settings: 'Settings' };
  const render = () => {
    tabs.replaceChildren(
      ...(Object.keys(labels) as Tab[]).map((t) =>
        h('button', { class: `tab ${t === current ? 'active' : ''}`, onclick: () => ((current = t), render()) }, labels[t]),
      ),
    );
    const p = state.pilot;
    if (p) wallet.replaceChildren(price(p.credits, 'credits'), price(p.aether, 'aether'));
    body.replaceChildren(
      current === 'hangar' ? hangar(net) : current === 'shop' ? shop(net) : current === 'pilots' ? pilots() : settings(destroy),
    );
  };
  const off = on('pilot', () => current !== 'pilots' && current !== 'settings' && render());
  render();

  function destroy() {
    off();
    overlay.remove();
  }
}

function hangar(net: Net) {
  const p = state.pilot!;
  const ship = SHIPS[p.ship];
  const lo: Loadout = { lasers: [...p.loadout.lasers], gens: [...p.loadout.gens] };

  const ships = h(
    'div',
    { class: 'ship-row' },
    ...SHIP_IDS.map((id) => {
      const s = SHIPS[id];
      const owned = p.ownedShips.includes(id);
      const active = p.ship === id;
      return h(
        'button',
        {
          class: `ship-card ${active ? 'active' : ''} ${owned ? 'owned' : ''}`,
          onclick: () => {
            if (active) return;
            if (!owned && !confirm(`Buy ${s.name} for ${formatNum(s.price)} ${s.currency}?`)) return;
            net.send({ t: 'ship', id });
          },
        },
        h('img', { src: shipPreview(id, p.faction), alt: '' }),
        h('b', {}, s.name),
        h('small', {}, `${formatNum(s.hull)} HP · ${s.laserSlots}L/${s.genSlots}G · ${s.speed} spd`),
        active ? h('span', { class: 'tag' }, 'ACTIVE') : owned ? h('span', { class: 'tag ghost' }, 'SWITCH') : price(s.price, s.currency),
      );
    }),
  );

  const slotRow = (kind: 'lasers' | 'gens', slots: number) =>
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
  [...lo.lasers, ...lo.gens].forEach((id) => (used[id] = (used[id] ?? 0) + 1));
  const inv = Object.entries(p.items)
    .filter(([, n]) => n > 0)
    .map(([id, n]) => {
      const it = ITEMS[id];
      const free = n - (used[id] ?? 0);
      const kind = it.kind === 'laser' ? 'lasers' : 'gens';
      const max = it.kind === 'laser' ? ship.laserSlots : ship.genSlots;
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
        h('small', {}, `${it.desc} · ${free} free / ${n}`),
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
    h('h3', {}, 'Inventory — tap to equip'),
    h('div', { class: 'inv' }, ...inv),
  );
}

function shop(net: Net) {
  const row = (name: string, desc: string, cost: number, cur: Currency, item: string, qty = 1) =>
    h(
      'div',
      { class: 'shop-item' },
      h('div', {}, h('b', {}, name), h('small', {}, desc)),
      h('button', { class: 'btn buy', onclick: () => net.send({ t: 'buy', item, qty }) }, price(cost, cur)),
    );
  return h(
    'div',
    { class: 'shop' },
    h('h3', {}, 'Lasers'),
    ...Object.values(ITEMS)
      .filter((i) => i.kind === 'laser')
      .map((i) => row(i.name, i.desc, i.price, i.currency, i.id)),
    h('h3', {}, 'Shield generators'),
    ...Object.values(ITEMS)
      .filter((i) => i.kind === 'gen')
      .map((i) => row(i.name, i.desc, i.price, i.currency, i.id)),
    h('h3', {}, 'Ammunition'),
    ...(['x2', 'x3'] as const).map((a) =>
      row(`${AMMO[a].name} ×${AMMO_PACK}`, `${AMMO[a].mult}× laser damage · you have ${formatNum(state.pilot?.ammo[a] ?? 0)}`, AMMO[a].packPrice, AMMO[a].currency, a),
    ),
    h('p', { class: 'hint' }, 'Ships are bought in the Hangar. New items auto-equip into free slots.'),
  );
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

function settings(close: () => void) {
  const p = state.pilot!;
  let hapticsOn = true;
  try {
    hapticsOn = localStorage.getItem('gw.haptics') !== '0';
  } catch {
    /* ignore */
  }
  return h(
    'div',
    { class: 'settings' },
    h('p', {}, `Pilot `, h('b', { style: { color: FACTIONS[p.faction].css } }, p.name), ` · ${FACTIONS[p.faction].name}`),
    h('p', { class: 'hint' }, `Kills ${p.kills} · Honor ${formatNum(p.honor)} · Server ${serverUrl()} · Ping ${state.ping} ms`),
    h(
      'label',
      { class: 'toggle' },
      h('input', {
        type: 'checkbox',
        ...(hapticsOn ? { checked: true } : {}),
        onchange: (e: Event) => {
          const on = (e.target as HTMLInputElement).checked;
          setHaptics(on);
          try {
            localStorage.setItem('gw.haptics', on ? '1' : '0');
          } catch {
            /* ignore */
          }
        },
      }),
      ' Haptic feedback',
    ),
    h('h3', {}, 'Controls'),
    h('p', { class: 'hint' }, 'Tap or hold on space to fly · tap an enemy to lock · double-tap to lock + attack · tap the minimap to autopilot. Keyboard: Space attack, 1 rocket, 2 boost, J jump.'),
    h(
      'button',
      {
        class: 'btn danger',
        onclick: () => {
          close();
          emit('logout');
        },
      },
      'Log out',
    ),
  );
}

const previews = new Map<string, string>();
function shipPreview(id: string, faction: FactionId) {
  const key = id + faction;
  if (!previews.has(key)) previews.set(key, shipDataUrl(id, faction));
  return previews.get(key)!;
}
