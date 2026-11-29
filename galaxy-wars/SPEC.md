# Galaxy Wars — Game & Technical Spec

Status: v0.1 (MVP). Owner: Quirin. Last updated: 2026-11-28.

Galaxy Wars is an original, real-time, top-down space MMO for iOS and Android. It belongs to the
browser-era "space MMO" genre: you pilot a ship across sectors, fight alien NPCs and pilots
from rival factions, collect loot and upgrade your ship. All names, factions, ships, enemies, maps
and art are original to this project.

---

## 1. Pillars

1. **Instant action on a phone.** Log in and you're shooting something within 20 seconds. One-thumb
   play: tap or hold to fly, tap an enemy to lock it, tap Attack.
2. **A world you share.** Every sector is one live server instance. Other pilots are real, and so are
   rival factions.
3. **A steady upgrade loop.** Kill → credits/XP → better lasers and shields → bigger enemies → better
   ships.
4. **Looks great with no art pipeline.** Neon vector look, additive glow, parallax nebulae. Every
   texture is generated at runtime, so the app stays small and quick to change.

## 2. Core loop

```
 fly ─► find target ─► lock + fire ─► kill ─► credits / aether / XP / honor
  ▲                                                         │
  └──── tougher sector ◄── upgrade ship/lasers/shields ◄────┘
```

Session length: 3–15 minutes. Bonus boxes give you something to do between fights.

## 3. Factions

Each pilot picks a faction at sign-up. You can't change it. Players in the same faction can't damage
each other.

| Id | Name | Color | Flavor |
|---|---|---|---|
| `solari` | Solari Union | gold `#ffc94a` | Old-money trade empire, sun-forged hulls |
| `vex` | Vex Collective | magenta `#ff4fa3` | Hive-minded techno-anarchists |
| `nova` | Nova Dominion | cyan `#4ff0ff` | Militarist frontier republic |

## 4. World

Sectors are 8000 × 5000 units, with portals between them.

| Sector | Owner | PvP | Contents |
|---|---|---|---|
| Solari Prime | solari | no PvP near the base | Mites, Skarns, a few Reavers |
| Vex Hollow | vex | no PvP near the base | same |
| Nova Reach | nova | no PvP near the base | same |
| The Rift | contested | **full PvP** | Reavers, Wraiths, Hydra (boss), richer bonus boxes |

- **Home base station:** You spawn and respawn here. A 700-unit **safe zone** around it blocks all
  player damage, and NPCs won't follow you inside. You can only enter your own faction's home sector,
  plus the Rift.
- **Portals:** Fly within 220 units and tap **Jump** (a 1-second warp). Each home sector links to the
  Rift, and the Rift links back to all three home sectors. A Rift portal only lets you through if it
  leads to your own home sector.
- **Bonus boxes:** Fly over one to collect it. Each gives credits, aether or ammo. They respawn.

## 5. Ships & equipment

Ships move in a straight line to a destination at their speed. They face their direction of travel,
or their target while firing.

| Ship | Price | Hull | Laser slots | Generator slots | Speed |
|---|---|---|---|---|---|
| Sparrow | free | 4,000 | 1 | 1 | 320 |
| Falcon | 25,000 cr | 12,000 | 3 | 3 | 300 |
| Phantom | 5,000 ae | 20,000 | 5 | 4 | 345 |
| Warden | 20,000 ae | 48,000 | 8 | 8 | 270 |

| Item | Type | Price | Effect |
|---|---|---|---|
| PL-1 Pulse Laser | laser | 2,000 cr | 80 damage per shot |
| PL-2 Pulse Laser | laser | 12,000 cr | 120 damage per shot |
| PL-3 Prism Laser | laser | 1,500 ae | 170 damage per shot |
| SG-1 Shield Gen | generator | 4,000 cr | +2,000 shield |
| SG-2 Shield Gen | generator | 1,800 ae | +4,500 shield |

**Currencies:** **Credits** (cr) are the soft currency, earned from everything. **Aether** (ae) is
the hard currency. You earn it slowly in-game, and it's the future in-app purchase.

**Ammo** multiplies laser damage. Each shot uses one round.

| Ammo | Multiplier | Price |
|---|---|---|
| x1 | 1× | free, unlimited |
| x2 | 2× | 1,000 cr per 100 rounds |
| x3 | 3× | 300 ae per 100 rounds |

New pilots get a Sparrow, 1× PL-1, 1× SG-1, 2,000 credits and 100 rounds of x2.

## 6. Combat

- **Lasers:** Fire automatically at the locked target while Attack is on and the target is within
  650 units. One volley per second. Volley damage is the sum of the equipped lasers, times the ammo
  multiplier, times a random factor from 0.85 to 1.15.
- **Shields:** Absorb 80% of incoming damage until they're empty. After 5 seconds without taking
  damage, they regenerate 5% of max per second.
- **Hull repair:** After 10 seconds out of combat, the hull repairs 2% of max per second.
- **Rocket:** 1,200 damage, range 700, 4-second cooldown.
- **Boost:** +60% speed for 4 seconds, 18-second cooldown.
- **Death:** Your ship explodes and you respawn at your home base with full health. You keep your gear.
  The pilot who killed you earns honor.
- **PvP rules:** Players can damage each other only if they're in different factions and neither is
  in a safe zone. Same-faction damage is always off.

### Weapons & rockets (v0.2.5)

**Guns:** guns fire a volley every second at the selected target while Attack is on. Each gun has its own
optimal and max range. Damage is full up to optimal, falls linearly to 20% at max range, and is 0 beyond.

| Class | Damage type | Role | Example (dmg/s, range) |
|---|---|---|---|
| Pulse | energy | balanced | PL-1 80, 450–650 |
| Beam | energy | shield breaker (×1.6 vs shield, ×0.7 vs hull) | BL-1 90, 550–750 |
| Gatling | kinetic | close-range hull shredder (×0.7 vs shield, ×1.45 vs hull) | GC-1 125, 250–450 |
| Railgun | kinetic | long-range sniper | RG-1 105, 800–1000 |

**Rockets:** rockets are shop items that you buy in packs. The rocket button toggles auto-fire. While it's
on, the ship launches the selected type at the target whenever it's off cooldown and in range. Rockets are
real homing projectiles with speed, turn rate and fuel, so they can be dodged, outrun with boost, or
broken with flares.

| Rocket | Damage | Speed | Cooldown | Notes |
|---|---|---|---|---|
| Dart | 700 | 780 | 3 s | starter, about 9× a PL-1 volley |
| Hammer | 1,600 | 600 | 4 s | level 3, boost can outrun it |
| Cluster | 1,100 | 560 | 5 s | level 5, 280 area (60% to others) |
| Nova | 3,200 | 680 | 4 s | level 6, aether |
| Leviathan Torpedo | 8,000 | 330 | 9 s | level 8, aether, 160 area |

**Modules:** modules are active buttons with a cooldown, limited by the ship's module slots (1/2/3/3).
Aegis Booster restores 60% shield. Repair Pulse repairs 35% hull over 5 s. Decoy Flares make incoming
rockets lose lock. Reavers and the Hydra fire rockets too.

**Part 2 additions:**
- **Point Defense PD-1/2/3:** a passive module that shoots down the nearest rocket flying at you (one per
  1.4 / 0.85 / 0.5 s, range 320 / 420 / 520).
- **Swarm Pod:** fires 6 fast mini-rockets. You can't outrun them, and they overwhelm low-tier point defense.
- **Cluster Rocket:** splits into 5 unguided bomblets near the target.
- **Starbreaker Nuke** (formerly the Torpedo): slow and huge, and easy for point defense to shoot down.
- **Afterdrive A-1/A-2:** passive +10% / +18% speed. The only cost is the slot.
- **Phase Cloak:** an active module that makes you invisible to enemy pilots and aliens for 15 s. Firing
  breaks it.
- **Ship roles:** Sparrow (Scout), Wasp (Interceptor), Falcon (Fighter), Bastion (Tank), Phantom (Striker),
  Raptor (Gunship), Spectre (Stealth, 4 module slots), Warden (Cruiser).

**Map edge (v0.2.6):** past the sector edge is a radiation zone. It drains 5% of max hull per second for
every ship and ignores shields. Only the purchasable Radiation Shield buff (10 min) protects.

**Controls:** tapping an enemy only selects it. Attack starts guns, and the rocket button arms rockets.
"One-tap attack" stays available as a setting.

### NPCs

| NPC | Hull | Shield | Damage | Speed | Behavior | Reward (XP / cr / ae) |
|---|---|---|---|---|---|---|
| Mite | 500 | 200 | 25 | 280 | passive | 400 / 400 / 2 |
| Skarn | 1,400 | 1,000 | 70 | 300 | passive | 800 / 900 / 4 |
| Reaver | 8,000 | 4,000 | 170 | 260 | aggressive (450 range) | 3,200 / 3,500 / 15 |
| Wraith | 12,000 | 8,000 | 260 | 370 | aggressive (550 range) | 6,000 / 7,000 / 25 |
| Hydra | 60,000 | 30,000 | 520 | 210 | aggressive, boss | 25,000 / 40,000 / 150 |

**AI states:** wander → aggro (when attacked, or when an aggressive NPC sees a player in range) →
chase (orbit the target at about 300 units and fire once per second) → leash (return after 1,800
units or when the target is lost). NPCs avoid safe zones.

**Elites:** 2% of non-boss NPCs spawn as Elites. They glow gold, have 2× hull and shields, and give 5× rewards.
In home sectors, aggressive NPCs spawn at least 3,200 units from the station.

**Crits and streaks:** Lasers and rockets have a 10% chance to deal 1.5× damage. Kills within 12 seconds
of each other build a streak, worth +10% credits per kill, capped at +50%.

**Rookie protection:** In home sectors, players can't attack or be attacked by players of level 3 or below.

### Retention (v0.2)

- **Tutorial:** 5 steps, run on the server, with rewards: leave the station → grab a box → lock a target →
  destroy it → buy ammo.
- **Daily missions:** 3 per day, rolled per pilot by level from a pool, with one free swap. Rewards are
  credits and aether, claimed manually.
- **Login streak:** A 7-day reward cycle with aether on day 7, plus a +400 aether bonus every 28 days.
- **Achievements:** 16 achievements that pay aether and unlock titles, which show under your name.

### Progression

Level *n* needs `10,000 × (2^(n−1) − 1)` XP: level 2 at 10k, level 3 at 30k, level 4 at 70k, and so
on. The level cap for the MVP is 20. Honor comes from PvP kills (+100 per kill) and appears on the
leaderboard.


**What a level gives you (v0.2+):**
- **Unlocks:** Falcon at level 3, Phantom at level 6, Warden at level 10. PL-2 at level 4, PL-3 at level 7,
  SG-2 at level 5. The Rift opens at level 4. You buy items with currency, but your level must be high
  enough first.
- **Skill points:** 1 per level after level 1. They go into 8 skills: Gunnery (+5% damage per rank),
  Shield Tuning (+6% shield), Hull Plating (+6% hull), Engines (+3% speed), Repair Drones (+30% regen),
  Ordnance (+12% rocket damage, −8% cooldown), Salvage (+6% kill credits) and Fortune (+6% kill aether).
  Resetting all skills costs 100 aether.
- **Other effects:** harder daily missions, rookie PvP protection ending after level 3, achievements, and
  leaderboard rank.
## 7. Mobile UX

| Area | Element |
|---|---|
| Top-left | Pilot card: name, level, XP bar, credits, aether |
| Top-right | Minimap (tap to fly to a point), sector name |
| Bottom-left | Hull and shield bars, chat button |
| Bottom-center | Target frame: name, hull and shield |
| Bottom-right | **Attack** (large), Rocket, Boost, ammo cycle (x1/x2/x3), Jump (only near a portal) |
| Menu | Hangar (ship and loadout), Shop, Leaderboard, Settings |

- **Fly:** Tap empty space to fly there. Hold and drag to steer continuously.
- **Lock:** Tap an enemy to lock it. Double-tap to lock and start attacking.
- **Feel:** Haptics on hits (Capacitor Haptics), screen shake on big hits, floating damage numbers.
- **Layout:** Landscape and portrait both supported. The camera zoom adapts so the visible world area
  stays about the same on every device.

## 8. Technical architecture

```
┌────────────── Phone (iOS / Android) ───────────────┐        ┌──────────── Server (Node 22) ────────────┐
│ Capacitor shell (WKWebView / Android WebView)      │        │ HTTP: /api/register /api/login /api/me    │
│  ├─ PixiJS v8 (WebGL) world renderer, 60fps        │  REST  │       /api/leaderboard /health            │
│  ├─ DOM HUD + menus (crisp, accessible)            │◄──────►│ WS /ws?token=…  20 Hz authoritative tick  │
│  ├─ Net: WebSocket, snapshot interpolation (100ms) │   WS   │  World ─► Sector[] ─► Entities            │
│  └─ own-ship prediction + soft reconciliation      │◄──────►│  NPC AI, combat, loot, portals, chat      │
└────────────────────────────────────────────────────┘        │ SQLite (node:sqlite) users + pilots       │
          ▲ shared TS package: data tables, protocol,         │ autosave 30s + on disconnect              │
          └── math, formulas — identical on both ends ───────►└───────────────────────────────────────────┘
```

**Monorepo** (npm workspaces):

| Package | Role |
|---|---|
| `shared/` | Game data (ships, items, NPCs, sectors), protocol types, formulas. No dependencies. |
| `server/` | Node HTTP + `ws` server and the game simulation. Also serves the built web client. |
| `client/` | Vite + PixiJS app, Capacitor config for the iOS/Android builds. |

### Networking

- **Authority:** The server is authoritative. The client only sends *intents*: `move`, `target`,
  `attack`, `ability`, `ammo`, `jump`, `chat`, `buy`, `equip`, `ship`, `respawn`.
- **Snapshots:** 20 Hz per player, filtered by interest (entities within 2,200 units). Entity
  definitions go out once, when an entity enters view (`n`). After that, each snapshot carries compact
  arrays `[id, x, y, angle, hp%, shield%, flags]`, plus gone ids (`g`), effects (`fx`) and own stats
  (`me`).
- **Smoothing:** The client renders other entities 100 ms in the past and interpolates between
  snapshots. Your own ship is predicted locally and corrected softly toward the server position, or
  snapped if the error is over 250 units.
- **Format:** JSON for the MVP. It can move to a binary format (e.g. msgpack or a custom DataView) once
  profiling shows a need.

### Security & anti-cheat (MVP)

- **Passwords:** Hashed with scrypt and a per-user salt.
- **Auth tokens:** HMAC-SHA256 signed and stateless, valid for 30 days. Set the secret with the
  `GW_SECRET` environment variable.
- **Server-side validation:** Range, cooldown, ammo, prices, slot limits and faction rules are all
  checked on the server. Clients can't set positions directly.
- **Limits:** Messages are rate-limited per socket, and chat is capped at 140 characters.

### Persistence

| Table | Columns |
|---|---|
| `users` | id, username (unique, case-insensitive), pass_hash, salt, faction, created_at |
| `pilots` | user_id, level, xp, credits, aether, honor, kills, ship, owned_ships (JSON), items (JSON counts), loadout (JSON), ammo (JSON), sector, x, y |

The sector and position are saved, but pilots always respawn at base after a server restart.

### Scaling path (post-MVP)

1. Move sectors to separate worker threads or processes, with a gateway that routes sockets.
2. Swap SQLite for Postgres behind the existing `db.ts` interface, and add Redis for presence and chat.
3. Run horizontal shards ("servers"/worlds), as is common in the genre.

## 9. Monetization (post-MVP, designed in)

Aether packs through StoreKit / Play Billing (RevenueCat), a premium membership (+10% XP, auto-repair,
cosmetic ship skins), and a battle pass. No pay-to-win beyond what the genre accepts: aether buys time,
not exclusive power.

## 10. Roadmap

The detailed, prioritized backlog lives in **[ROADMAP.md](ROADMAP.md)**. Summary:

| Version | Scope |
|---|---|
| **v0.1 MVP (this build)** | Accounts, 4 sectors, 5 NPC types, PvE + PvP, lasers, ammo, rockets, boost, shields, shop, hangar, bonus boxes, chat, leaderboard, persistence, Capacitor config |
| v0.2 | Feel & first hour: sound, one-tap combat, tutorial, daily missions, aether economy fix |
| v0.3 | Progression depth: drones, more ships/items, upgrade levels, ore crafting, more sectors, quests |
| v0.4 | Social & conflict: clans, groups, faction war, world-boss events, Rift Gates |
| v0.5 | Launch readiness: hosting, Apple/Google sign-in, push, IAP, analytics, store builds |
| v1.0 | Live game: seasons/battle pass, sharding, anti-cheat, admin tools, localization |

## 11. Out of scope for the MVP

Audio, drones, clans, quests, trading between players, multiple servers/shards, IAP.
