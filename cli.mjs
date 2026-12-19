#!/usr/bin/env node
// orca-pods command: a short front for the scripts that ship inside the orca-pods skill.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { runTool } from './skills/orca-pods/kit/bin/agents.mjs';
import { createUi } from './skills/orca-pods/kit/bin/ui.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ADD_CMD = 'npx skills add ronhedwigzape/orca-pods -g -y';
const LONG = 'npx -y --allow-git=root ronhedwigzape/orca-pods';
// What to type to run this again. `orca-pods` works only once it's installed; npx and friends put a temporary
// copy on PATH that is gone afterwards, so that one doesn't count.
const ME = (process.env.PATH || process.env.Path || '').split(path.delimiter)
  .some((d) => d && !/[\\/](_npx|dlx[^\\/]*|bunx-[^\\/]*|node_modules)[\\/]/.test(`${d}${path.sep}`) && ['orca-pods', 'orca-pods.cmd', 'orca-pods.exe'].some((f) => fs.existsSync(path.join(d, f)))) ? 'orca-pods' : LONG;
const GET_CMD = 'npm install -g --allow-git=root ronhedwigzape/orca-pods';
const HELP = `Usage: orca-pods [command] [options]

Commands:
  (none), setup     Set up Orca Pods, or update it if there's a newer version
  doctor            Check your agents, models and setup
  space             Show the disk space that pods worktrees use in this project
  space remove      Remove the finished ones, after you confirm
  reminders on      Tell you once a week when there's a newer version
  reminders off     Stop the reminders
  uninstall         Undo setup and remove the skills

Options:
  --dry-run         Preview setup or uninstall; change nothing
  --keep-skills     With uninstall: undo setup but leave the skills installed
  --version, --help

These commands only look after Orca Pods. To give it work, open your project in Orca,
start a chat with your agent, and type what you want there.

More setup options: https://github.com/ronhedwigzape/orca-pods/blob/master/docs/install.md#setup-options
Install the skills first: ${ADD_CMD}`;
const NOT_YET = `
The short command orca-pods isn't installed on this computer yet. Install it once:
  ${GET_CMD}
or type this wherever you see orca-pods:
  ${LONG}`;

// The same help, styled for a terminal.
function showHelp() {
  const ui = createUi(); if (!ui.fancy) { console.log(ME === LONG ? `${HELP}\n${NOT_YET}` : HELP); return; }
  const { c, put } = ui; const all = HELP.split('\n'); const rows = all.map((l) => l.match(/^ {2}(\S.*?)(?: {2,}(.*))?$/));
  const at = all.indexOf('Options:'); ui.logo(); put(c.muted('Agent work you can trust, for Orca')); put();
  rows.slice(0, at).filter(Boolean).forEach(([, name, text]) => put(`  ${c.muted('$')} ${c.text(`orca-pods${name.startsWith('(') ? '' : ` ${name}`}`.padEnd(26))} ${c.muted(text)}`));
  put(); rows.slice(at).filter(Boolean).forEach(([, name, text]) => put(`    ${c.text(name.padEnd(26))} ${c.muted(text || '')}`));
  put(); put(`${c.muted('install first:')} ${ADD_CMD}`); put();
  if (ME === LONG) { put(c.yellow("The short command orca-pods isn't installed on this computer yet.")); put(`${c.muted('Install it once:')} ${GET_CMD}`); put(`${c.muted('Or type this in place of orca-pods:')} ${LONG}`); put(); }
  put(c.muted('To give pods work, type it in a chat with your agent in Orca, not here.')); put(); put(`Learn more at ${c.text('https://github.com/ronhedwigzape/orca-pods')}`); put();
}
// Says what went wrong and what to type instead, on the error stream.
function problem(text, ...commands) {
  const ui = createUi({ out: process.stderr });
  if (!ui.fancy) { console.error(`${text}${commands.length ? `\n\n${commands.map((x) => `  ${x}`).join('\n')}` : ''}`); return 1; }
  ui.intro('orca-pods'); ui.error(text); commands.forEach((x) => ui.info(x)); ui.outro('Nothing was changed.', '', false); return 1;
}
// Asks only a person at a terminal. Everyone else gets `otherwise`.
async function ask(text, otherwise) {
  const ui = createUi(); if (!ui.fancy || !process.stdin.isTTY) return otherwise;
  ui.intro('orca-pods'); const yes = await ui.confirm(text); ui.outro(yes ? 'OK' : 'Nothing was changed.', '', yes); return yes;
}

// ---------- what did they mean? ----------
const MEANT = {
  setup: ['setup', 'set-up', 'update', 'install', 'init', 'start', 'run', 'upgrade', 'add'],
  doctor: ['doctor', 'check', 'status', 'health', 'diagnose', 'test', 'models', 'agents'],
  space: ['space', 'disk', 'storage', 'worktrees', 'size'],
  'space remove': ['clean', 'cleanup', 'prune'],
  'reminders on': ['reminders', 'reminder', 'remind', 'notify', 'auto-update'],
  uninstall: ['uninstall', 'remove', 'delete', 'rm'],
  '--help': ['help', 'commands', 'list', 'h'],
  '--version': ['version', 'v'],
};
// How many letters differ; two swapped letters count as one.
function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
function closest(word, names) {
  const w = word.toLowerCase().replace(/^-+/, ''); const limit = w.length < 4 ? 0 : w.length < 7 ? 1 : 2;
  const best = names.map((n) => [distance(w, n.replace(/^-+/, '')), n]).sort((x, y) => x[0] - y[0])[0]; return best && best[0] <= limit ? best[1] : null;
}
function guess(word) {
  const hit = closest(word, Object.values(MEANT).flat()); return hit && Object.keys(MEANT).find((k) => MEANT[k].includes(hit));
}
// A command nobody knows: offer the likely one, or show them all. Never runs a guess without a yes, and
// never offers to run one that removes things.
async function unknown(args) {
  const flag = args.findIndex((a) => a.startsWith('-')); const words = flag < 0 ? args : args.slice(0, flag); const typed = words.join(' ');
  if (words.length > 2 || /\s/.test(words[0])) return problem(`"${typed}" isn't a command. If it's work for your agents, open your project in Orca, start a chat with your agent, and type it there. To see every command:`, `${ME} --help`);
  // With a second word, as in "add login", only a misspelled command counts.
  const cmd = words.length === 1 ? guess(words[0]) : closest(words[0], Object.keys(FLAGS));
  if (!cmd) { problem(`"${typed}" isn't an orca-pods command. Here is every command:`); showHelp(); return 1; }
  if (/remove|uninstall/.test(cmd)) return problem(`"${typed}" isn't an orca-pods command. To remove finished worktrees, or Orca Pods itself:`, `${ME} space remove`, `${ME} uninstall`);
  const text = `"${typed}" isn't an orca-pods command. Did you mean "${cmd}"?`;
  const yes = args.length === 1 ? await ask(`${text} Run it now?`, null) : null;
  return yes === null ? problem(text, `${ME} ${cmd}`) : yes ? main(cmd.split(' ')) : 1;
}

// What each command accepts. Anything else stops it, so a typing mistake never runs something unplanned:
// `uninstall --dryrun` must not uninstall.
const SETUP_FLAGS = ['--dry-run', '--no-update', '--all', '--with', '--force', '--full-access', '--reminders', '--no-reminders', '--auto-update', '--no-auto-update', '--home', '--yes', '-y'];
const FLAGS = {
  setup: SETUP_FLAGS, update: SETUP_FLAGS, doctor: ['--json', '--home'], space: ['--dir', '--worktree', '--yes', '-y', '--home'],
  uninstall: ['--dry-run', '--keep-skills', '--yes', '-y', '--home'], reminders: ['--dry-run', '--home'], 'auto-update': ['--dry-run', '--home'],
};
const WORDS = { space: ['remove'], reminders: ['on', 'off'], 'auto-update': ['on', 'off'] };
const VALUES = ['--home', '--with', '--dir', '--worktree'];
function mistake(command, rest) {
  const name = command === 'setup' ? '' : ` ${command}`; const words = WORDS[command] || [];
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (VALUES.includes(a) && FLAGS[command].includes(a)) { if (!rest[i + 1] || rest[i + 1].startsWith('-')) return [`${a} needs a value after it.`, `${ME} --help`]; i++; continue; }
    if (FLAGS[command].includes(a) || (i === 0 && words.includes(a))) continue;
    if (command === 'setup' && guess(a)) return [`"${a}" isn't an option. Did you mean this command?`, `${ME} ${guess(a)}`];
    if (command === 'space' && i === 0 && !a.startsWith('-')) return [`"space ${a}" isn't a command. Use one of these:`, `${ME} space`, `${ME} space remove`];
    if (words.includes('on') && i === 0) break;
    const near = closest(a.startsWith('-') ? a : `--${a}`, FLAGS[command].filter((f) => f.startsWith('--')));
    return [`"${a}" isn't an option of ${command}.${near ? ' Did you mean:' : ' To see every command and option:'}`, near ? `${ME}${name} ${near}` : `${ME} --help`];
  }
  if (words.includes('on') && !words.includes(rest[0])) return ['Say whether you want the weekly reminders on or off:', `${ME} reminders on`, `${ME} reminders off`];
  return null;
}

const argv = process.argv.slice(2);
const homeAt = argv.indexOf('--home');
const HOME = path.resolve((homeAt >= 0 && argv[homeAt + 1]) || os.homedir());

// The doctor and space come from the installed skills, so they match what your agents load. Setup ships only with
// this command: the skills hold no installer, so nothing your agents load can change your setup.
const findKit = () => ['.agents', '.claude', '.gemini/config', '.codex', '.cursor', '.config/opencode']
  .map((d) => path.join(HOME, ...d.split('/'), 'skills', 'orca-pods'))
  .filter((skill) => fs.existsSync(path.join(skill, 'SKILL.md')) && fs.existsSync(path.join(skill, 'kit', 'bin', 'pods-doctor.mjs')))
  .map((skill) => path.join(skill, 'kit'))[0];
let installed = findKit();
let kit = installed || path.join(HERE, 'skills', 'orca-pods', 'kit');
const SETUP = process.env.ORCA_PODS_SETUP || path.join(HERE, 'setup', 'install.mjs'); // the variable is for the tests
const start = (file, args, env = {}) => spawnSync(process.execPath, [file, ...args], { stdio: 'inherit', env: { ...process.env, ORCA_PODS_CMD: ME, ...env } }).status ?? 1;
const run = (script, args, env) => start(path.join(kit, script), args, env);

async function setup(args) {
  if (!installed) {
    const text = "The Orca Pods skills aren't installed.";
    const yes = args.includes('--dry-run') ? null : await ask(`${text} Install them now with "${ADD_CMD}"?`, null);
    if (yes === false) return 1;
    if (yes) { runTool('npx', ['-y', ...ADD_CMD.split(' ').slice(1)], { stdio: 'inherit', env: { ...process.env, HOME, USERPROFILE: HOME } }); installed = findKit(); kit = installed || kit; }
    if (!installed) return problem(`${text} Run this first, in your normal terminal:`, ADD_CMD);
  }
  return start(SETUP, args);
}

async function uninstall(args) {
  const keep = args.includes('--keep-skills'); const dry = args.includes('--dry-run');
  if (!dry && !args.includes('--yes') && !args.includes('-y') && !(await ask(`Undo the setup${keep ? '' : ' and remove the Orca Pods skills'} on this computer?`, true))) return 1;
  const status = start(SETUP, ['--uninstall', ...args.filter((a) => a !== '--keep-skills')], keep ? {} : { ORCA_PODS_SKILLS_NEXT: '1' });
  if (status !== 0 || keep) return status;
  const cmd = ['-y', 'skills', 'remove', 'orca-pods', 'orca-pods-worker', '-g', '-y'];
  if (dry) { console.log(`[dry-run] would run: npx ${cmd.join(' ')}`); return 0; }
  const env = { ...process.env, HOME, USERPROFILE: HOME };
  return runTool('npx', cmd, { stdio: 'inherit', env }).status ?? 1;
}

async function main(args) {
  if (['help', '--help', '-h'].includes(args[0]) || args.includes('--help') || args.includes('-h')) { showHelp(); return 0; }
  if (['--version', '-v', '-V'].includes(args[0])) { console.log(JSON.parse(fs.readFileSync(path.join(HERE, 'package.json'), 'utf8')).version); return 0; }
  // No command means setup, so `orca-pods --dry-run` works too.
  const [command, ...rest] = !args.length || args[0].startsWith('-') ? ['setup', ...args] : args;
  if (!Object.hasOwn(FLAGS, command)) return unknown(args);
  const wrong = mistake(command, rest); if (wrong) return problem(...wrong);
  switch (command) {
    case 'doctor': return run('bin/pods-doctor.mjs', rest);
    case 'space':
      if (!fs.existsSync(path.join(kit, '../scripts/space.mjs'))) return problem('Update Orca Pods first:', ME);
      return run('../scripts/space.mjs', rest.map((a) => (a === '-y' ? '--yes' : a)));
    case 'uninstall': return uninstall(rest);
    case 'reminders': case 'auto-update': // the old name
      return setup([rest[0] === 'on' ? '--reminders' : '--no-auto-update', ...rest.slice(1)]);
    default: return setup(rest);
  }
}
process.exitCode = await main(argv);
