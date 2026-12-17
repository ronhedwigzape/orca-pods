#!/usr/bin/env node
// Prints only the sections you need from one of this skill's files, so you don't read all of it.
//   node part.mjs templates.md header implementer verifier      node part.mjs modes.md quick
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const [file, ...names] = process.argv.slice(2); const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const stop = (m) => { console.error(m); process.exit(1); };
if (!/^[a-z]+\.md$/.test(file || '') || !fs.existsSync(path.join(dir, file))) stop('Name one of this skill\'s files, such as modes.md.');
const parts = fs.readFileSync(path.join(dir, file), 'utf8').split(/^(?=## )/m).slice(1).map((text) => ({ title: text.slice(3, text.indexOf('\n')).trim(), text: text.trim() }));
const key = (t) => t.toLowerCase().replace(/^\d+\.\s*/, '');
const found = names.map((n) => parts.find((p) => key(p.title) === n.toLowerCase()) || parts.find((p) => key(p.title).startsWith(n.toLowerCase())));
const missing = names.filter((n, i) => !found[i]);
if (!names.length || missing.length) stop(`${missing.length ? `Not found: ${missing.join(', ')}. ` : ''}Sections: ${parts.map((p) => p.title).join('; ')}`);
console.log([...new Set(found)].map((p) => p.text).join('\n\n'));
