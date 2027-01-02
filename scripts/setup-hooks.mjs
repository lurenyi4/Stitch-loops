#!/usr/bin/env node
/**
 * Configures git `core.hooksPath` to `.githooks` and ensures hook scripts are
 * executable on POSIX platforms.
 *
 * Pass `--safe` (used by `npm run prepare`) to exit 0 cleanly when `.git` is
 * absent (e.g., packaged tarballs or non-git build containers).
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const safeMode = process.argv.includes('--safe');
const rootDir = process.cwd();
const gitDir = path.join(rootDir, '.git');

if (!fs.existsSync(gitDir)) {
  if (safeMode) {
    process.exit(0);
  }
  console.error(
    '[banned] Cannot install git hooks outside a git repository (.git missing). [replacement] Run "npm run hooks:install" from the repository root. [example] git init && npm run hooks:install',
  );
  process.exit(1);
}

const configResult = spawnSync(
  'git',
  ['config', 'core.hooksPath', '.githooks'],
  { cwd: rootDir, encoding: 'utf8' },
);

if (configResult.status !== 0) {
  console.error(
    `[banned] Failed to set git core.hooksPath to .githooks: ${(configResult.stderr ?? '').trim()}. [replacement] Run git config core.hooksPath .githooks manually. [example] git config core.hooksPath .githooks`,
  );
  process.exit(configResult.status ?? 1);
}

if (process.platform !== 'win32') {
  for (const hook of ['pre-commit', 'pre-push']) {
    const hookPath = path.join(rootDir, '.githooks', hook);
    if (fs.existsSync(hookPath)) {
      fs.chmodSync(hookPath, 0o755);
    }
  }
}

console.log('hooks:install: configured git core.hooksPath = .githooks');
