#!/usr/bin/env node
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const bundle = path.join(root, 'platform/dist/finance-canonical/index.mjs');

if (existsSync(bundle)) {
    process.exit(0);
}

console.error('[finance-canonical] Artefato ausente:', bundle);
console.error('[finance-canonical] Execute: npm run build:finance-canonical');
const r = spawnSync('npm', ['run', 'build:finance-canonical'], { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' });
process.exit(r.status === 0 && existsSync(bundle) ? 0 : 1);