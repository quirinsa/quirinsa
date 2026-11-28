# Galaxy Wars — Publishing Handoff

This is the checklist for whoever takes over store publishing (Cowork). The code side is prepared. Items
marked **☐ TODO** need a decision, an account or an asset from the publisher.

| | |
|---|---|
| App name | Galaxy Wars |
| Bundle ID / package | `app.quirinsa.galaxywars` (in `client/capacitor.config.ts`). **Change it before the first upload if it should live under a company domain. It can't be changed afterwards.** |
| Tech | Capacitor 8 shell around a WebGL (PixiJS) game. Node.js game server over WebSocket. |
| Platforms | iOS 15+ and Android 8+ (API 26+) |
| Orientation | Landscape and portrait (landscape recommended) |

---

## 1. Host the game server first

The app can't connect to a laptop. It needs a public `https://` / `wss://` server.

The ready-made config is for Fly.io, in `fly.toml`. Any Docker host works.

```bash
cd galaxy-wars
fly launch --no-deploy --copy-config
fly volumes create gw_data --size 1
fly secrets set GW_SECRET=$(openssl rand -hex 32) GW_ADMIN_KEY=$(openssl rand -hex 16)
fly deploy
curl https://<app>.fly.dev/health          # → {"ok":true,...}
```

- ☐ **TODO: production URL**, e.g. `https://play.galaxywars.app`. A custom domain is optional but nicer.
- `GW_SECRET` signs login tokens. Never change it after launch, or every player gets logged out.
- `GW_ADMIN_KEY` gives access to moderation reports: `GET /api/admin/reports` with header `x-admin-key: <key>`.
- **Backups:** the SQLite database lives on the volume at `/data/galaxy-wars.db`. Set up daily volume
  snapshots (`fly volumes snapshots`).

The legal pages are served by the game server at:
- `https://<server>/privacy.html`
- `https://<server>/terms.html`
- `https://<server>/support.html`

Use these as the **Privacy Policy URL** and **Support URL** in App Store Connect and Play Console.

- ☐ **TODO: fill in the placeholders** in `client/public/privacy.html`, `terms.html` and `support.html`
  (highlighted yellow): company name and address, support email, date.

## 2. Build the native projects

```bash
cd galaxy-wars
npm install
cd client
VITE_SERVER_URL=https://<production-server> npm run build
npx cap add ios
npx cap add android
npm run cap:assets          # generates icons + splash from client/resources/
npx cap sync
npx cap open ios            # → Xcode
npx cap open android        # → Android Studio
```

Re-run `VITE_SERVER_URL=… npm run build && npx cap sync` before every release build.

### iOS (Xcode)

- **Signing & Capabilities:** select the team and keep automatic signing.
- **General:**
  - Display Name: `Galaxy Wars`.
  - Version starts at `1.0.0`. Build number goes up by 1 for every upload.
  - Minimum iOS: 15.0.
- **Deployment Info:** Requires full screen = ON. Status bar: hidden.
- **Info.plist:** add `ITSAppUsesNonExemptEncryption` = `NO`. The game only uses standard HTTPS/TLS.
- **Archive:** Product → Archive → Distribute → App Store Connect → upload. Test via TestFlight first.

### Android (Android Studio)

- Set `versionCode` and `versionName` in `android/app/build.gradle`.
- Build → Generate Signed Bundle (AAB) with a new upload keystore.
- ☐ **TODO: store the keystore and its passwords safely.** If they're lost, updates become impossible.
- Upload to Play Console → Internal testing first.

## 3. Store listing content

### App Store Connect

- **Category:** Games → Action (secondary: Games → Role Playing).
- **Age rating questionnaire:**
  - Cartoon or Fantasy Violence: **Infrequent/Mild**. It's space combat with ship explosions and no gore.
  - User-generated content: **Yes**. Players can chat with each other.
  - Unrestricted web access: No.
  - **Expected rating: 12+**, because of unmoderated real-time chat between players.
- **Privacy "nutrition label"** (no tracking, no third-party SDKs):

  | Data type | Collected | Linked to the user | Used for tracking | Purpose |
  |---|---|---|---|---|
  | Contact info | No | — | — | — |
  | User ID (pilot name) | Yes | Yes | No | App functionality |
  | Gameplay content (progress) | Yes | Yes | No | App functionality |
  | Other user content (chat, reports) | Yes | Yes | No | App functionality |
  | Diagnostics | No (for now) | — | — | — |

- **Encryption:** exempt (standard HTTPS only).

### App Review notes (paste and adapt)

> Galaxy Wars is a real-time multiplayer space combat game.
>
> **Demo account:** username `☐`, password `☐`. You can also create a new pilot on the first screen.
>
> **User-generated content (Guideline 1.2):** chat messages and pilot names are filtered for objectionable
> words. Tap any name in chat to Mute/Block that player or Report them, with a reason. Reports are stored
> and reviewed by moderators. New users must accept the Terms of Service (zero tolerance for abusive
> content) at sign-up. Support contact: see the Support URL.
>
> **Account deletion (Guideline 5.1.1(v)):** Menu (☰) → Settings → Delete account. This permanently
> removes the account and all data immediately.
>
> No in-app purchases in this version.

- ☐ **TODO: create the demo account** on the production server before submitting. Don't use a personal
  account.

### Google Play Console

- **Data safety:** same answers as the Apple label. Data is encrypted in transit (yes). Users can request
  deletion (yes, in-app, plus the Support page).
- **Content rating (IARC):** violence = fantasy, mild. User interaction = yes (chat).
- **Target audience:** 13+.

### Screenshots and marketing

- **iPhone 6.9"** screenshots, required for new apps: 1320×2868 portrait or 2868×1320 landscape. iPad
  screenshots are only needed if iPad is supported. Capacitor builds universal apps by default, so either
  supply iPad screenshots or restrict the app to iPhone in Xcode.
- **Play:** at least 2 phone screenshots, plus a 512×512 icon (use `client/resources/icon-only.png`
  scaled down) and a 1024×500 feature graphic.
- ☐ **TODO: capture screenshots** from a real device or simulator: combat with lasers, hangar, missions
  tab, Rift PvP. Ask the dev side if you'd like them generated automatically.
- **Suggested subtitle (30 chars):** `Real-time space MMO battles`.
- **Keywords idea:** space, shooter, mmo, multiplayer, pvp, spaceship, galaxy, sci-fi, online, battle.

## 4. Release checklist

- [ ] Production server deployed, `/health` OK, backups on
- [ ] Legal page placeholders filled in
- [ ] Bundle ID final
- [ ] Client built with the production `VITE_SERVER_URL`
- [ ] Icons and splash generated (`npm run cap:assets`)
- [ ] TestFlight / Internal testing build played on a real device (performance OK, no overheating)
- [ ] Demo account created
- [ ] Store metadata, privacy label / data safety, age rating, screenshots
- [ ] Submitted for review

## 5. Known limitations for v1.0 review

- **No password reset by email.** Support handles it manually (as stated on the Support page).
- **No in-app purchases yet.** When they're added (RevenueCat is planned), update the privacy label and
  the review notes.
