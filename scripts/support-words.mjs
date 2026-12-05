#!/usr/bin/env node
/* Approve, reject or ban the words left on /support/wall/. Usage:
 *   node scripts/support-words.mjs list
 *   node scripts/support-words.mjs approve mangrove tortue      (or: approve --clean)
 *   node scripts/support-words.mjs reject spam
 *   node scripts/support-words.mjs ban unmot
 *   node scripts/support-words.mjs mode approve|auto
 *   node scripts/support-words.mjs stats
 * Always works on the REAL database (--remote). Needs `wrangler login` on the right account. */
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { run } from '../workers/support/words-cli.mjs';

const cwd = fileURLToPath(new URL('../workers/support/', import.meta.url));

function exec(sql) {
  const raw = execFileSync('npx', ['wrangler', 'd1', 'execute', 'support-wall', '--remote', '--json', '--command', sql], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
  const parsed = JSON.parse(raw.slice(raw.indexOf('[')));
  return Promise.resolve(parsed[0] && parsed[0].results ? parsed[0].results : []);
}

run(process.argv.slice(2), exec, (s) => console.log(s)).then((code) => { process.exitCode = code; }, (e) => { console.error(e.message); process.exitCode = 1; });
