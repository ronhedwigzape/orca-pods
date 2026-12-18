import './tmp.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SKILLS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'skills');
const SETUP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'setup', 'install.mjs');
const skip = process.platform === 'win32' ? 'uses stand-ins for launchctl and crontab' : false;
// A home folder of its own, and stand-ins that only write down how they were called.
function home(t) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pods home '))); t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const bin = path.join(dir, 'bin'); const calls = path.join(dir, 'calls.txt'); fs.mkdirSync(bin); fs.writeFileSync(calls, '');
  for (const n of ['launchctl', 'crontab', 'osascript', 'notify-send', 'npx', 'orca', 'orca-ide']) fs.writeFileSync(path.join(bin, n), `#!/bin/sh\necho "${n} $*" >> "${calls}"\n[ "${n} $1" = "crontab -" ] && cat >> "${calls}"\nexit 0\n`, { mode: 0o755 });
  fs.mkdirSync(path.join(dir, '.agents')); fs.cpSync(SKILLS, path.join(dir, '.agents/skills'), { recursive: true });
  const env = { ...process.env, HOME: dir, PATH: `${bin}:/usr/bin:/bin` }; const kit = path.join(dir, '.agents/skills/orca-pods');
  const state = path.join(dir, '.orca-pods/state.json'); const script = path.join(dir, '.orca-pods/autoupdate.sh');
  const setup = (...a) => { const r = spawnSync(process.execPath, [SETUP, '--home', dir, '--with', 'codex', '--no-update', ...a], { encoding: 'utf8', env }); assert.equal(r.status, 0, r.stderr); return r.stdout; };
  return { dir, env, kit, script, setup, state: () => JSON.parse(fs.readFileSync(state, 'utf8')), setState: (s) => fs.writeFileSync(state, JSON.stringify(s)), calls: () => fs.readFileSync(calls, 'utf8'), latest: (v) => fs.writeFileSync(path.join(dir, '.orca-pods/update-check.json'), JSON.stringify({ latest: v, checkedAt: Date.now() })) };
}

test('the weekly job shows a notice and never installs anything', { skip }, (t) => {
  const h = home(t); h.setup(); assert.equal(h.state().autoUpdate, undefined); assert.ok(!fs.existsSync(h.script)); // off unless asked
  for (const flag of ['--reminders', '--auto-update']) { h.setup(flag); assert.equal(h.state().autoUpdate.notifyOnly, true); assert.doesNotMatch(fs.readFileSync(h.script, 'utf8'), /npx -y|skills update|install\.mjs/); }
  h.latest('99.0.0'); const before = fs.readFileSync(path.join(h.kit, 'SKILL.md'), 'utf8'); const r = spawnSync('/bin/sh', [h.script], { encoding: 'utf8', env: h.env }); assert.equal(r.status, 0, r.stderr);
  assert.match(h.calls(), /(osascript|notify-send) .*Version 99\.0\.0 is available/); assert.doesNotMatch(h.calls(), /npx/); assert.equal(fs.readFileSync(path.join(h.kit, 'SKILL.md'), 'utf8'), before);
  const shown = h.calls(); h.latest('0.0.1'); spawnSync('/bin/sh', [h.script], { env: h.env }); assert.equal(h.calls(), shown); // quiet when up to date
  h.setup('--no-reminders'); assert.equal(h.state().autoUpdate, undefined); assert.ok(!fs.existsSync(h.script));
});

test('setup replaces a job from before v1.18 that installed updates by itself', { skip }, (t) => {
  const h = home(t); h.setup('--auto-update'); const { notifyOnly, ...old } = h.state().autoUpdate; h.setState({ ...h.state(), autoUpdate: old });
  fs.writeFileSync(h.script, '#!/bin/sh\nnpx -y skills update -g orca-pods\n'); const n = (h.calls().match(/bootout/g) || []).length;
  h.setup(); assert.equal(h.state().autoUpdate.notifyOnly, true); assert.match(fs.readFileSync(h.script, 'utf8'), /--notify/); assert.doesNotMatch(fs.readFileSync(h.script, 'utf8'), /skills update/);
  assert.equal((h.calls().match(/bootout/g) || []).length, n); // the old job may be running this setup, so it isn't stopped
});

test('the skills hold no installer and nothing that schedules or updates', () => {
  const files = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(d, e.name)) : [path.join(d, e.name)]));
  for (const f of files(SKILLS)) {
    assert.doesNotMatch(path.basename(f), /^install\./, f);
    assert.doesNotMatch(fs.readFileSync(f, 'utf8'), /schtasks|launchctl|crontab|skills update|kit\/install/, f);
  }
});

test('setup asks to turn on Orchestration only when it is off', { skip }, (t) => {
  const h = home(t); const orca = path.join(h.dir, 'bin', 'orca');
  const next = () => spawnSync(process.execPath, [SETUP, '--home', h.dir, '--with', 'codex', '--no-update'], { encoding: 'utf8', env: h.env }).stdout.split('\nNext: ')[1];
  assert.match(next(), /^In Orca, turn on Settings → AI Capabilities → Orchestration, then restart/);
  fs.writeFileSync(orca, '#!/bin/sh\n[ "$1 $2" = "skills get" ] && echo "name: orchestration"\nexit 0\n', { mode: 0o755 });
  assert.match(next(), /^Restart your agent sessions, then type what you want built\./);
});
