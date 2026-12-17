#!/usr/bin/env node
// Orca Pods update notice. Prints one line when a newer version is on GitHub, otherwise nothing.
// Never installs anything. Checks at most once a day; stays silent if offline or on any error.
//
//   node check-update.mjs            print a notice if an update is available
//   node check-update.mjs --json     {"installed","latest","update","checkedAt"}
//   node check-update.mjs --force    ignore the once-a-day cache
//   node check-update.mjs --notify   also show the notice on the desktop (the weekly reminder uses this)
//
// Opt out: set ORCA_PODS_NO_UPDATE_CHECK=1.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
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

// The versions are digits and dots only (checked above), so they are safe inside these commands.
function notify(out) {
  const text = `Version ${out.latest} is available. You have ${out.installed}. To update, run: orca-pods`;
  const [bin, args] = process.platform === 'darwin' ? ['osascript', ['-e', `display notification "${text}" with title "Orca Pods"`]]
    : process.platform === 'win32' ? ['powershell', ['-NoProfile', '-Command', `(New-Object -ComObject WScript.Shell).Popup('${text}', 3600, 'Orca Pods', 64)`]]
      : ['notify-send', ['Orca Pods', text]];
  // A cron job doesn't know where the desktop is.
  const bus = process.platform === 'linux' && !process.env.DBUS_SESSION_BUS_ADDRESS ? { DBUS_SESSION_BUS_ADDRESS: `unix:path=/run/user/${process.getuid()}/bus` } : {};
  const r = spawnSync(bin, args, { stdio: 'ignore', windowsHide: true, env: { ...process.env, ...bus } });
  if (r.status !== 0 && process.platform !== 'win32') console.log('The desktop notification could not be shown.');
}

function finish(out) {
  if (out.update && args.includes('--notify')) notify(out);
  if (JSON_OUT) { console.log(JSON.stringify(out)); return; }
  if (out.update) {
    console.log(`Orca Pods v${out.latest} is available (you have v${out.installed}). Update: npx --allow-git=root ronhedwigzape/orca-pods  Changes: https://github.com/${REPO}/blob/master/CHANGELOG.md`);
  }
}

main();
