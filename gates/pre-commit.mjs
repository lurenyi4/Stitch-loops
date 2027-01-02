#!/usr/bin/env node
/**
 * Cross-platform Node ESM runner for `.githooks/pre-commit`.
 *
 * Reads `package.json` scripts in the repository root and executes configured
 * fast gates in order (`check:lines`, `lint`, `check:hygiene`, `format:check`,
 * `typecheck`), aborting the commit on the first failure.
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const DEFAULT_PRE_COMMIT_SCRIPTS = Object.freeze([
  'check:self-test',
  'check:lines',
  'check:failure-not-verdict',
  'lint',
  'check:hygiene',
  'format:check',
  'typecheck',
]);

function readPackageScripts(rootDir) {
  const pkgPath = path.join(rootDir, 'package.json');
  if (!fs.existsSync(pkgPath)) return {};
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  return pkg.scripts ?? {};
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
 * Executes configured pre-commit gate scripts.
 * @param {{
 *   rootDir?: string,
 *   scripts?: readonly string[],
 *   env?: NodeJS.ProcessEnv,
 *   runScript?: (scriptName: string, rootDir: string, env: NodeJS.ProcessEnv) => number,
 * }} [options]
 */
export function runPreCommit(options = {}) {
  const rootDir = path.resolve(options.rootDir ?? process.cwd());
  const env = options.env ?? process.env;
  const candidateScripts = options.scripts ?? DEFAULT_PRE_COMMIT_SCRIPTS;
  const runScript = options.runScript ?? defaultRunNpmScript;

  const definedScripts = readPackageScripts(rootDir);
  const toRun = candidateScripts.filter((name) =>
    Object.prototype.hasOwnProperty.call(definedScripts, name),
  );

  const executed = [];
  for (const scriptName of toRun) {
    const status = runScript(scriptName, rootDir, env);
    executed.push({ script: scriptName, status });
    if (status !== 0) {
      return {
        ok: false,
        failedScript: scriptName,
        executed,
        message: `[banned] Pre-commit gate "${scriptName}" failed with exit code ${status}. [replacement] Fix the reported gate violation and re-run "npm run ${scriptName}" before committing. [example] npm run ${scriptName}`,
      };
    }
  }

  return {
    ok: true,
    failedScript: null,
    executed,
    message: `pre-commit: PASS (${executed.length} gate(s): ${executed.map((e) => e.script).join(', ') || 'none'})`,
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  const result = runPreCommit();
  if (!result.ok) {
    console.error(result.message);
    process.exit(1);
  }
  console.log(result.message);
}
