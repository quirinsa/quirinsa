import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { normalizeProfile } from './game/progress';
import { FACTIONS, STARTER, type FactionId, type LeaderboardRow, type PilotProfile } from '@gw/shared';

export interface UserRow {
  id: number;
  username: string;
  pass: string;
  salt: string;
  faction: FactionId;
}

export interface SavedPilot {
  profile: PilotProfile;
  sector: string;
  x: number;
  y: number;
}

/** Thin persistence layer. Swap for Postgres later by keeping this interface. */
export class Db {
  private db: DatabaseSync;

  constructor(file: string) {
    if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
    this.db = new DatabaseSync(file);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL UNIQUE COLLATE NOCASE,
        pass TEXT NOT NULL,
        salt TEXT NOT NULL,
        faction TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS pilots (
        user_id INTEGER PRIMARY KEY REFERENCES users(id),
        data TEXT NOT NULL,
        sector TEXT NOT NULL,
        x REAL NOT NULL,
        y REAL NOT NULL,
        level INTEGER NOT NULL DEFAULT 1,
        xp INTEGER NOT NULL DEFAULT 0,
        honor INTEGER NOT NULL DEFAULT 0,
        kills INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS pilots_xp ON pilots(xp DESC);
      CREATE TABLE IF NOT EXISTS reports (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        reporter_id INTEGER NOT NULL,
        reported_name TEXT NOT NULL,
        reason TEXT NOT NULL,
        context TEXT,
        created_at INTEGER NOT NULL
      );
    `);
  }

  findUser(username: string): UserRow | undefined {
    return this.db.prepare('SELECT id, username, pass, salt, faction FROM users WHERE username = ?').get(username) as
      | UserRow
      | undefined;
  }

  createUser(username: string, pass: string, salt: string, faction: FactionId): PilotProfile {
    const res = this.db
      .prepare('INSERT INTO users (username, pass, salt, faction, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(username, pass, salt, faction, Date.now());
    const id = Number(res.lastInsertRowid);
    const profile = {
      id,
      name: username,
      faction,
      level: 1,
      xp: 0,
      credits: STARTER.credits,
      aether: STARTER.aether,
      honor: 0,
      kills: 0,
      ship: STARTER.ship,
      ownedShips: [STARTER.ship],
      items: { ...STARTER.items },
      loadout: { lasers: [...STARTER.loadout.lasers], gens: [...STARTER.loadout.gens] },
      ammo: { ...STARTER.ammo },
    } as PilotProfile;
    normalizeProfile(profile, id);
    profile.tutorial = 0;
    const home = FACTIONS[faction].homeSector;
    this.savePilot({ profile, sector: home, x: -1, y: -1 });
    return profile;
  }

  loadPilot(userId: number): SavedPilot | undefined {
    const row = this.db.prepare('SELECT data, sector, x, y FROM pilots WHERE user_id = ?').get(userId) as
      | { data: string; sector: string; x: number; y: number }
      | undefined;
    if (!row) return undefined;
    return { profile: JSON.parse(row.data), sector: row.sector, x: row.x, y: row.y };
  }

  savePilot(p: SavedPilot) {
    const pr = p.profile;
    this.db
      .prepare(
        `INSERT INTO pilots (user_id, data, sector, x, y, level, xp, honor, kills, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET data=excluded.data, sector=excluded.sector, x=excluded.x, y=excluded.y,
           level=excluded.level, xp=excluded.xp, honor=excluded.honor, kills=excluded.kills, updated_at=excluded.updated_at`,
      )
      .run(pr.id, JSON.stringify(pr), p.sector, p.x, p.y, pr.level, pr.xp, pr.honor, pr.kills, Date.now());
  }

  /** Permanently removes a user and their pilot (App Store account-deletion requirement). */
  deleteUser(userId: number) {
    this.db.prepare('DELETE FROM pilots WHERE user_id = ?').run(userId);
    this.db.prepare('DELETE FROM reports WHERE reporter_id = ?').run(userId);
    this.db.prepare('DELETE FROM users WHERE id = ?').run(userId);
  }

  findUserById(id: number): UserRow | undefined {
    return this.db.prepare('SELECT id, username, pass, salt, faction FROM users WHERE id = ?').get(id) as UserRow | undefined;
  }

  addReport(reporterId: number, reportedName: string, reason: string, context: string) {
    this.db
      .prepare('INSERT INTO reports (reporter_id, reported_name, reason, context, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(reporterId, reportedName.slice(0, 32), reason.slice(0, 200), context.slice(0, 2000), Date.now());
  }

  reports(limit = 100) {
    return this.db.prepare('SELECT * FROM reports ORDER BY created_at DESC LIMIT ?').all(limit);
  }

  leaderboard(limit = 50): LeaderboardRow[] {
    const rows = this.db
      .prepare(
        `SELECT u.username AS name, u.faction AS faction, p.level, p.xp, p.honor, p.kills
         FROM pilots p JOIN users u ON u.id = p.user_id ORDER BY p.xp DESC LIMIT ?`,
      )
      .all(limit) as unknown as LeaderboardRow[];
    return rows;
  }

  close() {
    this.db.close();
  }
}
