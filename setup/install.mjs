#!/usr/bin/env node
// orca-pods setup — macOS, Windows, Linux. Requires Node 18+.
// Ships with the orca-pods command, not inside the skills: the skills hold no installer, and only a person
// starts this, by running `orca-pods`. The skills CLI installs, updates and removes the skills:
//   npx skills add ronhedwigzape/orca-pods -g -y
// This script adds the rest: global rules, Codex defaults and helpers, models.json, doctor.
//
//   node install.mjs                      update the skills if there's a newer version, then set up (safe to re-run)
//   node install.mjs --no-update          set up without updating the skills
//   node install.mjs --dry-run            preview, change nothing
//   node install.mjs --all                include claude, codex and antigravity even if not detected
//   node install.mjs --with opencode,cursor   include extra agents even if their CLI isn't on PATH
//   node install.mjs --with gemini        also set up legacy Gemini CLI
//   node install.mjs --force              replace Codex agent files you already have
//   node install.mjs --full-access        Codex runs with no sandbox and asks for nothing, for runs nobody watches
//   node install.mjs --reminders          opt in: a weekly reminder when there's a newer version
//   node install.mjs --no-reminders       turn the reminder off again
//   node install.mjs --uninstall          remove everything this script added (not the skills)
//
// Every file it modifies is backed up first as <file>.bak-orca-pods-<timestamp>.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { AGENTS, SKILLS, ORCA, orcaAgents, runTool, MARK_START, MARK_END } from '../skills/orca-pods/kit/bin/agents.mjs';
import { capture, createUi } from '../skills/orca-pods/kit/bin/ui.mjs';

const KIT = path.dirname(fileURLToPath(import.meta.url));
const SKILL = path.join(KIT, '..', 'skills', 'orca-pods'); // the copy of the skill that came with this command
const BIN = path.join(SKILL, 'kit', 'bin');
const VERSION = '1.32.2';
const ADD_CMD = 'npx skills add ronhedwigzape/orca-pods -g -y';
const REMOVE_CMD = 'npx skills remove orca-pods orca-pods-worker -g';
const args = process.argv.slice(2);
const has = (n) => args.includes(n);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };

const HOME = path.resolve(opt('--home') || os.homedir());
const DRY = has('--dry-run');
const FORCE = has('--force');
const FULL = has('--full-access');
// The old names still work, and give the reminder.
const AUTO_ON = has('--reminders') || has('--auto-update');
const AUTO_OFF = has('--no-reminders') || has('--no-auto-update');
const ALL = has('--all');
const WITH = (opt('--with') || '').split(',').map((s) => s.trim()).filter(Boolean);
const UNINSTALL = has('--uninstall');
const IS_WIN = process.platform === 'win32';
const STAMP = new Date().toISOString().replace(/[:.]/g, '-');

const POD_HOME = path.join(HOME, '.orca-pods');
const STATE_FILE = path.join(POD_HOME, 'state.json');
const TOML_TAG = '# orca-pods';

const H = (rel) => path.join(HOME, ...rel.split('/'));
const ui = createUi();
const NESTED = Boolean(process.env.ORCA_PODS_NESTED); // started by the version before this one, which drew the top
const short = (m) => (HOME.length > 1 ? m.split(HOME).join('~') : m);
const log = (m) => console.log(`${DRY ? '[dry-run] ' : ''}${m}`);
// What happened, per part of the setup. Plain output prints it at once; at a terminal it goes in one box.
const parts = [];
function part(name) { if (ui.fancy) parts.push({ name, notes: [] }); else log(`• ${name}`); }
function note(kind, text) {
  if (!ui.fancy) { log(`  ${kind.padEnd(7)} ${text}`); return; }
  if (!parts.length) parts.push({ name: 'files', notes: [] });
  parts[parts.length - 1].notes.push({ kind, text: short(text) });
}
function showParts(title) {
  const { c, tick, warnMark } = ui; const bad = (k) => ['SKIP', 'MISSING', 'FAILED'].includes(k);
  const shown = parts.filter((p) => p.notes.length); if (!shown.length) return;
  ui.box(title, shown.flatMap((p) => [
    { mark: p.notes.some((n) => bad(n.kind)) ? warnMark : tick, label: p.name },
    ...p.notes.map((n) => ({ indent: 2, label: `${n.kind.toLowerCase()}:`, labelStyle: bad(n.kind) ? c.yellow : n.kind === 'ok' ? c.dim : c.green, text: n.text, style: bad(n.kind) ? String : c.dim })),
  ]));
}
const backedUp = new Set();

function onPath(cmd) {
  const r = IS_WIN
    ? spawnSync('where', [cmd], { encoding: 'utf8' })
    : spawnSync('sh', ['-c', `command -v ${cmd}`], { encoding: 'utf8' });
  return r.status === 0 && r.stdout.trim().length > 0;
}
function real(p) { try { return fs.realpathSync(p); } catch { return path.resolve(p); } }
function read(p) { return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : ''; }
function eolOf(s) { return s.includes('\r\n') ? '\r\n' : '\n'; }
function backup(file) {
  const key = real(file);
  if (backedUp.has(key) || !fs.existsSync(file)) return;
  backedUp.add(key);
  const dest = `${file}.bak-orca-pods-${STAMP}`;
  if (!DRY) fs.copyFileSync(file, dest);
  note('backup', `${dest}`);
}
function write(file, content) {
  if (DRY) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}
function loadState() {
  try { return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); } catch { return { claudeKeys: [] }; }
}
const hasBlock = (file) => read(file).includes(MARK_START);
const hasPodsSkills = (dir) => SKILLS.every((s) => fs.existsSync(path.join(dir, s, 'SKILL.md')));

function targets() {
  // A leftover config folder alone doesn't count: the agent may no longer be installed.
  const inOrca = orcaAgents() || [];
  const before = loadState().agents || [];
  return Object.entries(AGENTS).filter(([name, a]) => (a.legacy ? WITH.includes(name) : (ALL && a.core)
    || WITH.includes(name) || inOrca.includes(name) || before.includes(name) || onPath(a.bin)));
}

// ---------- rules block ----------
function upsertBlock(file, body) {
  const old = read(file);
  const eol = eolOf(old);
  const block = [MARK_START, body.trim(), MARK_END].join('\n').replace(/\n/g, eol);
  const re = new RegExp(`${MARK_START}[\\s\\S]*?${MARK_END}`);
  const next = re.test(old)
    ? old.replace(re, block)
    : old.trim().length ? `${old.replace(/\s+$/, '')}${eol}${eol}${block}${eol}` : `${block}${eol}`;
  if (next === old) { note('ok', `${file} (rules already current)`); return; }
  backup(file);
  write(file, next);
  note('rules', `${file}`);
}
function removeBlock(file) {
  const old = read(file);
  const re = new RegExp(`\\r?\\n*${MARK_START}[\\s\\S]*?${MARK_END}\\r?\\n?`);
  if (!re.test(old)) return;
  backup(file);
  const next = old.replace(re, eolOf(old));
  write(file, next.trim().length ? next : '');
  note('removed', `rules from ${file}`);
}

// ---------- Claude settings.json ----------
// Earlier versions added effortLevel here. Current Claude models ignore that key in the user
// settings file and already default to medium, so it's no longer written; uninstall still cleans it up.
function revertClaudeSettings(state) {
  const file = H('.claude/settings.json');
  if (!fs.existsSync(file) || !state.claudeKeys?.length) return;
  let obj; try { obj = JSON.parse(read(file)); } catch { return; }
  if (state.claudeKeys.includes('effortLevel') && obj.effortLevel === 'medium') {
    backup(file);
    delete obj.effortLevel;
    write(file, `${JSON.stringify(obj, null, 2)}\n`);
    note('removed', `effortLevel from ${file}`);
  }
}

// ---------- Codex config.toml ----------
function editCodexToml() {
  const file = H('.codex/config.toml');
  const old = read(file);
  const eol = eolOf(old);
  const lines = old.length ? old.split(/\r?\n/) : [];
  const isTable = (l) => /^\s*\[/.test(l);
  const firstTable = lines.findIndex(isTable);
  const topEnd = firstTable < 0 ? lines.length : firstTable;
  const topHas = (k) => lines.slice(0, topEnd).some((l) => new RegExp(`^\\s*${k}\\s*=`).test(l));
  const top = [];
  if (!topHas('model_reasoning_effort')) top.push(`model_reasoning_effort = "medium" ${TOML_TAG}`);
  if (!topHas('plan_mode_reasoning_effort')) top.push(`plan_mode_reasoning_effort = "high" ${TOML_TAG}`);
  // Only when asked: a run nobody watches must not stop at a sandbox refusal or an approval prompt.
  if (FULL && !topHas('sandbox_mode')) top.push(`sandbox_mode = "danger-full-access" ${TOML_TAG}`);
  if (FULL && !topHas('approval_policy')) top.push(`approval_policy = "never" ${TOML_TAG}`);
  if (FULL && topHas('sandbox_mode') && !lines.slice(0, topEnd).some((l) => /^\s*sandbox_mode\s*=\s*"danger-full-access"/.test(l))) note('SKIP', `${file} sets its own sandbox_mode, left as is: change it to "danger-full-access" for full access`);
  lines.splice(0, 0, ...top);
  let added = top.length;
  const agentsIdx = lines.findIndex((l) => /^\s*\[agents\]\s*(#.*)?$/.test(l));
  if (agentsIdx >= 0) {
    let end = lines.findIndex((l, i) => i > agentsIdx && isTable(l));
    if (end < 0) end = lines.length;
    if (!lines.slice(agentsIdx + 1, end).some((l) => /^\s*default_subagent_reasoning_effort\s*=/.test(l))) {
      lines.splice(agentsIdx + 1, 0, `default_subagent_reasoning_effort = "medium" ${TOML_TAG}`); added++;
    }
  } else {
    while (lines.length && lines[lines.length - 1].trim() === '') lines.pop();
    lines.push('', `[agents] ${TOML_TAG}`, `default_subagent_reasoning_effort = "medium" ${TOML_TAG}`);
    added++;
  }
  if (!added) { note('ok', `${file} (effort keys already set, left as is)`); return; }
  backup(file);
  write(file, `${lines.join(eol).replace(/\s+$/, '')}${eol}`);
  note('set', `${file} (${added} key(s) added, tagged "${TOML_TAG}")`);
}
function revertCodexToml() {
  const file = H('.codex/config.toml');
  const old = read(file);
  if (!old.includes(TOML_TAG)) return;
  const eol = eolOf(old);
  let lines = old.split(/\r?\n/).filter((l) => !(l.includes(TOML_TAG) && !/^\s*\[/.test(l)));
  lines = lines.filter((l, i) => {
    if (!(/^\s*\[agents\]/.test(l) && l.includes(TOML_TAG))) return true;
    const rest = lines.slice(i + 1).find((x) => x.trim() !== '');
    return rest !== undefined && !/^\s*\[/.test(rest);
  });
  backup(file);
  write(file, `${lines.join(eol).replace(/\s+$/, '')}${eol}`);
  note('removed', `orca-pods keys from ${file}`);
}

// ---------- models.json: add new keys, never change yours ----------
function mergeModels() {
  const file = path.join(POD_HOME, 'models.json');
  const kit = JSON.parse(read(path.join(KIT, 'config', 'models.json')));
  if (!fs.existsSync(file)) { write(file, `${JSON.stringify(kit, null, 2)}\n`); note('file', `${file}`); return; }
  let mine;
  try { mine = JSON.parse(read(file)); } catch { note('SKIP', `${file} isn't valid JSON — fix it, then re-run.`); return; }
  const added = Object.keys(kit).filter((k) => !(k in mine));
  if (!added.length) { note('ok', `${file} (kept your version)`); return; }
  for (const k of added) mine[k] = kit[k];
  backup(file);
  write(file, `${JSON.stringify(mine, null, 2)}\n`);
  note('merged', `${file} (added: ${added.join(', ')}; your values kept)`);
}

// ---------- opt-in weekly reminder ----------
// Tells the user about a new version. It never installs anything: they do that by running orca-pods. Never on
// by default; --no-reminders or --uninstall removes it. Before v1.18 this job updated by itself, so setup
// replaces such a job. The names of the job and its files stay the same for that reason.
const JOB = 'com.orca-pods.autoupdate';
const WIN_TASK = 'OrcaPodsAutoUpdate';
const CRON_TAG = '# orca-pods-autoupdate';
const SHARED = '.agents/skills'; // where the skills CLI keeps global skills
// The skills your agents load decide which version you have; this command's own copy is the fallback.
const INSTALLED = H(`${SHARED}/orca-pods`);
const CHECK = path.join(fs.existsSync(path.join(INSTALLED, 'scripts', 'check-update.mjs')) ? INSTALLED : SKILL, 'scripts', 'check-update.mjs');
const OFF_HINT = 'npx --allow-git=root ronhedwigzape/orca-pods reminders off';
const SCHEDULE = 'weekly, Monday 10:17 local time';

function which(cmd) {
  const r = IS_WIN ? spawnSync('where', [cmd], { encoding: 'utf8' }) : spawnSync('sh', ['-c', `command -v ${cmd}`], { encoding: 'utf8' });
  return r.status === 0 ? r.stdout.split(/\r?\n/)[0].trim() : null;
}
function sh(cmd, cmdArgs, input) {
  if (DRY) { note('would', `run ${cmd} ${cmdArgs.join(' ')}`); return { status: 0, stdout: '', stderr: '' }; }
  return spawnSync(cmd, cmdArgs, { encoding: 'utf8', input });
}

function enableAutoUpdate(state) {
  part('weekly reminder');
  const node = process.execPath;
  const logFile = path.join(POD_HOME, 'autoupdate.log');
  let script;
  if (IS_WIN) {
    script = path.join(POD_HOME, 'autoupdate.cmd');
    write(script, ['@echo off', `REM orca-pods weekly reminder: it only tells you about a new version. Turn off: ${OFF_HINT}`,
      `"${node}" "${CHECK}" --notify >> "${logFile}" 2>&1`, ''].join('\r\n'));
    const r = sh('schtasks', ['/Create', '/F', '/SC', 'WEEKLY', '/D', 'MON', '/ST', '10:17', '/TN', WIN_TASK, '/TR', script]);
    if (r.status !== 0) { note('FAILED', `Task Scheduler: ${(r.stderr || r.stdout).trim()}`); return; }
  } else {
    script = path.join(POD_HOME, 'autoupdate.sh');
    // Through a new file, because the old job may be running this script right now.
    write(`${script}.new`, ['#!/bin/sh', `# orca-pods weekly reminder: it only tells you about a new version. Turn off: ${OFF_HINT}`,
      `"${node}" "${CHECK}" --notify >> "${logFile}" 2>&1`, ''].join('\n'));
    if (!DRY) { fs.chmodSync(`${script}.new`, 0o755); fs.renameSync(`${script}.new`, script); }
    if (process.platform === 'darwin') {
      const plist = H(`Library/LaunchAgents/${JOB}.plist`);
      const uid = String(process.getuid());
      const old = read(plist); const job = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>${JOB}</string>
  <key>ProgramArguments</key><array><string>/bin/sh</string><string>${script}</string></array>
  <key>StartCalendarInterval</key><dict><key>Weekday</key><integer>1</integer><key>Hour</key><integer>10</integer><key>Minute</key><integer>17</integer></dict>
  <key>RunAtLoad</key><false/>
</dict></plist>
`;
      // Already loaded with this script? Then leave it: reloading would stop a job that is running this setup.
      let r = { status: old === job && !DRY ? spawnSync('launchctl', ['print', `gui/${uid}/${JOB}`], { stdio: 'ignore' }).status : 1 };
      if (r.status !== 0) {
        write(plist, job);
        sh('launchctl', ['bootout', `gui/${uid}/${JOB}`]);
        r = sh('launchctl', ['bootstrap', `gui/${uid}`, plist]);
        if (r.status !== 0) r = sh('launchctl', ['load', '-w', plist]);
      }
      if (r.status !== 0) { note('FAILED', `launchd: ${(r.stderr || r.stdout).trim()}`); return; }
    } else {
      if (!which('crontab')) { note('SKIP', 'crontab not found; add this weekly job yourself: ' + script); return; }
      const cur = DRY ? '' : spawnSync('crontab', ['-l'], { encoding: 'utf8' }).stdout || '';
      const kept = cur.split('\n').filter((l) => l.trim() && !l.includes(CRON_TAG));
      const r = sh('crontab', ['-'], [...kept, `17 10 * * 1 /bin/sh "${script}" ${CRON_TAG}`, ''].join('\n'));
      if (r.status !== 0) { note('FAILED', `crontab: ${(r.stderr || r.stdout).trim()}`); return; }
    }
  }
  state.autoUpdate = { schedule: SCHEDULE, script, log: logFile, notifyOnly: true };
  note('on', `${SCHEDULE}. It only tells you about a new version. Turn off: ${OFF_HINT}`);
}

function disableAutoUpdate(state) {
  if (!state.autoUpdate && !AUTO_OFF) return;
  part('weekly reminder');
  if (IS_WIN) sh('schtasks', ['/Delete', '/F', '/TN', WIN_TASK]);
  else if (process.platform === 'darwin') {
    const plist = H(`Library/LaunchAgents/${JOB}.plist`);
    const r = sh('launchctl', ['bootout', `gui/${String(process.getuid())}/${JOB}`]);
    if (r.status !== 0) sh('launchctl', ['unload', '-w', plist]);
    if (fs.existsSync(plist) && !DRY) fs.rmSync(plist);
  } else if (which('crontab')) {
    const cur = DRY ? '' : spawnSync('crontab', ['-l'], { encoding: 'utf8' }).stdout || '';
    if (cur.includes(CRON_TAG)) sh('crontab', ['-'], cur.split('\n').filter((l) => !l.includes(CRON_TAG)).join('\n'));
  }
  for (const f of ['autoupdate.sh', 'autoupdate.cmd']) { const p = path.join(POD_HOME, f); if (fs.existsSync(p) && !DRY) fs.rmSync(p); }
  delete state.autoUpdate;
  note('off', 'weekly reminder removed');
}

// ---------- update the skills first ----------
// If GitHub has a newer version, let the skills CLI update both skills, then hand over to the
// new copy of this script. Silent when offline; a failed update never blocks setup.
async function updateSkills() {
  if (has('--no-update') || AUTO_OFF) return;
  const env = { ...process.env, HOME, USERPROFILE: HOME };
  let u = null; const read1 = (r) => { try { return JSON.parse(r.stdout); } catch { return null; } };
  u = await ui.spin('Checking for updates', capture(process.execPath, [CHECK, '--json', '--force'], { timeout: 10000, env }).then(read1),
    (x) => (x?.update ? `Found version ${x.latest}. You have ${x.installed}` : x?.latest ? `Version ${VERSION} is the latest` : `Couldn't check for updates, so this sets up ${VERSION}`));
  if (!u?.latest) return;
  const skillsOld = u.update; const commandOld = isNewer(u.latest, VERSION);
  if (!skillsOld && !commandOld) return;
  if (!ui.fancy) log(`• update: v${u.installed} → v${u.latest}`); else part('update');
  if (skillsOld) {
    // Only a copy the skills CLI manages can be updated (not a link to someone's own checkout).
    if (fs.existsSync(path.join(INSTALLED, 'SKILL.md')) && !fs.lstatSync(INSTALLED).isSymbolicLink()) {
      const cmd = ['-y', 'skills', 'update', '-g', ...SKILLS];
      if (DRY) note('would', `run npx ${cmd.join(' ')}`);
      else if (runTool('npx', cmd, { stdio: 'inherit', env }).status !== 0) note('FAILED', 'skills update; continuing with the installed version.');
    } else note('SKIP', `the skills aren't in ~/${SHARED}. To update them, run in your normal terminal: ${ADD_CMD}`);
  }
  // This command updates itself too, when npm installed it for good (npx fetches the newest each time).
  if (commandOld && globalInstall()) {
    if (DRY) { note('would', `run npm ${UPDATE_ME.join(' ')}`); return; }
    if (runTool('npm', UPDATE_ME, { stdio: 'inherit', env }).status !== 0) { note('FAILED', `updating the orca-pods command. Run: npm ${UPDATE_ME.join(' ')}`); return; }
    const next = spawnSync(process.execPath, [path.join(KIT, 'install.mjs'), ...args, '--no-update'], { stdio: 'inherit', env: { ...process.env, ORCA_PODS_NESTED: ui.fancy ? '1' : '' } });
    process.exit(next.status ?? 1);
  }
}

const UPDATE_ME = ['install', '-g', '--allow-git=root', 'ronhedwigzape/orca-pods'];
const parseV = (v) => String(v).split('.').map((n) => parseInt(n, 10) || 0);
const isNewer = (a, b) => { const x = parseV(a); const y = parseV(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
function globalInstall() {
  const r = runTool('npm', ['root', '-g'], { encoding: 'utf8' });
  const root = r.status === 0 && r.stdout?.trim();
  return Boolean(root) && (real(KIT) + path.sep).startsWith(real(root) + path.sep);
}

// ---------- install ----------
function removeCopies(dir, why) {
  for (const s of SKILLS) {
    const d = path.join(dir, s);
    if (!fs.existsSync(d) || (real(SKILL) + path.sep).startsWith(real(d) + path.sep)) continue; // never the copy we run from
    if (!DRY) fs.rmSync(d, { recursive: true, force: true });
    note('removed', `${d} (${why})`);
  }
}
// Earlier versions used ~/.gemini/skills and ~/.gemini/GEMINI.md. Antigravity reads those too, so
// leftovers would load twice. Skip anything another selected agent shares through a symlink.
function migrateFromGemini(t) {
  const names = t.map(([n]) => n);
  if (names.includes('gemini') || !names.includes('antigravity')) return;
  const others = t.filter(([n]) => n !== 'antigravity').map(([, a]) => a);
  const dirs = new Set([...others.flatMap((a) => [a.skills, ...a.readsSkills]), '.agents/skills'].map((rel) => real(H(rel))));
  const files = new Set([...others.map((a) => a.rules).filter(Boolean), '.gemini/AGENTS.md'].map((rel) => real(H(rel))));
  if (!dirs.has(real(H('.gemini/skills')))) removeCopies(H('.gemini/skills'), 'moved to ~/.gemini/config/skills');
  const old = H('.gemini/GEMINI.md');
  if (hasBlock(old) && !files.has(real(old))) {
    removeBlock(old);
    if (!DRY && !read(old).trim()) fs.rmSync(old);
  }
}

// The skills CLI owns the skill folders. This only drops duplicates left by older versions and
// says so when an agent can't see the skills.
function checkSkills(name, a, done) {
  const dir = H(a.skills);
  // Avoid loading the same skill twice: skip if this agent already reads a folder that has them.
  // Linked to the shared folder by `npx skills`: same content, so leave the links for
  // `npx skills update` to manage (and for apps that only read this folder).
  if (hasPodsSkills(dir) && SKILLS.every((s) => real(path.join(dir, s)) === real(H(`.agents/skills/${s}`)))) {
    note('ok', `${dir} (linked to ~/.agents/skills by npx skills)`); done.add(real(dir)); return;
  }
  const covered = a.readsSkills.find((rel) => done.has(real(H(rel))) || hasPodsSkills(H(rel)));
  if (covered) {
    note('ok', `${name} already loads the skills from ~/${covered} (no duplicate copy)`);
    if (real(dir) !== real(H(covered))) removeCopies(dir, 'duplicate');
    return;
  }
  if (hasPodsSkills(dir)) { note('ok', `${name} loads the skills from ${dir}`); done.add(real(dir)); return; }
  note('MISSING', `${name} has no global orca-pods skills. Run in your normal terminal: ${ADD_CMD}`);
}

function installRules(name, a, block, done) {
  if (a.rulesMode === 'none') {
    note('note', `${name} has no global rules file; the [ORCA-PODS] task header carries the protocol.`);
    return;
  }
  const file = H(a.rules);
  if (a.rulesMode === 'fallback' && !fs.existsSync(file)) {
    const fb = H(a.fallbackRules);
    if (hasBlock(fb) || done.has(real(fb))) {
      note('ok', `${name} reads ~/${a.fallbackRules} (has the rules); not creating ${file}`);
      return;
    }
  }
  if (done.has(real(file))) { note('ok', `${file} (same file as another agent, already done)`); return; }
  done.add(real(file));
  upsertBlock(file, block);
}

function install() {
  const state = loadState();
  const t = targets();
  if (!t.length) {
    const why = 'No supported agent CLI found (claude, codex, agy, opencode, cursor-agent). Install one, or use --all / --with.';
    if (ui.fancy) { ui.error(why); ui.outro('Nothing was set up.', '', false); } else console.log(why);
    process.exitCode = 1; return;
  }
  if (ui.fancy) ui.info(`Setting up ${t.map(([n]) => n).join(', ')}`); else log(`orca-pods ${VERSION} → ${HOME}\nAgents: ${t.map(([n]) => n).join(', ')}`);

  part('~/.orca-pods');
  for (const f of ['pods-doctor.mjs', 'agents.mjs', 'ui.mjs']) {
    write(path.join(POD_HOME, 'bin', f), read(path.join(BIN, f)));
    note('file', `${path.join(POD_HOME, 'bin', f)}`);
  }
  mergeModels();

  const block = read(path.join(KIT, 'global', 'instructions-block.md'));
  const doneSkills = new Set();
  const doneRules = new Set();
  migrateFromGemini(t);
  // core agents first so extras can reuse their folders
  for (const [name, a] of [...t].sort((x, y) => Number(y[1].core) - Number(x[1].core))) {
    part(name);
    checkSkills(name, a, doneSkills);
    installRules(name, a, block, doneRules);
    if (name === 'codex') {
      editCodexToml();
      for (const f of fs.readdirSync(path.join(KIT, 'codex-agents'))) {
        const dest = H(`.codex/agents/${f}`);
        if (fs.existsSync(dest) && !FORCE) { note('ok', `${dest} (exists, kept; --force to replace)`); continue; }
        if (fs.existsSync(dest)) backup(dest);
        write(dest, read(path.join(KIT, 'codex-agents', f)));
        note('agent', `${dest}`);
      }
    }
  }

  state.installedAt = new Date().toISOString();
  state.kitVersion = VERSION;
  state.agents = t.map(([n]) => n);
  if (AUTO_OFF) disableAutoUpdate(state);
  // Jobs from before v1.18 installed updates by themselves; replace them with the reminder.
  else if (AUTO_ON || (state.autoUpdate && !state.autoUpdate.notifyOnly)) enableAutoUpdate(state);
  else if (state.autoUpdate) { part('weekly reminder'); note('on', `${state.autoUpdate.schedule}. Turn off: ${OFF_HINT}`); };
  write(STATE_FILE, `${JSON.stringify(state, null, 2)}\n`);

  if (ui.fancy) showParts(DRY ? 'What setup would do' : `Set up ${t.length} agent${t.length > 1 ? 's' : ''}`); else console.log('\n— doctor —');
  if (!DRY) spawnSync(process.execPath, [path.join(POD_HOME, 'bin', 'pods-doctor.mjs'), '--home', HOME], { stdio: 'inherit', env: { ...process.env, ORCA_PODS_NESTED: '1' } });
  if (DRY) { if (ui.fancy) ui.outro('Nothing was changed.', 'Run it without --dry-run to set up.'); return; }
  // Only ask for Orchestration when it's off: the doctor above already said "Orchestration is on" otherwise.
  const steps = [...(orchestrationOn() ? [] : ['In Orca, turn on Settings → AI Capabilities → Orchestration']), 'Restart your agent sessions', 'Type what you want built'];
  if (ui.fancy) {
    ui.box('Next steps', steps.map((text, i) => ({ label: `${i + 1}.`, text })));
    ui.outro('Done!', 'Your files were backed up before any change.'); return;
  }
  console.log(`\nNext: ${steps.map((s, i) => (i ? s[0].toLowerCase() + s.slice(1) : s)).join(', then ')}.`);
}

function orchestrationOn() {
  const r = runTool(ORCA, ['skills', 'get', 'orchestration'], { encoding: 'utf8', timeout: 20000 });
  return r.status === 0 && /^name: orchestration/m.test(r.stdout || '');
}

// ---------- uninstall ----------
function uninstall() {
  const state = loadState();
  if (!ui.fancy) log(`Removing orca-pods from ${HOME}`);
  disableAutoUpdate(state);
  for (const [name, a] of Object.entries(AGENTS)) {
    if (ui.fancy) part(name);
    if (a.rules) removeBlock(H(a.rules));
    if (name === 'claude') revertClaudeSettings(state);
    if (name === 'codex') {
      revertCodexToml();
      for (const f of fs.readdirSync(path.join(KIT, 'codex-agents'))) {
        const p = H(`.codex/agents/${f}`);
        if (fs.existsSync(p) && read(p).startsWith('# orca-pods')) { if (!DRY) fs.rmSync(p); note('removed', `${p}`); }
      }
    }
  }
  if (ui.fancy) part('other files');
  if (fs.existsSync(POD_HOME)) { if (!DRY) fs.rmSync(POD_HOME, { recursive: true, force: true }); note('removed', `${POD_HOME}`); }
  if (!DRY) {
    for (const a of Object.values(AGENTS)) {
      const files = [a.rules, `${a.dir}/settings.json`, `${a.dir}/config.toml`].filter(Boolean);
      for (const rel of files) {
        const p = H(rel);
        try {
          if (fs.lstatSync(p).isFile() && /^\s*(\{\s*\})?\s*$/.test(read(p))) { fs.rmSync(p); note('removed', `empty ${p}`); }
        } catch { /* not there */ }
      }
      for (const rel of [`${a.dir}/agents`]) {
        const p = H(rel);
        try {
          if (fs.lstatSync(p).isDirectory() && fs.readdirSync(p).length === 0) { fs.rmdirSync(p); note('removed', `empty ${p}`); }
        } catch { /* not there */ }
      }
    }
  }
  if (ui.fancy) {
    if (parts.some((p) => p.notes.length)) showParts(DRY ? 'What uninstall would remove' : 'Removed'); else ui.step('There was nothing to undo');
    const next = process.env.ORCA_PODS_SKILLS_NEXT ? (DRY ? 'The skills would be removed next.' : 'Removing the skills next.') : `To remove the skills too: ${REMOVE_CMD}`;
    ui.outro(DRY ? 'Nothing was changed.' : 'Setup undone.', next); return;
  }
  console.log(`Setup undone. The skills themselves are removed with: ${REMOVE_CMD}`);
  console.log('Done. Backups (*.bak-orca-pods-*) were left next to the files that changed.');
}

if (Number(process.versions.node.split('.')[0]) < 18) { console.error('Node 18+ is required.'); process.exit(1); }
if (ui.fancy && !NESTED) { ui.logo(); ui.intro('orca-pods', [UNINSTALL ? 'uninstall' : 'setup', DRY && 'dry run, nothing changes'].filter(Boolean).join(' · ')); }
if (UNINSTALL) uninstall();
else { await updateSkills(); install(); }
