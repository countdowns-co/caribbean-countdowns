/* Approval tool for the support wall (the owner runs it through scripts/support-words.mjs).
 * run(argv, exec, out, now) → exit code. `exec(sql)` returns rows (array). Only normalized words
 * (letters, apostrophe, hyphen) are ever put into SQL, and quotes are doubled. */
import { normalizeWord, isBanned } from './words.js';

const HELP = [
  'Commandes : list | approve <mots…> | approve --clean | reject <mots…> | remove <mots…> | ban <mot> | mode approve|auto | stats',
  '  list            mots en attente, groupés ([interdit] = mot de la liste interdite)',
  '  remove          retire du mur un mot déjà approuvé (reject ne touche que les mots en attente)',
  '  approve --clean approuve tout ce qui est en attente et absent de la liste interdite',
].join('\n');

const q = (s) => `'${String(s).replace(/'/g, "''")}'`;

async function bannedList(exec) {
  const rows = await exec("SELECT value FROM settings WHERE key = 'banned'");
  try { const a = JSON.parse(rows[0] ? rows[0].value : '[]'); return Array.isArray(a) ? a : []; } catch { return []; }
}

function normalizeAll(args, out) {
  const words = [];
  for (const a of args) {
    const w = normalizeWord(a);
    if (!w) { out(`Mot invalide ou refusé : ${a}`); return null; }
    words.push(w);
  }
  return words;
}

export async function run(argv, exec, out, now = Date.now()) {
  const [cmd, ...args] = argv;
  const at = new Date(now).toISOString();
  const setStatus = (status, word, from = "= 'pending'") => exec(`UPDATE words SET status = '${status}', updated_at = ${q(at)} WHERE word = ${q(word)} AND status ${from}`);

  if (cmd === 'list') {
    const extra = await bannedList(exec);
    const rows = await exec("SELECT word, COUNT(*) AS n, GROUP_CONCAT(DISTINCT lang) AS langs FROM words WHERE status = 'pending' GROUP BY word ORDER BY n DESC, word ASC");
    if (!rows.length) { out('Aucun mot en attente.'); return 0; }
    for (const r of rows) out(`${r.word.padEnd(24)} ${String(r.n).padStart(4)}  ${r.langs}${isBanned(r.word, extra) ? '  [interdit]' : ''}`);
    return 0;
  }

  if (cmd === 'approve' && args[0] === '--clean') {
    const extra = await bannedList(exec);
    const rows = await exec("SELECT DISTINCT word FROM words WHERE status = 'pending' ORDER BY word");
    let n = 0;
    for (const r of rows) {
      const w = normalizeWord(r.word);
      if (!w || isBanned(w, extra)) continue;
      await setStatus('approved', w); n++;
    }
    out(`${n} mot(s) approuvé(s).`);
    return 0;
  }

  if (cmd === 'approve' || cmd === 'reject') {
    const words = normalizeAll(args, out);
    if (!words || !words.length) { if (words) out(HELP); return 1; }
    for (const w of words) await setStatus(cmd === 'approve' ? 'approved' : 'rejected', w);
    out(`${words.length} mot(s) ${cmd === 'approve' ? 'approuvé(s)' : 'rejeté(s)'}.`);
    return 0;
  }

  if (cmd === 'ban') {
    const words = normalizeAll(args.slice(0, 1), out);
    if (!words || !words.length) return 1;
    const list = await bannedList(exec);
    if (!isBanned(words[0], list.filter((x) => typeof x === 'string'))) {
      list.push(words[0]);
      await exec(`INSERT OR REPLACE INTO settings (key, value) VALUES ('banned', ${q(JSON.stringify(list))})`);
    } else out(`Déjà interdit : ${words[0]}`);
    await setStatus('rejected', words[0], "IN ('pending', 'approved')");
    out(`Mot interdit : ${words[0]} (ses mots en attente et déjà approuvés sont retirés).`);
    return 0;
  }

  if (cmd === 'remove') {
    const words = normalizeAll(args, out);
    if (!words || !words.length) { if (words) out(HELP); return 1; }
    for (const w of words) await setStatus('rejected', w, "= 'approved'");
    out(`${words.length} mot(s) retiré(s) du mur (ils disparaissent au prochain rafraîchissement du cache, 5 minutes au plus).`);
    return 0;
  }

  if (cmd === 'mode') {
    if (!['approve', 'auto'].includes(args[0])) { out('Mode inconnu : utilisez approve ou auto.'); return 1; }
    await exec(`INSERT OR REPLACE INTO settings (key, value) VALUES ('mode', '${args[0]}')`);
    out(`Mode : ${args[0]}`);
    return 0;
  }

  if (cmd === 'stats') {
    const rows = await exec('SELECT status, COUNT(*) AS n FROM words GROUP BY status');
    const by = Object.fromEntries(rows.map((r) => [r.status, r.n]));
    const mode = await exec("SELECT value FROM settings WHERE key = 'mode'");
    const total = ['pending', 'approved', 'rejected'].reduce((s, k) => s + (by[k] || 0), 0);
    for (const k of ['pending', 'approved', 'rejected']) out(`${k.padEnd(9)} ${by[k] || 0}`);
    out(`${'total'.padEnd(9)} ${total}`);
    out(`${'mode'.padEnd(9)} ${mode[0] ? mode[0].value : 'approve'}`);
    return 0;
  }

  out(HELP);
  return 1;
}
