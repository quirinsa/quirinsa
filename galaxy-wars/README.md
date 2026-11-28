# Galaxy Wars

Original real-time, top-down space MMO for iOS and Android. It's a full-stack TypeScript monorepo:

| Package | What it does |
|---|---|
| `client/` | PixiJS WebGL renderer, DOM HUD, Capacitor shell for iOS/Android |
| `server/` | Authoritative Node.js simulation over WebSocket (20 Hz), REST auth, SQLite |
| `shared/` | Game data, protocol, formulas. Used by both client and server |

See **[SPEC.md](SPEC.md)** for the full game and technical design.

## Quick start

```bash
cd galaxy-wars
./run.sh             # checks Node, installs deps, starts server + client, opens the browser
./run.sh prod        # production build served on :8787
./run.sh test        # tests + typecheck
```

`./run.sh` is the same as `npm install && npm run dev`, plus checks: Node version (it offers to install
Node through Homebrew), port conflicts, and it prints the phone URL for your Wi-Fi.

Open http://localhost:5173 in two browser windows. Enlist one pilot per faction and fight in **The Rift**.

**Production-style run:** `npm run build` builds the client into `client/dist`. Then
`GW_SECRET=change-me npm start` serves the game and the API on one port.

| Env var | Default | Meaning |
|---|---|---|
| `PORT` | 8787 | HTTP/WS port |
| `GW_SECRET` | random | HMAC secret for auth tokens. **Set this in prod**, or tokens break on restart |
| `GW_DB` | `server/data/galaxy-wars.db` | SQLite file |
| `VITE_SERVER_URL` | same origin | Server URL baked into native builds |

## Phone builds (Capacitor)

```bash
cd client
VITE_SERVER_URL=https://your-server npm run build
npx cap add ios && npx cap add android   # first time only
npx cap sync
npx cap open ios        # Xcode → run on device
npx cap open android    # Android Studio → run on device
```

**Testing on a phone over the LAN:** Run `npm run dev`, then open `http://<your-computer-ip>:5173` in
the phone's browser. You can also build the native app and set the server URL on the login screen under
**Server**.

## Controls

- **Fly:** Tap or hold on space.
- **Target:** Tap an enemy to lock it. Double-tap to lock it and attack.
- **Combat:** The big button toggles lasers. The ammo button cycles x1/x2/x3. Rocket and boost have
  cooldowns.
- **Portals:** **Jump** appears when you're near a portal.
- **Minimap:** Tap it to autopilot.
- **Desktop:** Space attacks, 1 fires a rocket, 2 boosts, J jumps.

## Tests

```bash
npm test             # formulas + server integration (register, login, WS join, combat, shop, PvP rules)
npm run typecheck
```

## Deploy

`docker build -t galaxy-wars . && docker run -p 8787:8787 -e GW_SECRET=... -v gw:/app/server/data galaxy-wars`
