#!/usr/bin/env node
// Orca Pods update notice. Prints one line when a newer version is on GitHub, otherwise nothing.
// Never installs anything. Checks at most once a day; stays silent if offline or on any error.
//
//   node check-update.mjs            print a notice if an update is available
//   node check-update.mjs --json     {"installed","latest","update","checkedAt"}
//   node check-update.mjs --force    ignore the once-a-day cache
//
// Opt out: set ORCA_PODS_NO_UPDATE_CHECK=1.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = 'ronhedwigzape/orca-pods';
const URL_VERSION = `https://raw.githubusercontent.com/${REPO}/master/VERSION`;
const DAY = 24 * 60 * 60 * 1000;
const args = process.argv.slice(2);
const JSON_OUT = args.includes('--json');
const FORCE = args.includes('--force');

const here = path.dirname(fileURLToPath(import.meta.url));
const skillMd = path.join(here, '..', 'SKILL.md');

function installedVersion() {
  try {
    const m = fs.readFileSync(skillMd, 'utf8').match(/orca-pods-version:\s*([0-9]+\.[0-9]+\.[0-9]+)/);
    return m ? m[1] : null;
  } catch { return null; }
}
const parse = (v) => (v || '').trim().split('.').map((n) => parseInt(n, 10) || 0);
function isNewer(a, b) { // a > b ?
  const x = parse(a), y = parse(b);
  for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); }
  return false;
}

function cacheFile() {
  const pods = path.join(os.homedir(), '.orca-pods');
  return path.join(fs.existsSync(pods) ? pods : os.tmpdir(), 'update-check.json');
}

async function main() {
  const installed = installedVersion();
  const out = { installed, latest: null, update: false, checkedAt: null };
  if (process.env.ORCA_PODS_NO_UPDATE_CHECK === '1' || !installed) return finish(out);

  const file = cacheFile();
  let cache = {};
  try { cache = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* first run */ }

  if (!FORCE && cache.checkedAt && Date.now() - cache.checkedAt < DAY && cache.latest) {
    out.latest = cache.latest; out.checkedAt = cache.checkedAt;
  } else {
    try {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 4000);
      const res = await fetch(URL_VERSION, { signal: ctl.signal, headers: { 'cache-control': 'no-cache' } });
      clearTimeout(timer);
      if (res.ok) {
        const latest = (await res.text()).trim();
        if (/^[0-9]+\.[0-9]+\.[0-9]+$/.test(latest)) {
          out.latest = latest; out.checkedAt = Date.now();
          try { fs.writeFileSync(file, JSON.stringify({ latest, checkedAt: out.checkedAt })); } catch { /* read-only is fine */ }
        }
      }
    } catch { /* offline or blocked: stay silent */ }
  }
  out.update = Boolean(out.latest && isNewer(out.latest, installed));
  return finish(out);
}

function finish(out) {
  if (JSON_OUT) { console.log(JSON.stringify(out)); return; }
  if (out.update) {
    console.log(`Orca Pods v${out.latest} is available (you have v${out.installed}). Update: npx skills update -g orca-pods orca-pods-worker  (full install: git pull && node install.mjs). Changes: https://github.com/${REPO}/blob/master/CHANGELOG.md`);
  }
}

main();
