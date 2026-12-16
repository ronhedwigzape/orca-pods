#!/usr/bin/env node
// orca-pods installer v1.6 — macOS, Windows, Linux. Requires Node 18+.
//
//   node install.mjs                      install / update (safe to re-run)
//   node install.mjs --dry-run            preview, change nothing
//   node install.mjs --all                include claude, codex and antigravity even if not detected
//   node install.mjs --with opencode,cursor   include extra agents even if their CLI isn't on PATH
//   node install.mjs --with gemini        also install for legacy Gemini CLI
//   node install.mjs --force              replace Codex agent files you already have
//   node install.mjs --auto-update        opt in: update weekly by itself (needs a git clone)
//   node install.mjs --no-auto-update     turn weekly auto-update off again
//   node install.mjs --uninstall          remove everything this kit added
//
// Every file it modifies is backed up first as <file>.bak-orca-pods-<timestamp>.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { AGENTS, SKILLS, orcaAgents, MARK_START, MARK_END } from './bin/agents.mjs';

const KIT = path.dirname(fileURLToPath(import.meta.url));
const VERSION = '1.6.0';
const args = process.argv.slice(2);
const has = (n) => args.includes(n);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };

const HOME = path.resolve(opt('--home') || os.homedir());
const DRY = has('--dry-run');
const FORCE = has('--force');
const AUTO_ON = has('--auto-update');
const AUTO_OFF = has('--no-auto-update');
const ALL = has('--all');
const WITH = (opt('--with') || '').split(',').map((s) => s.trim()).filter(Boolean);
const UNINSTALL = has('--uninstall');
const IS_WIN = process.platform === 'win32';
const STAMP = new Date().toISOString().replace(/[:.]/g, '-');

const POD_HOME = path.join(HOME, '.orca-pods');
const STATE_FILE = path.join(POD_HOME, 'state.json');
const TOML_TAG = '# orca-pods';

const H = (rel) => path.join(HOME, ...rel.split('/'));
const log = (m) => console.log(`${DRY ? '[dry-run] ' : ''}${m}`);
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
  log(`  backup  ${dest}`);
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
  if (next === old) { log(`  ok      ${file} (rules already current)`); return; }
  backup(file);
  write(file, next);
  log(`  rules   ${file}`);
}
function removeBlock(file) {
  const old = read(file);
  const re = new RegExp(`\\r?\\n*${MARK_START}[\\s\\S]*?${MARK_END}\\r?\\n?`);
  if (!re.test(old)) return;
  backup(file);
  const next = old.replace(re, eolOf(old));
  write(file, next.trim().length ? next : '');
  log(`  removed rules from ${file}`);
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
    log(`  removed effortLevel from ${file}`);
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
  if (!added) { log(`  ok      ${file} (effort keys already set, left as is)`); return; }
  backup(file);
  write(file, `${lines.join(eol).replace(/\s+$/, '')}${eol}`);
  log(`  set     ${file} (${added} key(s) added, tagged "${TOML_TAG}")`);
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
  log(`  removed orca-pods keys from ${file}`);
}

// ---------- models.json: add new keys, never change yours ----------
function mergeModels() {
  const file = path.join(POD_HOME, 'models.json');
  const kit = JSON.parse(read(path.join(KIT, 'config', 'models.json')));
  if (!fs.existsSync(file)) { write(file, `${JSON.stringify(kit, null, 2)}\n`); log(`  file    ${file}`); return; }
  let mine;
  try { mine = JSON.parse(read(file)); } catch { log(`  SKIP    ${file} isn't valid JSON — fix it, then re-run.`); return; }
  const added = Object.keys(kit).filter((k) => !(k in mine));
  if (!added.length) { log(`  ok      ${file} (kept your version)`); return; }
  for (const k of added) mine[k] = kit[k];
  backup(file);
  write(file, `${JSON.stringify(mine, null, 2)}\n`);
  log(`  merged  ${file} (added: ${added.join(', ')}; your values kept)`);
}

// ---------- opt-in weekly auto-update ----------
// Runs `git pull --ff-only` in this clone, then this installer (and `npx skills update` for
// skills installed with npx). Never on by default; --no-auto-update or --uninstall removes it.
const JOB = 'com.orca-pods.autoupdate';
const WIN_TASK = 'OrcaPodsAutoUpdate';
const CRON_TAG = '# orca-pods-autoupdate';
const SCHEDULE = 'weekly, Monday 10:17 local time';

function which(cmd) {
  const r = IS_WIN ? spawnSync('where', [cmd], { encoding: 'utf8' }) : spawnSync('sh', ['-c', `command -v ${cmd}`], { encoding: 'utf8' });
  return r.status === 0 ? r.stdout.split(/\r?\n/)[0].trim() : null;
}
function sh(cmd, cmdArgs, input) {
  if (DRY) { log(`  would run: ${cmd} ${cmdArgs.join(' ')}`); return { status: 0, stdout: '', stderr: '' }; }
  return spawnSync(cmd, cmdArgs, { encoding: 'utf8', input });
}

function enableAutoUpdate(state) {
  log('• auto-update');
  if (!fs.existsSync(path.join(KIT, '.git'))) {
    log('  SKIP    auto-update needs this kit as a git clone: git clone https://github.com/ronhedwigzape/orca-pods.git, then run --auto-update from there.');
    return;
  }
  const git = which('git');
  if (!git) { log('  SKIP    git not found on PATH.'); return; }
  const node = process.execPath;
  const npx = which('npx');
  const npxSkills = npx && SKILLS.every((s) => fs.existsSync(H(`.agents/skills/${s}/SKILL.md`)));
  const logFile = path.join(POD_HOME, 'autoupdate.log');
  const dirs = [...new Set([path.dirname(node), path.dirname(git), npx && path.dirname(npx)].filter(Boolean))];
  let script;
  if (IS_WIN) {
    script = path.join(POD_HOME, 'autoupdate.cmd');
    write(script, ['@echo off', 'REM orca-pods weekly auto-update. Turn off: node install.mjs --no-auto-update',
      `set "PATH=${dirs.join(';')};%PATH%"`, `echo == %date% %time% >> "${logFile}"`,
      `"${git}" -C "${KIT}" pull --ff-only >> "${logFile}" 2>&1 && "${node}" "${path.join(KIT, 'install.mjs')}" >> "${logFile}" 2>&1`,
      ...(npxSkills ? [`call "${npx}" -y skills update -g orca-pods orca-pods-worker >> "${logFile}" 2>&1`] : []), ''].join('\r\n'));
    const r = sh('schtasks', ['/Create', '/F', '/SC', 'WEEKLY', '/D', 'MON', '/ST', '10:17', '/TN', WIN_TASK, '/TR', script]);
    if (r.status !== 0) { log(`  FAILED  Task Scheduler: ${(r.stderr || r.stdout).trim()}`); return; }
  } else {
    script = path.join(POD_HOME, 'autoupdate.sh');
    write(script, ['#!/bin/sh', '# orca-pods weekly auto-update. Turn off: node install.mjs --no-auto-update',
      `export PATH="${dirs.join(':')}:$PATH"`, `echo "== $(date)" >> "${logFile}"`,
      `"${git}" -C "${KIT}" pull --ff-only >> "${logFile}" 2>&1 && "${node}" "${path.join(KIT, 'install.mjs')}" >> "${logFile}" 2>&1`,
      ...(npxSkills ? [`"${npx}" -y skills update -g orca-pods orca-pods-worker >> "${logFile}" 2>&1`] : []), ''].join('\n'));
    if (!DRY) fs.chmodSync(script, 0o755);
    if (process.platform === 'darwin') {
      const plist = H(`Library/LaunchAgents/${JOB}.plist`);
      write(plist, `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>${JOB}</string>
  <key>ProgramArguments</key><array><string>/bin/sh</string><string>${script}</string></array>
  <key>StartCalendarInterval</key><dict><key>Weekday</key><integer>1</integer><key>Hour</key><integer>10</integer><key>Minute</key><integer>17</integer></dict>
  <key>RunAtLoad</key><false/>
</dict></plist>
`);
      const uid = String(process.getuid());
      sh('launchctl', ['bootout', `gui/${uid}/${JOB}`]);
      let r = sh('launchctl', ['bootstrap', `gui/${uid}`, plist]);
      if (r.status !== 0) r = sh('launchctl', ['load', '-w', plist]);
      if (r.status !== 0) { log(`  FAILED  launchd: ${(r.stderr || r.stdout).trim()}`); return; }
    } else {
      if (!which('crontab')) { log('  SKIP    crontab not found; add this weekly job yourself: ' + script); return; }
      const cur = DRY ? '' : spawnSync('crontab', ['-l'], { encoding: 'utf8' }).stdout || '';
      const kept = cur.split('\n').filter((l) => l.trim() && !l.includes(CRON_TAG));
      const r = sh('crontab', ['-'], [...kept, `17 10 * * 1 /bin/sh "${script}" ${CRON_TAG}`, ''].join('\n'));
      if (r.status !== 0) { log(`  FAILED  crontab: ${(r.stderr || r.stdout).trim()}`); return; }
    }
  }
  state.autoUpdate = { schedule: SCHEDULE, script, log: logFile, kit: KIT, npxSkills: Boolean(npxSkills) };
  log(`  on      ${SCHEDULE}. Log: ${logFile}. Turn off: node install.mjs --no-auto-update`);
}

function disableAutoUpdate(state) {
  if (!state.autoUpdate && !AUTO_OFF) return;
  log('• auto-update');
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
  log('  off     weekly auto-update removed');
}

// ---------- install ----------
function removeCopies(dir, why) {
  for (const s of SKILLS) {
    const d = path.join(dir, s);
    if (!fs.existsSync(d)) continue;
    if (!DRY) fs.rmSync(d, { recursive: true, force: true });
    log(`  removed ${d} (${why})`);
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

function installSkills(name, a, done) {
  const dir = H(a.skills);
  // Avoid loading the same skill twice: skip if this agent already reads a folder that has them.
  // Linked to the shared folder by `npx skills`: same content, so leave the links for
  // `npx skills update` to manage (and for apps that only read this folder).
  if (hasPodsSkills(dir) && SKILLS.every((s) => real(path.join(dir, s)) === real(H(`.agents/skills/${s}`)))) {
    log(`  ok      ${dir} (linked to ~/.agents/skills by npx skills)`); done.add(real(dir)); return;
  }
  const covered = a.readsSkills.find((rel) => done.has(real(H(rel))) || hasPodsSkills(H(rel)));
  if (covered) {
    log(`  ok      ${name} already loads the skills from ~/${covered} (no duplicate copy)`);
    if (real(dir) !== real(H(covered))) removeCopies(dir, 'duplicate');
    return;
  }
  if (done.has(real(dir))) { log(`  ok      ${dir} (same folder as another agent, already done)`); return; }
  done.add(real(dir));
  for (const s of SKILLS) {
    const dest = path.join(dir, s);
    if (!DRY) {
      fs.rmSync(dest, { recursive: true, force: true });
      fs.mkdirSync(dir, { recursive: true });
      fs.cpSync(path.join(KIT, 'skills', s), dest, { recursive: true });
    }
    log(`  skill   ${dest}`);
  }
}

function installRules(name, a, block, done) {
  if (a.rulesMode === 'none') {
    log(`  note    ${name} has no global rules file; the [ORCA-PODS] task header carries the protocol.`);
    return;
  }
  const file = H(a.rules);
  if (a.rulesMode === 'fallback' && !fs.existsSync(file)) {
    const fb = H(a.fallbackRules);
    if (hasBlock(fb) || done.has(real(fb))) {
      log(`  ok      ${name} reads ~/${a.fallbackRules} (has the rules); not creating ${file}`);
      return;
    }
  }
  if (done.has(real(file))) { log(`  ok      ${file} (same file as another agent, already done)`); return; }
  done.add(real(file));
  upsertBlock(file, block);
}

function install() {
  const state = loadState();
  const t = targets();
  if (!t.length) {
    console.log('No supported agent CLI found (claude, codex, agy, opencode, cursor-agent). Install one, or use --all / --with.');
    process.exit(1);
  }
  log(`orca-pods ${VERSION} → ${HOME}\nAgents: ${t.map(([n]) => n).join(', ')}`);

  log('• ~/.orca-pods');
  for (const f of ['pods-doctor.mjs', 'agents.mjs']) {
    write(path.join(POD_HOME, 'bin', f), read(path.join(KIT, 'bin', f)));
    log(`  file    ${path.join(POD_HOME, 'bin', f)}`);
  }
  mergeModels();
  write(path.join(POD_HOME, 'README.md'), read(path.join(KIT, 'README.md')));

  const block = read(path.join(KIT, 'global', 'instructions-block.md'));
  const doneSkills = new Set();
  const doneRules = new Set();
  migrateFromGemini(t);
  // core agents first so extras can reuse their folders
  for (const [name, a] of [...t].sort((x, y) => Number(y[1].core) - Number(x[1].core))) {
    log(`• ${name}`);
    installSkills(name, a, doneSkills);
    installRules(name, a, block, doneRules);
    if (name === 'codex') {
      editCodexToml();
      for (const f of fs.readdirSync(path.join(KIT, 'codex-agents'))) {
        const dest = H(`.codex/agents/${f}`);
        if (fs.existsSync(dest) && !FORCE) { log(`  ok      ${dest} (exists, kept; --force to replace)`); continue; }
        if (fs.existsSync(dest)) backup(dest);
        write(dest, read(path.join(KIT, 'codex-agents', f)));
        log(`  agent   ${dest}`);
      }
    }
  }

  state.installedAt = new Date().toISOString();
  state.kitVersion = VERSION;
  state.agents = t.map(([n]) => n);
  if (AUTO_OFF) disableAutoUpdate(state);
  else if (AUTO_ON) enableAutoUpdate(state);
  else if (state.autoUpdate) log(`• auto-update: on (${state.autoUpdate.schedule}). Turn off: node install.mjs --no-auto-update`);
  write(STATE_FILE, `${JSON.stringify(state, null, 2)}\n`);

  console.log('\n— doctor —');
  if (!DRY) spawnSync(process.execPath, [path.join(POD_HOME, 'bin', 'pods-doctor.mjs'), '--home', HOME], { stdio: 'inherit' });
  console.log('\nNext: in Orca, turn on Settings → AI Capabilities → Orchestration, restart your agent sessions, then just type what you want built.');
}

// ---------- uninstall ----------
function uninstall() {
  const state = loadState();
  log(`Removing orca-pods from ${HOME}`);
  disableAutoUpdate(state);
  const seen = new Set();
  for (const [name, a] of Object.entries(AGENTS)) {
    const dir = H(a.skills);
    if (!seen.has(real(dir))) {
      seen.add(real(dir));
      for (const s of SKILLS) {
        const d = path.join(dir, s);
        if (fs.existsSync(d)) { if (!DRY) fs.rmSync(d, { recursive: true, force: true }); log(`  removed ${d}`); }
      }
    }
    if (a.rules) removeBlock(H(a.rules));
    if (name === 'claude') revertClaudeSettings(state);
    if (name === 'codex') {
      revertCodexToml();
      for (const f of fs.readdirSync(path.join(KIT, 'codex-agents'))) {
        const p = H(`.codex/agents/${f}`);
        if (fs.existsSync(p) && read(p).startsWith('# orca-pods')) { if (!DRY) fs.rmSync(p); log(`  removed ${p}`); }
      }
    }
  }
  if (fs.existsSync(POD_HOME)) { if (!DRY) fs.rmSync(POD_HOME, { recursive: true, force: true }); log(`  removed ${POD_HOME}`); }
  if (!DRY) {
    for (const a of Object.values(AGENTS)) {
      const files = [a.rules, `${a.dir}/settings.json`, `${a.dir}/config.toml`].filter(Boolean);
      for (const rel of files) {
        const p = H(rel);
        try {
          if (fs.lstatSync(p).isFile() && /^\s*(\{\s*\})?\s*$/.test(read(p))) { fs.rmSync(p); log(`  removed empty ${p}`); }
        } catch { /* not there */ }
      }
      for (const rel of [a.skills, `${a.dir}/agents`]) {
        const p = H(rel);
        try {
          if (fs.lstatSync(p).isDirectory() && fs.readdirSync(p).length === 0) { fs.rmdirSync(p); log(`  removed empty ${p}`); }
        } catch { /* not there */ }
      }
    }
  }
  console.log('Done. Backups (*.bak-orca-pods-*) were left next to the files that changed.');
}

if (Number(process.versions.node.split('.')[0]) < 18) { console.error('Node 18+ is required.'); process.exit(1); }
UNINSTALL ? uninstall() : install();
