#!/usr/bin/env node
// orca-pods command: a short front for the scripts that ship inside the orca-pods skill.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { runTool } from './skills/orca-pods/kit/bin/agents.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ADD_CMD = 'npx skills add ronhedwigzape/orca-pods -g -y';
const HELP = `Usage: orca-pods [command] [options]

Commands:
  (none), setup     Set up Orca Pods, or update it if there's a newer version
  doctor            Check your agents, models and setup
  space             Show the disk space that pods worktrees use in this project
  space remove      Remove the finished ones, after you confirm
  auto-update on    Update by itself once a week
  auto-update off   Stop weekly updates
  uninstall         Undo setup and remove the skills

Options:
  --dry-run         Preview setup or uninstall; change nothing
  --keep-skills     With uninstall: undo setup but leave the skills installed
  --version, --help

More setup options: https://github.com/ronhedwigzape/orca-pods#setup-options
Install the skills first: ${ADD_CMD}`;

const argv = process.argv.slice(2);
// No command means setup, so `orca-pods --dry-run` works too.
const bare = !argv.length || (argv[0].startsWith('-') && !['--help', '-h', '--version', '-v'].includes(argv[0]));
const [command, ...rest] = bare ? ['setup', ...argv] : argv;
const homeAt = rest.indexOf('--home');
const HOME = path.resolve((homeAt >= 0 && rest[homeAt + 1]) || os.homedir());

// The installed copy is preferred, so setup always matches the skills your agents load.
const installed = ['.agents', '.claude', '.gemini/config', '.codex', '.cursor', '.config/opencode']
  .map((d) => path.join(HOME, ...d.split('/'), 'skills', 'orca-pods', 'kit'))
  .find((kit) => fs.existsSync(path.join(kit, 'install.mjs')));
const kit = installed || path.join(HERE, 'skills', 'orca-pods', 'kit');
const run = (script, args) => spawnSync(process.execPath, [path.join(kit, script), ...args], { stdio: 'inherit' }).status ?? 1;

function setup(args) {
  if (installed) return run('install.mjs', args);
  console.error(`The Orca Pods skills aren't installed, or are older than v1.7. Run this first, in your normal terminal:\n\n  ${ADD_CMD}`);
  return 1;
}

function uninstall(args) {
  const keep = args.includes('--keep-skills');
  const status = run('install.mjs', ['--uninstall', ...args.filter((a) => a !== '--keep-skills')]);
  if (status !== 0 || keep) return status;
  const cmd = ['-y', 'skills', 'remove', 'orca-pods', 'orca-pods-worker', '-g', '-y'];
  if (args.includes('--dry-run')) { console.log(`[dry-run] would run: npx ${cmd.join(' ')}`); return 0; }
  const env = { ...process.env, HOME, USERPROFILE: HOME };
  return runTool('npx', cmd, { stdio: 'inherit', env }).status ?? 1;
}

function main() {
  switch (command) {
    case 'setup': case 'update': return setup(rest);
    case 'doctor': return run('bin/pods-doctor.mjs', rest);
    case 'space':
      if (!fs.existsSync(path.join(kit, '../scripts/space.mjs'))) { console.error('Update Orca Pods first: run this command without "space".'); return 1; }
      return run('../scripts/space.mjs', rest);
    case 'uninstall': return uninstall(rest);
    case 'auto-update':
      if (rest[0] === 'on') return setup(['--auto-update', ...rest.slice(1)]);
      if (rest[0] === 'off') return setup(['--no-auto-update', ...rest.slice(1)]);
      console.error('Use: orca-pods auto-update on, or orca-pods auto-update off');
      return 1;
    case '--version': case '-v':
      console.log(JSON.parse(fs.readFileSync(path.join(HERE, 'package.json'), 'utf8')).version);
      return 0;
    case 'help': case '--help': case '-h': console.log(HELP); return 0;
    default: console.error(`Unknown command: ${command}\n\n${HELP}`); return 1;
  }
}
process.exitCode = main();
