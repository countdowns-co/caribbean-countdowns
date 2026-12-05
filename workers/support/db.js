/* Data access for the support Worker (Cloudflare D1). Every query is a prepared statement. */
const MODES = ['approve', 'auto'];
export const DAILY_CAP = 300;

export async function getSettings(db) {
  const out = { mode: 'approve', banned: [] };
  const { results } = await db.prepare('SELECT key, value FROM settings').all();
  for (const r of results) {
    if (r.key === 'mode' && MODES.includes(r.value)) out.mode = r.value;
    if (r.key === 'banned') { try { const a = JSON.parse(r.value); if (Array.isArray(a)) out.banned = a; } catch { /* keep [] */ } }
  }
  return out;
}

export async function insertDevice(db, day, hash) {
  const r = await db.prepare('INSERT OR IGNORE INTO devices (day, hash) VALUES (?, ?)').bind(day, hash).run();
  return r.meta.changes === 1;
}

export async function useNonce(db, nonce, day) {
  const r = await db.prepare('INSERT OR IGNORE INTO nonces (nonce, day) VALUES (?, ?)').bind(nonce, day).run();
  return r.meta.changes === 1;
}

export async function insertWord(db, { word, lang, day, status, now }) {
  const at = new Date(now).toISOString();
  await db.prepare('INSERT INTO words (word, lang, day, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(word, lang, day, status, at, at).run();
}

export async function countToday(db, day) {
  const r = await db.prepare('SELECT COUNT(*) AS n FROM words WHERE day = ?').bind(day).first();
  return r ? r.n : 0;
}

export async function wall(db) {
  const head = await db.prepare("SELECT COUNT(*) AS total, MIN(day) AS since FROM words WHERE status = 'approved'").first();
  const { results } = await db.prepare(
    "SELECT word AS w, COUNT(*) AS n FROM words WHERE status = 'approved' GROUP BY word ORDER BY n DESC, word ASC LIMIT 60",
  ).all();
  return { total: head ? head.total : 0, since: head && head.total ? head.since : null, words: results.map((r) => ({ w: r.w, n: r.n })) };
}

export async function purge(db, now) {
  const day = (ms) => new Date(ms).toISOString().slice(0, 10);
  const iso = (ms) => new Date(ms).toISOString();
  const D = 86400000;
  await db.prepare('DELETE FROM devices WHERE day < ?').bind(day(now - D)).run();
  await db.prepare('DELETE FROM nonces WHERE day < ?').bind(day(now - D)).run();
  await db.prepare("DELETE FROM words WHERE status = 'pending' AND created_at < ?").bind(iso(now - 60 * D)).run();
  await db.prepare("DELETE FROM words WHERE status = 'rejected' AND updated_at < ?").bind(iso(now - 30 * D)).run();
}
