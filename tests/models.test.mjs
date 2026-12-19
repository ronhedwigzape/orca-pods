import './tmp.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { tierOf, familyOf, adapt, newerFirst } from '../skills/orca-pods/kit/bin/agents.mjs';

const tmp = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pods-models-')), 'seen.json');
const best = (choices, tier, family) => choices.filter((m) => m.tier === tier && m.family === family).sort(newerFirst)[0]?.id;

test('every vendor: a model line pods knows keeps its tier in new versions and names', () => {
  for (const [id, tier, family] of [
    ['claude-opus-7', 'strong', 'anthropic'], ['claude-fable-6-1', 'top', 'anthropic'], ['claude-haiku-6', 'cheap', 'anthropic'],
    ['gpt-7.1-astra', 'top', 'openai'], ['gpt-7-sol', 'strong', 'openai'], ['gpt-7-luna', 'cheap', 'openai'],
    ['gemini-helium', 'fast', 'google'], ['gemini-5-neon', 'strong', 'google'],
    ['anthropic/claude-opus-6-fast', 'strong', 'anthropic'],
  ]) assert.deepEqual([tierOf(id), familyOf(id)], [tier, family], id);
});

test('a model pods has never heard of is rated from what its vendor says, or from its name', () => {
  assert.equal(tierOf('grok-5', 'Most capable model for complex coding'), 'strong');
  assert.equal(tierOf('gpt-8-zephyr', 'Fast and affordable model for easier tasks.'), 'cheap');
  assert.equal(tierOf('gemini-6-flash'), 'fast');
  assert.equal(tierOf('gemini-6-pro'), 'strong');
  assert.equal(tierOf('gemini-pro-orchestrator'), null);
});

test('Gemini Helium replacing Hydrogen: picked first while both are listed, and alone after', () => {
  const file = tmp();
  const both = [{ id: 'gemini-4-hydrogen' }, { id: 'gemini-helium' }, { id: 'gemini-4-neon' }];
  assert.deepEqual(adapt('cursor', both, file), []);
  assert.equal(best(both, 'fast', 'google'), 'gemini-helium');
  const after = [{ id: 'gemini-helium' }, { id: 'gemini-4-neon' }];
  adapt('cursor', after, file);
  assert.equal(best(after, 'fast', 'google'), 'gemini-helium');
});

test('a renamed model with no hint takes the tier of the one it replaced, and ranks above older ones', () => {
  const file = tmp();
  adapt('antigravity', [{ id: 'gemini-4-carbon' }, { id: 'gemini-4-neon' }, { id: 'gemini-3-carbon' }], file);
  const now = [{ id: 'gemini-quartz' }, { id: 'gemini-4-neon' }, { id: 'gemini-3-carbon' }];
  assert.deepEqual(adapt('antigravity', now, file), []);
  assert.equal(now[0].tier, 'top'); assert.equal(now[0].replaces, 'gemini-4-carbon');
  assert.equal(best(now, 'top', 'google'), 'gemini-quartz');
  const seen = JSON.parse(fs.readFileSync(file, 'utf8')).antigravity;
  assert.ok(!seen['gemini-4-carbon'] && seen['gemini-quartz'].tier === 'top');
});

test('a new model that nothing explains is named, so the doctor can warn about it, and only once', () => {
  const file = tmp();
  adapt('codex', [{ id: 'gpt-6-sol' }], file);
  assert.deepEqual(adapt('codex', [{ id: 'gpt-6-sol' }, { id: 'gpt-9-quill' }], file), ['gpt-9-quill']);
  assert.deepEqual(adapt('codex', [{ id: 'gpt-6-sol' }, { id: 'gpt-9-quill' }], file), []);
});
