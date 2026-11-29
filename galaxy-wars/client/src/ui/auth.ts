import { FACTIONS, FACTION_IDS, type FactionId } from '@gw/shared';
import { api, defaultServer, legalUrl, serverUrl, setServerUrl, token } from '../api';
import { shipDataUrl } from '../game/textures';
import { h } from './dom';

/** Login / enlist screen. Resolves once the player has a valid token. */
export function authScreen(root: HTMLElement): Promise<void> {
  return new Promise((done) => {
    let mode: 'login' | 'register' = 'register';
    let faction: FactionId = 'nova';
    try {
      if (localStorage.getItem('gw.lastName')) mode = 'login';
    } catch {
      /* ignore */
    }

    const el = h('div', { class: 'auth' });
    root.append(el);

    const render = (error = '') => {
      const name = h('input', { name: 'username', placeholder: 'Pilot name', autocomplete: 'username', autocapitalize: 'off', maxlength: '16', required: true }) as HTMLInputElement;
      try {
        name.value = localStorage.getItem('gw.lastName') ?? '';
      } catch {
        /* ignore */
      }
      const pass = h('input', { name: 'password', type: 'password', placeholder: 'Password', autocomplete: mode === 'login' ? 'current-password' : 'new-password', required: true, minlength: '6' }) as HTMLInputElement;
      const server = h('input', { name: 'server', placeholder: defaultServer(), value: serverUrl(), autocapitalize: 'off' }) as HTMLInputElement;
      const submit = h('button', { class: 'btn primary wide', type: 'submit' }, mode === 'login' ? 'Launch' : 'Enlist & Launch');
      const terms =
        mode === 'register'
          ? h(
              'label',
              { class: 'terms' },
              h('input', { type: 'checkbox', name: 'terms', required: true }),
              h('span', {}, 'I accept the ', h('a', { href: legalUrl('terms'), target: '_blank' }, 'Terms'), ' & ', h('a', { href: legalUrl('privacy'), target: '_blank' }, 'Privacy Policy'), '. No tolerance for abusive behavior.'),
            )
          : null;

      const factions =
        mode === 'register'
          ? h(
              'div',
              { class: 'factions' },
              ...FACTION_IDS.map((id) => {
                const f = FACTIONS[id];
                return h(
                  'button',
                  {
                    type: 'button',
                    class: `faction ${id === faction ? 'active' : ''}`,
                    style: { '--fc': f.css },
                    onclick: (e: Event) => {
                      faction = id;
                      el.querySelectorAll('.faction').forEach((b) => b.classList.toggle('active', b === e.currentTarget));
                    },
                  },
                  h('img', { src: shipDataUrl('falcon', id, 120), alt: '' }),
                  h('b', {}, f.name),
                  h('small', {}, f.blurb),
                );
              }),
            )
          : null;

      // test mode only: one tap creates a throwaway pilot with extra credits and the tutorial skipped
      const testBtn = h('button', { type: 'button', class: 'btn test-pilot hidden' }, '⚡ Create test pilot');
      api
        .config()
        .then((c) => c.devTools && testBtn.classList.remove('hidden'))
        .catch(() => {});
      testBtn.addEventListener('click', async () => {
        testBtn.setAttribute('disabled', '');
        testBtn.textContent = 'Creating…';
        setServerUrl(server.value);
        try {
          const res = await api.testAccount(mode === 'register' ? faction : undefined);
          token.set(res.token);
          try {
            localStorage.setItem('gw.lastName', res.pilot.name);
            localStorage.setItem('gw.testLogin', `${res.pilot.name} / ${res.password}`);
          } catch {
            /* ignore */
          }
          el.remove();
          done();
        } catch (err) {
          render((err as Error).message);
        }
      });

      const form = h(
        'form',
        {
          class: 'auth-card panel',
          onsubmit: async (e: Event) => {
            e.preventDefault();
            submit.setAttribute('disabled', '');
            submit.textContent = 'Connecting…';
            setServerUrl(server.value);
            try {
              const res = mode === 'login' ? await api.login(name.value, pass.value) : await api.register(name.value, pass.value, faction);
              token.set(res.token);
              try {
                localStorage.setItem('gw.lastName', res.pilot.name);
              } catch {
                /* ignore */
              }
              el.classList.add('leaving');
              setTimeout(() => {
                el.remove();
                done();
              }, 350);
            } catch (err) {
              render((err as Error).message);
            }
          },
        },
        h('div', { class: 'mode' },
          h('button', { type: 'button', class: mode === 'register' ? 'active' : '', onclick: () => ((mode = 'register'), render()) }, 'Enlist'),
          h('button', { type: 'button', class: mode === 'login' ? 'active' : '', onclick: () => ((mode = 'login'), render()) }, 'Log in'),
        ),
        factions ? h('label', { class: 'lbl' }, 'Choose your faction — this is permanent') : null,
        factions,
        h('div', { class: 'creds' }, name, pass),
        terms,
        error ? h('div', { class: 'error' }, error) : null,
        submit,
        h('details', { class: 'adv' }, h('summary', {}, 'Server'), server),
        testBtn,
      );

      el.replaceChildren(
        h('div', { class: 'logo' }, h('h1', {}, 'GALAXY', h('span', {}, 'WARS')), h('p', {}, 'Real-time space combat MMO')),
        form,
      );
    };
    render();
  });
}
