import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const build = spawnSync(npm, ['run', 'build'], {
  stdio: 'inherit',
  env: { ...process.env, DEMO_BASE: '/PatelOptics-demo/' },
  shell: process.platform === 'win32',
});
if (build.status !== 0) process.exit(build.status ?? 1);
const root = resolve('.firebase-hosting');
rmSync(root, { recursive: true, force: true });
mkdirSync(root, { recursive: true });
cpSync(resolve('dist'), resolve(root, 'PatelOptics-demo'), { recursive: true });
