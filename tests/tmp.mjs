// Keeps a test file's temporary folders in one place, and deletes them at the end.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pods-tests-'));
for (const k of ['TMPDIR', 'TEMP', 'TMP']) process.env[k] = dir;
process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }));
