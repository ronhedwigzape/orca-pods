import './tmp.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'skills', 'orca-pods', 'scripts', 'skills.mjs');

function machine() {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pods-skills-')));
  const home = path.join(root, 'home'); const dir = path.join(root, 'repo');
  fs.mkdirSync(home); fs.mkdirSync(dir);
  const add = (base, folder, name, description, extra = '') => {
    const d = path.join(base, folder, name); fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(d, 'SKILL.md'), `---\nname: ${name}\ndescription: ${description}\n${extra}---\n\n# ${name}\n`);
    return path.join(d, 'SKILL.md');
  };
  const run = (...args) => {
    const r = spawnSync(process.execPath, [SCRIPT, ...args, '--dir', dir, '--home', home, '--json'], { encoding: 'utf8' });
    return { code: r.status, err: r.stderr, out: r.status === 0 ? JSON.parse(r.stdout) : null };
  };
  const names = (...args) => run('find', ...args).out.skills.map((s) => s.name);
  return { home, dir, add, run, names };
}

test('finds skills on the machine and in the project', () => {
  const m = machine();
  m.add(m.home, '.agents/skills', 'tdd', 'Write tests first');
  m.add(m.home, '.claude/skills', 'web-tests', 'Browser tests');
  m.add(m.dir, '.agents/skills', 'repo-tests', 'How this repo runs tests');
  const { skills } = m.run('find', '--for', 'tests').out;
  assert.deepEqual(skills.map((s) => s.name).sort(), ['repo-tests', 'tdd', 'web-tests']);
  assert.equal(skills.find((s) => s.name === 'repo-tests').scope, 'project');
  assert.ok(skills.every((s) => path.isAbsolute(s.path) && fs.existsSync(s.path)));
});

test('puts the best match first and leaves out unrelated skills', () => {
  const m = machine();
  m.add(m.home, '.agents/skills', 'react-native-navigation', 'Screens and deep links in React Native apps');
  m.add(m.home, '.agents/skills', 'react-hooks', 'React hooks');
  m.add(m.home, '.agents/skills', 'blender', 'Model 3D scenes');
  assert.deepEqual(m.names('--for', 'fix react native navigation'), ['react-native-navigation', 'react-hooks']);
});

test('the project version wins over a global skill with the same name', () => {
  const m = machine();
  m.add(m.home, '.agents/skills', 'deploy', 'Global deploy');
  const own = m.add(m.dir, '.claude/skills', 'deploy', 'Project deploy');
  const { skills } = m.run('find', '--for', 'deploy').out;
  assert.deepEqual(skills.map((s) => s.path), [own]);
});

test('a linked copy is listed once', () => {
  const m = machine();
  m.add(m.home, '.agents/skills', 'tdd', 'tests');
  fs.mkdirSync(path.join(m.home, '.claude/skills'), { recursive: true });
  fs.symlinkSync(path.join(m.home, '.agents/skills/tdd'), path.join(m.home, '.claude/skills/tdd-link'), 'junction');
  assert.deepEqual(m.names('--for', 'tests'), ['tdd']);
});

test('leaves out pods itself, interactive skills and skills only the user may start', () => {
  const m = machine();
  m.add(m.home, '.agents/skills', 'orca-pods', 'plan tests');
  m.add(m.home, '.agents/skills', 'brainstorming', 'plan tests');
  m.add(m.home, '.agents/skills', 'ship', 'plan tests', 'disable-model-invocation: true\n');
  m.add(m.home, '.agents/skills', 'tdd', 'plan tests');
  assert.deepEqual(m.names('--for', 'tests'), ['tdd']);
  assert.deepEqual(m.names('--for', 'tests', '--manual').sort(), ['ship', 'tdd']);
});

test('reads quoted and folded descriptions', () => {
  const m = machine();
  m.add(m.home, '.agents/skills', 'one', '"Use for: payments"');
  m.add(m.home, '.agents/skills', 'two', '>-\n  Handles\n  payments safely');
  const { skills } = m.run('find', '--for', 'payments').out;
  assert.deepEqual(skills.map((s) => s.description).sort(), ['Handles payments safely', 'Use for: payments']);
});

test('finds skills in installed Claude plugins', () => {
  const m = machine();
  const plugin = path.join(m.home, '.claude/plugins/cache/x/1.0');
  m.add(plugin, 'skills', 'interrogate', 'Adversarial review');
  fs.writeFileSync(path.join(m.home, '.claude/plugins/installed_plugins.json'), JSON.stringify({ version: 2, plugins: { 'x@y': [{ scope: 'user', installPath: plugin }] } }));
  assert.deepEqual(m.names('--for', 'review'), ['interrogate']);
});

test('finds skills in enabled Codex plugins, newest version only, and in Cursor plugins', () => {
  const m = machine(); const cache = path.join(m.home, '.codex/plugins/cache/market');
  m.add(path.join(cache, 'pdf/1.9.0'), 'skills', 'pdf-old', 'pdf files');
  m.add(path.join(cache, 'pdf/1.10.0'), 'skills', 'pdf-new', 'pdf files');
  m.add(path.join(cache, 'off/1.0.0'), 'skills', 'pdf-off', 'pdf files');
  m.add(path.join(m.home, '.cursor/plugins/local/mine'), 'skills', 'pdf-cursor', 'pdf files');
  fs.writeFileSync(path.join(m.home, '.codex/config.toml'), '[plugins."pdf@market"]\nenabled = true\n\n[plugins."off@market"]\nenabled = false\n');
  assert.deepEqual(m.names('--for', 'pdf'), ['pdf-cursor', 'pdf-new']);
});

test('a broken skill does not stop the search', () => {
  const m = machine();
  fs.mkdirSync(path.join(m.home, '.agents/skills/broken'), { recursive: true });
  fs.writeFileSync(path.join(m.home, '.agents/skills/broken/SKILL.md'), 'no frontmatter');
  m.add(m.home, '.agents/skills', 'tdd', 'tests');
  assert.deepEqual(m.names('--for', 'tests'), ['tdd']);
});

test('a skill that does not help in two items is benched for this project', () => {
  const m = machine();
  m.add(m.home, '.agents/skills', 'tdd', 'tests');
  m.run('log', '--name', 'tdd', '--run', '1', '--item', 'a', '--helped', 'no');
  m.run('log', '--name', 'tdd', '--run', '1', '--item', 'a', '--helped', 'no');
  assert.deepEqual(m.names('--for', 'tests'), ['tdd']);
  assert.equal(m.run('log', '--name', 'tdd', '--run', '1', '--item', 'b', '--helped', 'no').out.benched, true);
  const { out } = m.run('find', '--for', 'tests');
  assert.deepEqual(out.skills, []);
  assert.deepEqual(out.benched, ['tdd']);
});

test('a skill that helps as often as not stays', () => {
  const m = machine();
  m.add(m.home, '.agents/skills', 'tdd', 'tests');
  for (const [item, helped] of [['a', 'no'], ['b', 'no'], ['c', 'yes'], ['d', 'yes']]) m.run('log', '--name', 'tdd', '--run', '1', '--item', item, '--helped', helped);
  assert.deepEqual(m.names('--for', 'tests'), ['tdd']);
});

test("lists skills for the role's craft separately", () => {
  const m = machine();
  m.add(m.home, '.agents/skills', 'react-native', 'React Native screens');
  m.add(m.home, '.agents/skills', 'tdd', 'Test-driven development');
  const { out } = m.run('find', '--for', 'react native login', '--role', 'test-writer');
  assert.deepEqual(out.skills.map((x) => x.name), ['react-native']);
  assert.deepEqual(out.craft.map((x) => x.name), ['tdd']);
  assert.equal(m.run('find', '--for', 'x', '--role', 'chef').code, 1);
});

test("skills the project's instructions name come first, even without a word match", () => {
  const m = machine();
  m.add(m.home, '.agents/skills', 'house-style', 'Layout conventions');
  m.add(m.home, '.agents/skills', 'share', 'Share things');
  m.add(m.home, '.agents/skills', 'payments', 'Payments');
  fs.mkdirSync(path.join(m.dir, 'packages/api'), { recursive: true });
  fs.writeFileSync(path.join(m.dir, 'AGENTS.md'), 'Use house-style for UI. Never share secrets.');
  fs.writeFileSync(path.join(m.dir, 'packages/api/AGENTS.md'), 'Run `/payments` first.');
  const { out } = m.run('find', '--for', 'unrelated');
  assert.deepEqual(out.named.map((x) => [x.name, x.namedIn]), [['house-style', ['AGENTS.md']], ['payments', ['packages/api/AGENTS.md']]]);
  assert.deepEqual(out.instructions, ['AGENTS.md', 'packages/api/AGENTS.md']);
});

test("an interactive skill the project names is marked for the coordinator", () => {
  const m = machine();
  m.add(m.home, '.agents/skills', 'grill-with-docs', 'Ask the user questions');
  fs.writeFileSync(path.join(m.dir, 'AGENTS.md'), 'First run `/grill-with-docs`.');
  const { out } = m.run('find', '--for', 'questions');
  assert.deepEqual(out.named.map((x) => [x.name, x.forWorkers]), [['grill-with-docs', false]]);
  assert.deepEqual(out.skills, []);
});

test('a skill the project names is not repeated, and is never benched', () => {
  const m = machine();
  m.add(m.home, '.agents/skills', 'tdd', 'tests');
  fs.writeFileSync(path.join(m.dir, 'CLAUDE.md'), 'Follow `tdd`.');
  for (const item of ['a', 'b']) m.run('log', '--name', 'tdd', '--run', '1', '--item', item, '--helped', 'no');
  const { out } = m.run('find', '--for', 'tests');
  assert.deepEqual([out.named.length, out.skills.length, out.benched.length], [1, 0, 0]);
});

test('between equal matches, project skills and skills that helped before come first', () => {
  const m = machine();
  for (const n of ['a-test', 'b-test', 'c-test']) m.add(m.home, '.agents/skills', n, 'x');
  m.add(m.dir, '.agents/skills', 'd-test', 'x');
  m.run('log', '--name', 'c-test', '--run', '1', '--item', 'a', '--helped', 'yes');
  assert.deepEqual(m.names('--for', 'test'), ['d-test', 'c-test', 'a-test', 'b-test']);
});

test('no match is an empty list, and missing input is an error', () => {
  const m = machine();
  assert.deepEqual(m.names('--for', 'anything'), []);
  assert.equal(m.run('find').code, 1);
  assert.equal(m.run('log', '--name', 'x', '--run', '1', '--item', 'a', '--helped', 'maybe').code, 1);
});

test('a damaged history does not stop the search, but logging refuses to overwrite it', () => {
  const m = machine(); m.add(m.home, '.agents/skills', 'tdd', 'tests');
  fs.mkdirSync(path.join(m.dir, '.pods'), { recursive: true }); fs.writeFileSync(path.join(m.dir, '.pods/skills.json'), '{oops');
  assert.deepEqual(m.names('--for', 'tests'), ['tdd']);
  assert.equal(m.run('log', '--name', 'tdd', '--run', '1', '--item', 'a', '--helped', 'no').code, 1);
  assert.equal(fs.readFileSync(path.join(m.dir, '.pods/skills.json'), 'utf8'), '{oops');
});

test('the plain list shows every instruction file and every named skill', () => {
  const m = machine();
  for (let i = 0; i < 9; i++) { fs.mkdirSync(path.join(m.dir, `p${i}`)); fs.writeFileSync(path.join(m.dir, `p${i}`, 'AGENTS.md'), `Use \`skill-number-${i}-with-a-long-name-for-the-cap\`.`); m.add(m.home, '.agents/skills', `skill-number-${i}-with-a-long-name-for-the-cap`, 'x'); }
  for (let i = 0; i < 40; i++) { fs.appendFileSync(path.join(m.dir, 'p0', 'AGENTS.md'), ` \`extra-skill-${i}-with-a-long-name-for-the-cap\``); m.add(m.home, '.agents/skills', `extra-skill-${i}-with-a-long-name-for-the-cap`, 'x'); }
  const r = spawnSync(process.execPath, [SCRIPT, 'find', '--for', 'x', '--dir', m.dir, '--home', m.home], { encoding: 'utf8' });
  for (let i = 0; i < 9; i++) assert.match(r.stdout, new RegExp(`p${i}/AGENTS\\.md`));
  for (let i = 0; i < 40; i++) assert.match(r.stdout, new RegExp(`extra-skill-${i}-with`));
});

test('a skill loses its helped boost when a later log reverses it', () => {
  const m = machine();
  for (const n of ['a-test', 'b-test']) m.add(m.home, '.agents/skills', n, 'x');
  m.run('log', '--name', 'b-test', '--run', '1', '--item', 'a', '--helped', 'yes');
  assert.deepEqual(m.names('--for', 'test'), ['b-test', 'a-test']);
  m.run('log', '--name', 'b-test', '--run', '1', '--item', 'a', '--helped', 'no');
  assert.deepEqual(m.names('--for', 'test'), ['a-test', 'b-test']);
});

test('picks the best installed skills for a project and diff (pstack, ui-ux-pro-max, impeccable, unslop)', () => {
  const m = machine();
  const git = (...a) => { const r = spawnSync('git', ['-c', 'user.name=R', '-c', 'user.email=r@x.invalid', ...a], { cwd: m.dir, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  git('init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(m.dir, 'package.json'), JSON.stringify({ dependencies: { react: '^19.0.0' } }));
  git('add', '-A'); git('commit', '-qm', 'start');
  const base = git('rev-parse', 'HEAD');
  m.add(m.home, '.agents/skills', 'ui-ux-pro-max', 'UI UX design system, layout, accessibility and frontend components');
  m.add(m.home, '.agents/skills', 'unslop', 'Rewrite AI tells and filler in prose and copy');
  m.add(m.home, '.agents/skills', 'pstack-principles', 'Lauren Tan pstack engineering principles and no-comments code review');
  fs.mkdirSync(path.join(m.dir, 'src/components'), { recursive: true });
  fs.writeFileSync(path.join(m.dir, 'src/components/Card.tsx'), 'export const Card = () => <div />;\n');
  fs.writeFileSync(path.join(m.dir, 'README.md'), 'Docs\n');
  git('add', '-A'); git('commit', '-qm', 'feat: card and docs');
  const uiDiff = m.run('find', '--range', `${base}..HEAD`).out;
  assert.deepEqual(uiDiff.skills.map((s) => s.name).sort(), ['pstack-principles', 'ui-ux-pro-max', 'unslop']);

  const afterUi = git('rev-parse', 'HEAD');
  fs.mkdirSync(path.join(m.dir, 'server'), { recursive: true });
  fs.writeFileSync(path.join(m.dir, 'server/jobs.js'), 'export const run = () => true;\n');
  git('add', '-A'); git('commit', '-qm', 'feat: jobs');
  const backendDiff = m.run('find', '--range', `${afterUi}..HEAD`).out;
  assert.deepEqual(backendDiff.skills.map((s) => s.name), ['pstack-principles']);
});

test('routing: only super complex work starts pods, and every pods worker applies all the principles', () => {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
  const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
  for (const p of ['setup/global/instructions-block.md', 'skills/orca-pods/SKILL.md', 'docs/usage.md', 'README.md']) {
    const s = read(p);
    assert.match(s, /super\s+complex/i, p);
    assert.doesNotMatch(s, /bug one agent already failed to fix/, p);
  }
  const principles = read('skills/orca-pods-worker/principles.md');
  for (const rule of ['laziness-protocol', 'foundational-thinking', 'redesign-from-first-principles', 'attack-the-premise', 'subtract-before-you-add',
    'minimize-reader-load', 'outcome-oriented-execution', 'experience-first', 'exhaust-the-design-space', 'build-the-lever', 'model-the-domain',
    'boundary-discipline', 'type-system-discipline', 'make-operations-idempotent', 'migrate-callers-then-delete-legacy-apis',
    'separate-before-serializing-shared-state', 'prove-it-works', 'fix-root-causes', 'sequence-verifiable-units', 'test-behavior-not-implementation',
    'explain-the-number', 'guard-the-context-window', 'never-block-on-the-human', 'encode-lessons-in-structure',
    'in-your-own-words', 'blast-radius', 'think before coding', 'simplicity first', 'surgical changes', 'goal-driven execution']) assert.ok(principles.includes(rule), rule);
  assert.match(read('skills/orca-pods-worker/SKILL.md'), /Always apply every rule in\s+`principles.md`/);
});
