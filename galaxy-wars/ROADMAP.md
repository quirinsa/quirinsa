# Galaxy Wars — Roadmap

Living backlog. `[x]` done · `[ ]` open. IDs (e.g. `UX-3`) are stable so they can be referenced in commits/PRs.
Priorities: **P0** = next sprint, **P1** = before store launch, **P2** = live-ops / post-launch.

All features are our own designs and names. Genre staples (drones, instanced waves, clans, upgrades) are
mechanics we implement in our own way. We don't copy content, names or art from any existing game.

---

## Milestones at a glance

| Version | Theme | Headline features |
|---|---|---|
| **v0.1** ✅ | MVP | Accounts, 4 sectors, PvE/PvP, lasers/ammo/rockets/boost, shop, hangar, chat, leaderboard |
| **v0.2** ✅ | Feel & first hour | Sound, one-tap combat, tutorial, daily missions, aether economy fix |
| **v0.3** | Progression depth | Drones, more ships/items, upgrade levels, crafting from ore, extra sectors, quest chains |
| **v0.4** | Social & conflict | Clans, groups, faction war, world-boss events, Rift Gates (instanced waves) |
| **v0.5** | Launch readiness | Hosting, Apple/Google sign-in, push, IAP, analytics, store builds |
| **v1.0** | Live game | Seasons/battle pass, sharding, anti-cheat, events calendar, LiveOps tooling |

---

## v0.2 — Feel & first hour (P0)

### Audio & juice
- [x] **FX-1** Sound effects: lasers per ammo type, hits, shield hits, rockets, explosions, pickups, UI taps, level-up
- [x] **FX-2** Music: calm home-sector track, combat layer that fades in, Rift/boss track
- [x] **FX-3** Critical hits (10% chance, ×1.5, big colored numbers)
- [x] **FX-4** Visible loot: credits/aether particles fly into your ship on a kill
- [x] **FX-5** Kill streaks ("Double / Triple / Rampage") with a small reward bonus
- [x] **FX-6** Level-up fanfare and full-screen flash; rank-up banner

### One-tap combat & clarity
- [x] **UX-1** Auto-target button (nearest hostile) + "next target" button
- [x] **UX-2** A single tap on an enemy locks *and* attacks (setting to keep the old two-step mode)
- [x] **UX-3** Laser-range ring around your ship while a target is locked; "Out of range" hint
- [x] **UX-4** Threat colors for NPC names relative to your ship (green/yellow/red/skull)
- [x] **UX-5** Off-screen indicators: attackers (red), portals (blue), base (faction color)
- [x] **UX-6** "Fly to base" / "Fly to portal" quick actions; long-press a portal on the minimap
- [x] **UX-7** Death recap: killer, damage taken/dealt, and a tip on what to upgrade
- [x] **UX-8** "Next upgrade" hint: pulsing shop icon when an impactful item is affordable
- [x] **UX-9** Control options: virtual joystick mode, left-handed layout, UI scale slider
- [x] **UX-10** Landscape login fits on one screen (currently scrolls)

### Onboarding
- [x] **ON-1** Guided 2-minute tutorial: fly → collect box → lock → first kill → buy first upgrade
- [x] **ON-2** Contextual tips the first time something happens (first portal, first PvP, first death)
- [x] **ON-3** Starter safety: new pilots (level 1–3) are immune to PvP in home sectors

### Retention basics
- [x] **RT-1** Daily missions (3 per day, rerollable once): kill X, collect Y, deal Z damage in the Rift
- [x] **RT-2** Login streak with escalating rewards (aether on day 7, a cosmetic on day 28)
- [x] **RT-3** Achievements with titles shown next to your name

### Economy
- [x] **EC-1** Rebalance aether: Phantom currently costs ~1,000+ kills. Target ~1–2 weeks of casual play
- [x] **EC-2** Rare elite NPC variants (gold glow, ×5 rewards, 2% spawn) for unpredictable rewards
- [x] **EC-3** Economy telemetry: track credits/aether earned and spent per hour to tune drop rates

---

## v0.3 — Progression depth (P1)

- [ ] **PR-1** **Drones**: up to 8 companions orbiting your ship; each holds a laser or shield gen; drone levels from use; formations (attack / defense / speed)
- [ ] **PR-2** **Companion bot**: AI helper that auto-collects boxes, auto-loots and guards you (fuel-based)
- [ ] **PR-3** More ships (8–10 total) with roles: tank, DPS, speed, support (repair beam), stealth
- [ ] **PR-4** More equipment: engines (+speed), repair bots, cloaking device, auto-rocket launcher, jump drive (jump to base from anywhere, with a cooldown)
- [ ] **PR-5** More ammo and ordnance: armor-piercing, shield-drain, EMP (drops targets), mines, smart bombs, AoE rockets
- [ ] **PR-6** Item upgrade levels (+1 to +16) with rising cost and failure chance; protection scrolls
- [ ] **PR-7** **Ore & crafting**: mine asteroids → refine at your station's Forge (timed production queue) → craft ammo or upgrade materials
- [x] **PR-8** Pilot skill tree (skill points per level): damage, shields, hull, speed, regen, rockets, credits, aether — plus level gates for ships, gear and The Rift
- [ ] **PR-9** Military ranks from combined XP, honor and kills, with an insignia shown on your nameplate
- [ ] **PR-10** More sectors: a 2nd and 3rd sector per faction (PvE gating by level), plus a neutral trade hub with no PvP
- [ ] **PR-11** Quest chains with story text per faction (lore, recurring characters)
- [ ] **PR-12** Item rarity tiers (common → legendary) from rare drops and boss loot

---

## v0.4 — Social & conflict (P1)

- [ ] **SO-1** **Clans**: create/join, tag on nameplate, roles, clan chat, clan bank, clan level and perks
- [ ] **SO-2** Groups (up to 8): shared XP, group chat, group markers on the minimap, member HP bars
- [ ] **SO-3** Friends list, private messages — *block/report + profanity filter ✅ done*
- [ ] **SO-4** Minimap ping ("attack here", "help")
- [ ] **WAR-1** **Faction war**: Rift kills and objectives score faction points; the weekly winner gets +10% XP/credits for everyone
- [ ] **WAR-2** Capturable Rift outposts (clan-owned; tax income; sieges on a schedule)
- [ ] **WAR-3** Bounties: put credits on a pilot; whoever kills them collects
- [ ] **EV-1** **World-boss events** on a schedule (Hydra at fixed times) with server-wide alerts and damage-share loot
- [ ] **EV-2** **Rift Gates**: instanced wave dungeons (solo/group) with gate parts collected from drops; escalating waves and a boss; big loot
- [ ] **EV-3** Faction invasions: NPC armies attack a home base; defenders get rewards
- [ ] **EV-4** Limited-time events (double XP weekend, holiday NPCs)
- [ ] **TR-1** Player market or auction house (aether-taxed) and/or direct trade, with anti-RMT limits

---

## Open decisions (discuss separately)

- [ ] **BIZ-1** Legal: reuse the legal pages and setup from the Speed Widget repo; company "QT Studio" (may publish under BodyFast)
- [ ] **BIZ-2** Analytics and behavior tracking plan, plus a consent flow (ATT on iOS, GDPR consent)
- [ ] **BIZ-3** Monetization design: premium-currency catalog, starter packs, personalized offers, churn-prevention triggers. Must stay within App Store / Play rules and EU consumer law (show real prices, disclose loot-box odds, protect minors)
- [ ] **BIZ-4** Final brand name and bundle ID (check store availability first)

## v0.5 — Launch readiness (P1)

- [ ] **OPS-1** *(fly.toml + Dockerfile ready)* Hosted server (Fly.io / Railway / VPS) with TLS → `wss://`; health checks and auto-restart
- [ ] **OPS-2** Postgres and migrations; nightly backups
- [ ] **OPS-3** Crash/error reporting (Sentry/Crashlytics), server logs, uptime alerts
- [ ] **ACC-1** Sign in with Apple / Google; guest play → upgrade to an account; password reset — *account deletion ✅ done*
- [x] **ACC-2** Name moderation, terms, privacy policy, age rating questionnaire (answers in PUBLISHING.md)
- [ ] **PUSH-1** Push notifications: boss event starting, base under attack, daily missions reset, friend online
- [ ] **IAP-1** Aether packs via RevenueCat; first-purchase bonus; receipt validation server-side
- [ ] **IAP-2** Premium membership (+XP, auto-repair, cosmetic badge); never exclusive power
- [ ] **AN-1** Analytics (GA4/Firebase): funnel, D1/D7/D30 retention, session length, economy sinks/sources
- [ ] **AN-2** Remote config / A/B tests for drop rates, prices, tutorial variants
- [ ] **APP-1** *(icon + splash ✅)* App icons, splash screens, store screenshots and trailer, ASO metadata
- [x] **APP-2** Device performance pass: 60fps on mid-range Android; quality setting (particles, glow, resolution)
- [ ] **APP-3** Reconnect resilience: resume after app backgrounding, network switches (Wi-Fi ↔ LTE)

---

## v1.0 — Live game (P2)

- [ ] **LIVE-1** Seasons (8–10 weeks) with battle pass (free + premium track, cosmetics)
- [ ] **LIVE-2** Cosmetics: ship skins, laser colors, engine trails, nameplate frames
- [ ] **LIVE-3** Weekly leaderboards with resets and rewards (XP, honor, boss damage, clan)
- [ ] **SCALE-1** Sector-per-worker architecture, then multiple world shards with server select
- [ ] **SCALE-2** Binary network protocol, delta compression, load tests (500+ concurrent per shard)
- [ ] **SEC-1** Anti-cheat telemetry (impossible movement, fire-rate anomalies, bot detection), reporting and ban tools
- [ ] **TOOL-1** Admin dashboard: player lookup, grant/revoke items, mute/ban, event scheduler, economy graphs
- [ ] **LOC-1** Localization (EN, DE first; then FR/ES/PT/IT)

---

## MMORPG gap analysis — where we stand

| Pillar | Have now | Missing |
|---|---|---|
| **Persistent world** | 4 sectors, persistence | More sectors, neutral hub, lore, world events |
| **Character progression** | Levels, ships, items | Skill tree, ranks, upgrade levels, rarity, drones |
| **Combat depth** | Lasers, 3 ammo, rocket, boost | Ammo/ordnance variety, cloak/EMP/mines, roles, crits |
| **PvE content** | 5 NPCs, 1 boss | Quests, instanced waves, invasions, elites, bosses with mechanics |
| **PvP purpose** | Honor, leaderboard | Faction war, outposts, bounties, ranks, seasons |
| **Social** | Global chat | Clans, groups, friends, PMs, pings, clan wars |
| **Economy** | Credits/aether, shop | Crafting, sinks, market/trade, telemetry |
| **Retention loops** | — | Dailies, streaks, achievements, events, battle pass |
| **Identity** | Faction, name | Ranks, titles, clan tag, cosmetics |
| **Operations** | Local server, SQLite | Hosting, moderation, analytics, anti-cheat, admin tools |

## Genre staples we haven't built yet

These are the mechanics players of classic browser space MMOs expect. We build each one as our own design:

- [ ] Drones with formations, plus a companion bot (PR-1, PR-2)
- [ ] Large sector network with level-gated PvE maps and lower-level PvP zones (PR-10)
- [ ] Instanced wave gates assembled from collected parts (EV-2)
- [ ] Ore mining → refining production queue → upgrades (PR-7)
- [ ] Wide ammo/rocket/mine/smart-bomb arsenal and utility CPUs (cloak, auto-rocket, jump) (PR-4, PR-5)
- [ ] Military ranks and insignias driven by honor (PR-9)
- [ ] Clans with clan-owned stations and scheduled sieges (SO-1, WAR-2)
- [ ] Item upgrading with risk (PR-6), time-limited boosters, premium membership (IAP-2)
- [ ] Quests and scheduled events, invasions (PR-11, EV-1, EV-3, EV-4)
- [ ] Auction/market (TR-1)
- [ ] Multiple game servers (SCALE-1)
