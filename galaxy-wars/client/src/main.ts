import './styles.css';
import { api, token } from './api';
import { Net } from './net';
import { Game } from './game/game';
import { mountHud } from './ui/hud';
import { authScreen } from './ui/auth';
import { on, state } from './state';
import { setHaptics } from './haptics';
import { loadSprites } from './game/sprites';

const root = document.getElementById('app')!;

try {
  if (localStorage.getItem('gw.haptics') === '0') setHaptics(false);
} catch {
  /* ignore */
}

async function boot() {
  // try the saved session first
  if (token.get()) {
    try {
      await api.me();
    } catch {
      token.set(null);
    }
  }
  if (!token.get()) await authScreen(root);
  await play();
}

const spritesReady = loadSprites();

async function play() {
  await spritesReady;
  const stage = document.createElement('div');
  stage.className = 'stage';
  root.append(stage);
  const net = new Net();
  const game = new Game(net);
  await game.mount(stage);
  const unmountHud = mountHud(root, game, net);
  net.connect();
  (window as any).__gw = { game, net, state }; // handy for debugging / e2e

  const offLogout = on('logout', () => {
    offLogout();
    offFail();
    net.close();
    unmountHud();
    game.destroy();
    stage.remove();
    token.set(null);
    boot();
  });
  const offFail = on('conn-failed', async () => {
    // token may have expired server-side (e.g. secret rotated)
    try {
      await api.me();
    } catch {
      (await import('./state')).emit('logout');
    }
  });
}

boot();
