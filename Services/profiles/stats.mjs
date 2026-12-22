// Statistics and match history (phase 18.1). Results arrive from the results service, possibly more than once; each (match, player) pair is applied once, in one transaction.
import { DatabaseSync } from 'node:sqlite';
import { fail } from '../shared/errors.mjs';
export class StatsService {
  constructor({ db = new DatabaseSync(':memory:'), cache = new Map(), now = Date.now } = {}) {
    Object.assign(this, { db, cache, now });
    db.exec(`CREATE TABLE IF NOT EXISTS applied(match TEXT NOT NULL, account TEXT NOT NULL, PRIMARY KEY(match, account));
      CREATE TABLE IF NOT EXISTS stats(account TEXT NOT NULL, scope TEXT NOT NULL, mode TEXT NOT NULL, matches INTEGER NOT NULL DEFAULT 0, wins INTEGER NOT NULL DEFAULT 0, elims INTEGER NOT NULL DEFAULT 0, deaths INTEGER NOT NULL DEFAULT 0, seconds INTEGER NOT NULL DEFAULT 0, top10 INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(account, scope, mode));
      CREATE TABLE IF NOT EXISTS streaks(account TEXT PRIMARY KEY, cur INTEGER NOT NULL DEFAULT 0, best INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS history(id INTEGER PRIMARY KEY AUTOINCREMENT, account TEXT NOT NULL, match TEXT NOT NULL, mode TEXT NOT NULL, placement INTEGER NOT NULL, elims INTEGER NOT NULL, seconds INTEGER NOT NULL, at INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS history_by_account ON history(account, id DESC);
      CREATE TABLE IF NOT EXISTS privacy(account TEXT PRIMARY KEY, hide_stats INTEGER NOT NULL DEFAULT 0, hide_online INTEGER NOT NULL DEFAULT 0);`);
  }
  tx(fn) { this.db.exec('BEGIN IMMEDIATE'); try { const r = fn(); this.db.exec('COMMIT'); return r; } catch (e) { this.db.exec('ROLLBACK'); throw e; } }
  q(s, ...a) { return this.db.prepare(s).get(...a); } run(s, ...a) { return this.db.prepare(s).run(...a); }
  /** rows: { account, placement, elims, seconds }. mode and season come from the match. Custom and practice matches are never counted. */
  ingest({ match, mode, season, at = this.now() }, rows) {
    if (!['solo', 'duo', 'squad', 'teambattle'].includes(mode)) return { applied: 0, skipped: rows.length };
    return this.tx(() => {
      let applied = 0;
      for (const r of rows) {
        if (!this.run('INSERT OR IGNORE INTO applied VALUES(?,?)', match, r.account).changes) continue;
        const win = r.placement === 1 ? 1 : 0, t10 = r.placement <= 10 ? 1 : 0;
        for (const scope of ['life', `season:${season}`]) for (const m of [mode, 'all']) {
          this.run('INSERT OR IGNORE INTO stats(account,scope,mode) VALUES(?,?,?)', r.account, scope, m);
          this.run('UPDATE stats SET matches=matches+1, wins=wins+?, elims=elims+?, deaths=deaths+?, seconds=seconds+?, top10=top10+? WHERE account=? AND scope=? AND mode=?', win, r.elims, win ? 0 : 1, r.seconds, t10, r.account, scope, m);
        }
        this.run('INSERT OR IGNORE INTO streaks(account) VALUES(?)', r.account);
        this.run(win ? 'UPDATE streaks SET cur=cur+1, best=MAX(best,cur+1) WHERE account=?' : 'UPDATE streaks SET cur=0 WHERE account=?', r.account);
        this.run('INSERT INTO history(account,match,mode,placement,elims,seconds,at) VALUES(?,?,?,?,?,?,?)', r.account, match, mode, r.placement, r.elims, r.seconds, at);
        this.drop(r.account); applied++;
      }
      return { applied, skipped: rows.length - applied };
    });
  }
  drop(account) { for (const k of [...this.cache.keys()]) if (k.startsWith(`${account}|`)) this.cache.delete(k); }
  erase(account) { for (const t of ['applied', 'stats', 'streaks', 'history', 'privacy']) this.run(`DELETE FROM ${t} WHERE account=?`, account); this.drop(account); }
  scan(account) { return ['applied', 'stats', 'streaks', 'history', 'privacy'].reduce((n, t) => n + this.q(`SELECT COUNT(*) AS n FROM ${t} WHERE account=?`, account).n, 0); }
  setPrivacy(account, p) { this.run('INSERT INTO privacy(account) VALUES(?) ON CONFLICT DO NOTHING', account); this.run('UPDATE privacy SET hide_stats=?, hide_online=? WHERE account=?', p.hideStats ? 1 : 0, p.hideOnline ? 1 : 0, account); this.drop(account); }
  privacy(account) { const p = this.q('SELECT * FROM privacy WHERE account=?', account); return { hideStats: !!p?.hide_stats, hideOnline: !!p?.hide_online }; }
  /** Others see nothing but the fact that the profile is private. The owner always sees everything. */
  stats(viewer, account, scope = 'life') {
    if (viewer !== account && this.privacy(account).hideStats) return { private: true };
    const key = `${account}|${scope}`, hit = this.cache.get(key); if (hit) return hit;
    const rows = this.db.prepare('SELECT * FROM stats WHERE account=? AND scope=?').all(account, scope), by = Object.fromEntries(rows.map((r) => [r.mode, { matches: r.matches, wins: r.wins, elims: r.elims, deaths: r.deaths, seconds: r.seconds, top10: r.top10, kd: +(r.elims / Math.max(1, r.deaths)).toFixed(2), winRate: r.matches ? +(r.wins / r.matches).toFixed(4) : 0 }]));
    const fav = Object.entries(by).filter(([m]) => m !== 'all').sort((a, b) => b[1].matches - a[1].matches || (a[0] < b[0] ? -1 : 1))[0]?.[0] ?? null, st = this.q('SELECT cur, best FROM streaks WHERE account=?', account) ?? { cur: 0, best: 0 };
    const out = { private: false, modes: by, favouriteMode: fav, winStreak: st.cur, bestWinStreak: st.best }; this.cache.set(key, out); return out;
  }
  history(viewer, account, { cursor = null, limit = 20 } = {}) {
    if (viewer !== account && this.privacy(account).hideStats) return { private: true, items: [], next: null };
    limit = Math.max(1, Math.min(50, Math.floor(limit))); const before = cursor === null ? 9e15 : Number(cursor); if (!Number.isFinite(before)) fail(400, 'bad_cursor');
    const items = this.db.prepare('SELECT id, match, mode, placement, elims, seconds, at FROM history WHERE account=? AND id<? ORDER BY id DESC LIMIT ?').all(account, before, limit + 1), more = items.length > limit; if (more) items.pop();
    return { private: false, items: items.map(({ id, ...r }) => r), next: more ? String(items.at(-1).id) : null };
  }
}
