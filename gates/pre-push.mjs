#!/usr/bin/env node
/**
 * Cross-platform Node ESM runner for `.githooks/pre-push`.
 *
 * Enforces:
 *  1. Rule 7 (Single Consolidated PR targeting `main`): blocks direct pushes to
 *     `main` unless `STITCH_ALLOW_MAIN_PUSH=1`.
 *  2. Runs `check:hygiene` and `test` scripts from `package.json` before push
 *     (skip tests with `STITCH_SKIP_PREPUSH_TESTS=1` for CI/emergency).
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

function readPackageScripts(rootDir) {
  const pkgPath = path.join(rootDir, 'package.json');
  if (!fs.existsSync(pkgPath)) return {};
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  return pkg.scripts ?? {};
}

function defaultGetCurrentBranch(rootDir) {
  const res = spawnSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
    cwd: rootDir,
    encoding: 'utf8',
  });
  if (res.status !== 0) return '';
  return (res.stdout ?? '').trim();
}

function defaultRunNpmScript(scriptName, rootDir, env) {
  const result = spawnSync('npm', ['run', scriptName], {
    cwd: rootDir,
    env,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  return result.status ?? 1;
}

/**
 * Inspects git pre-push stdin lines (`<local_ref> <local_sha> <remote_ref> <remote_sha>`)
 * and/or current branch to detect direct push attempts to `main`.
 * @param {string} stdinText
 * @param {string} currentBranch
 */
export function isPushingToMain(stdinText, currentBranch) {
  const lines = String(stdinText ?? '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length > 0) {
    for (const line of lines) {
      const parts = line.split(/\s+/);
      const localRef = parts[0] ?? '';
      const remoteRef = parts[2] ?? '';
      if (
        remoteRef === 'refs/heads/main' ||
        localRef === 'refs/heads/main'
      ) {
        return true;
      }
    }
    return false;
  }

  return currentBranch === 'main';
}

/**
 * Executes pre-push branch protection and verification gates.
 * @param {{
 *   rootDir?: string,
 *   env?: NodeJS.ProcessEnv,
 *   stdinText?: string,
 *   currentBranch?: string,
 *   getCurrentBranch?: (rootDir: string) => string,
 *   runScript?: (scriptName: string, rootDir: string, env: NodeJS.ProcessEnv) => number,
 * }} [options]
 */
export function runPrePush(options = {}) {
  const rootDir = path.resolve(options.rootDir ?? process.cwd());
  const env = options.env ?? process.env;
  const getCurrentBranch = options.getCurrentBranch ?? defaultGetCurrentBranch;
  const runScript = options.runScript ?? defaultRunNpmScript;
  const currentBranch = options.currentBranch ?? getCurrentBranch(rootDir);
  const stdinText = options.stdinText ?? '';

  if (
    isPushingToMain(stdinText, currentBranch) &&
    env.STITCH_ALLOW_MAIN_PUSH !== '1'
  ) {
    return {
      ok: false,
      blockedMainPush: true,
      failedScript: null,
      executed: [],
      message:
        '[banned] Direct push to main is blocked (loop.md Rule 7: Single Consolidated PR targeting main). [replacement] Push to a feature branch and open or update a Draft PR targeting main (or set STITCH_ALLOW_MAIN_PUSH=1 for authorized emergency maintenance). [example] git checkout -b feat/my-change && git push -u origin HEAD',
    };
  }

  const definedScripts = readPackageScripts(rootDir);
  const scriptsToRun = ['check:self-test', 'check:failure-not-verdict', 'check:hygiene'];
  if (env.STITCH_SKIP_PREPUSH_TESTS !== '1') {
    scriptsToRun.push('test');
  }

  const activeScripts = scriptsToRun.filter((name) =>
    Object.prototype.hasOwnProperty.call(definedScripts, name),
  );

  const executed = [];
  for (const scriptName of activeScripts) {
    const status = runScript(scriptName, rootDir, env);
    executed.push({ script: scriptName, status });
    if (status !== 0) {
      return {
        ok: false,
        blockedMainPush: false,
        failedScript: scriptName,
        executed,
        message: `[banned] Pre-push gate "${scriptName}" failed with exit code ${status}. [replacement] Fix the failure locally and re-run "npm run ${scriptName}" before pushing. [example] npm run ${scriptName}`,
      };
    }
  }

  return {
    ok: true,
    blockedMainPush: false,
    failedScript: null,
    executed,
    message: `pre-push: PASS (${executed.map((e) => e.script).join(', ') || 'no scripts configured'})`,
  };
}

function readStdinIfPiped() {
  if (process.stdin.isTTY) return '';
  try {
    return fs.readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  const result = runPrePush({ stdinText: readStdinIfPiped() });
  if (!result.ok) {
    console.error(result.message);
    process.exit(1);
  }
  console.log(result.message);
}
