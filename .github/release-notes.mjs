// Prints one version's notes from CHANGELOG.md: node .github/release-notes.mjs 1.16.0
import fs from 'node:fs';
const version = process.argv[2];
const text = fs.readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const part = text.split(/^(?=## \[)/m).find((s) => s.startsWith(`## [${version}]`));
if (!part) { console.error(`CHANGELOG.md has no section for ${version}.`); process.exit(1); }
// Wrapped lines would show up as line breaks on GitHub, so join them again.
console.log(part.replace(/^## .*\n+/, '').replace(/^\[[\d.]+\]: .*$/gm, '').replace(/\n {2,}(?=\S)(?!-)/g, ' ').trim());
