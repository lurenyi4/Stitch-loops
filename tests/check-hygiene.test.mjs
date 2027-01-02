import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  runHygieneChecks,
  checkCiWorkflows,
  runSelfTest,
} from '../gates/check-hygiene.mjs';

function withTempDir(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stitch-hygiene-'));
  try {
    return fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function writeFile(root, relPath, content) {
  const full = path.join(root, relPath);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, 'utf8');
}

test('lint message contract: fails when eslint.config.mjs lacks [banned]/[replacement]/[example]', () => {
  withTempDir((dir) => {
    writeFile(
      dir,
      'eslint.config.mjs',
      `export default [{ rules: { 'no-restricted-syntax': ['error', { selector: 'CallExpression', message: 'Do not use this' }] } }];\n`,
    );
    const res = runHygieneChecks({ rootDir: dir });
    assert.equal(res.ok, false);
    assert.ok(
      res.violations.some((v) => v.check === 'lint-message-contract'),
    );
  });

  withTempDir((dir) => {
    writeFile(
      dir,
      'eslint.config.mjs',
      `export default [{ rules: { 'no-restricted-syntax': ['error', { selector: 'CallExpression', message: '[banned] X [replacement] Y [example] Z' }] } }];\n`,
    );
    const res = runHygieneChecks({ rootDir: dir });
    assert.equal(res.ok, true);
  });
});

test('sandbox path leaks: catches /home/stitch/, /tmp/repos/, ~/memory/ in prod code but allows spec docs', () => {
  withTempDir((dir) => {
    writeFile(dir, 'src/runner.mjs', `export const p = '/home/stitch/.local/bin/x';\n`);
    writeFile(dir, 'scripts/sync.mjs', `export const r = '/tmp/repos/demo';\n`);
    writeFile(dir, 'docs/guide.md', `See ~/memory/default/notes.md\n`);
    writeFile(dir, 'loop.md', `Spec example: /home/stitch/.local/bin/stitch-delivery-gate\n`);

    const res = runHygieneChecks({ rootDir: dir });
    assert.equal(res.ok, false);
    const leakFiles = res.violations
      .filter((v) => v.check === 'no-sandbox-path-leaks')
      .map((v) => v.file)
      .sort();
    assert.deepEqual(leakFiles, [
      'docs/guide.md',
      'scripts/sync.mjs',
      'src/runner.mjs',
    ]);
  });
});

test('3-OS CI policy: catches missing fail-fast: false, missing shell: bash, and unguarded --with-deps', () => {
  withTempDir((dir) => {
    writeFile(
      dir,
      '.github/workflows/bad.yml',
      `name: Bad CI
on: [push]
jobs:
  test:
    runs-on: \${{ matrix.os }}
    strategy:
      matrix:
        os: [ubuntu-latest, macos-latest, windows-latest]
    steps:
      - run: npx playwright install --with-deps chromium
      - run: npm test
`,
    );
    const res = runHygieneChecks({ rootDir: dir });
    assert.equal(res.ok, false);
    const checks = new Set(res.violations.map((v) => v.check));
    assert.ok(checks.has('ci-matrix-fail-fast'));
    assert.ok(checks.has('ci-multi-os-shell-bash'));
    assert.ok(checks.has('ci-playwright-with-deps-linux-only'));
  });

  withTempDir((dir) => {
    writeFile(
      dir,
      '.github/workflows/good.yml',
      `name: Good CI
on: [push]
jobs:
  test:
    runs-on: \${{ matrix.os }}
    strategy:
      fail-fast: false
      matrix:
        os: [ubuntu-latest, macos-latest, windows-latest]
    defaults:
      run:
        shell: bash
    steps:
      - if: runner.os == 'Linux'
        run: npx playwright install --with-deps chromium
      - run: npm test
`,
    );
    const res = runHygieneChecks({ rootDir: dir });
    assert.equal(res.ok, true, JSON.stringify(res.violations));
  });
});

test('neutral docs hygiene: catches pass banners in README/AGENTS/docs and passes neutral docs', () => {
  withTempDir((dir) => {
    writeFile(dir, 'README.md', `# Project\nStatus: ALL GREEN — 100% PASS!\n`);
    writeFile(dir, 'docs/status.md', `ZERO BUGS CERTIFIED COMPLETE\n`);
    const res = runHygieneChecks({ rootDir: dir });
    assert.equal(res.ok, false);
    assert.ok(
      res.violations.filter((v) => v.check === 'ai-ready-neutral-docs').length >= 3,
    );
  });

  withTempDir((dir) => {
    writeFile(dir, 'README.md', `# Project\nRun \`npm test\` to verify locally.\n`);
    const res = runHygieneChecks({ rootDir: dir });
    assert.equal(res.ok, true);
  });
});

test('structured compromise check: blocks bare HACK/XXX, allows structured format and freeze ratchet', () => {
  withTempDir((dir) => {
    writeFile(dir, 'src/a.mjs', `// HACK: quick fix\nexport const a = 1;\n`);
    writeFile(
      dir,
      'src/b.mjs',
      `// HACK: shortcut: in-memory map, upgrade_when: multi-node cluster\nexport const b = 2;\n`,
    );
    const res = runHygieneChecks({ rootDir: dir });
    assert.equal(res.ok, false);
    assert.deepEqual(
      res.violations.map((v) => v.file),
      ['src/a.mjs'],
    );

    // Freeze ratchet allows existing count (1) but blocks increases (2)
    writeFile(
      dir,
      '.hygiene-compromise-freeze.json',
      JSON.stringify({ 'src/a.mjs': 1 }),
    );
    assert.equal(runHygieneChecks({ rootDir: dir }).ok, true);

    writeFile(
      dir,
      'src/a.mjs',
      `// HACK: quick fix\n// XXX: second bare hack\nexport const a = 1;\n`,
    );
    assert.equal(runHygieneChecks({ rootDir: dir }).ok, false);
  });
});

test('required gate scripts check (--mode=app): enforces scripts and .githooks', () => {
  withTempDir((dir) => {
    writeFile(dir, 'package.json', JSON.stringify({ scripts: { lint: 'eslint .' } }));
    const res = runHygieneChecks({ rootDir: dir, mode: 'app' });
    assert.equal(res.ok, false);
    assert.ok(res.violations.some((v) => v.check === 'required-app-gates'));
  });

  withTempDir((dir) => {
    const baseScripts = {
      lint: 'eslint .',
      typecheck: 'tsc --noEmit',
      'check:lines': 'node gates/check-lines.mjs',
      'verify:coldstart': 'node scripts/coldstart.mjs',
      'hooks:install': 'node scripts/setup-hooks.mjs',
      prepare: 'node scripts/setup-hooks.mjs --safe',
    };
    writeFile(dir, '.githooks/pre-commit', '#!/usr/bin/env sh\n');
    writeFile(dir, '.githooks/pre-push', '#!/usr/bin/env sh\n');

    // Missing only verify:all must fail closed
    writeFile(dir, 'package.json', JSON.stringify({ scripts: baseScripts }));
    const missingVerifyAll = runHygieneChecks({ rootDir: dir, mode: 'app' });
    assert.equal(missingVerifyAll.ok, false);
    assert.ok(
      missingVerifyAll.violations.some(
        (v) =>
          v.check === 'required-app-gates' && v.message.includes('verify:all'),
      ),
      `Expected missing verify:all violation, got: ${JSON.stringify(missingVerifyAll.violations)}`,
    );

    // Adding verify:all makes the app fixture pass
    writeFile(
      dir,
      'package.json',
      JSON.stringify({
        scripts: {
          ...baseScripts,
          'verify:all':
            'npm run check:lines && npm run lint && npm run typecheck && npm test && npm run verify:coldstart',
        },
      }),
    );
    const res = runHygieneChecks({ rootDir: dir, mode: 'app' });
    assert.equal(res.ok, true, JSON.stringify(res.violations));
  });
});

test('3-OS CI policy regression: step 1 Linux if does not bypass unguarded step 2 --with-deps', () => {
  withTempDir((dir) => {
    writeFile(
      dir,
      '.github/workflows/step1-bypass.yml',
      `name: Step1 Linux Guard Bypass Regression
on: [push]
jobs:
  e2e:
    runs-on: \${{ matrix.os }}
    strategy:
      fail-fast: false
      matrix:
        os: [ubuntu-latest, macos-latest, windows-latest]
    defaults:
      run:
        shell: bash
    steps:
      - name: Linux-only prep
        if: runner.os == 'Linux'
        run: echo "linux prep"
      - name: Unguarded playwright install
        run: npx playwright install --with-deps chromium
`,
    );
    const violations = checkCiWorkflows(dir);
    assert.ok(
      violations.some((v) => v.check === 'ci-playwright-with-deps-linux-only'),
      `Expected ci-playwright-with-deps-linux-only violation, got: ${JSON.stringify(violations)}`,
    );
  });

  withTempDir((dir) => {
    writeFile(
      dir,
      '.github/workflows/job-level-linux.yml',
      `name: Job-Level Linux Guard
on: [push]
jobs:
  e2e:
    if: runner.os == 'Linux'
    runs-on: \${{ matrix.os }}
    strategy:
      fail-fast: false
      matrix:
        os: [ubuntu-latest, macos-latest, windows-latest]
    defaults:
      run:
        shell: bash
    steps:
      - name: Guarded by job-level if
        run: npx playwright install --with-deps chromium
`,
    );
    const violations = checkCiWorkflows(dir);
    assert.deepEqual(violations, []);
  });
});

test('structured compromise freeze: malformed freeze file fails closed instead of producing NaN', () => {
  withTempDir((dir) => {
    writeFile(dir, 'src/a.mjs', `// HACK: quick fix\nexport const a = 1;\n`);
    writeFile(
      dir,
      '.hygiene-compromise-freeze.json',
      JSON.stringify({ 'src/a.mjs': 'not-a-number' }),
    );
    assert.throws(
      () => runHygieneChecks({ rootDir: dir }),
      /Invalid compromise freeze count/,
    );
  });

  withTempDir((dir) => {
    writeFile(dir, 'src/a.mjs', `// HACK: quick fix\nexport const a = 1;\n`);
    writeFile(
      dir,
      '.hygiene-compromise-freeze.json',
      JSON.stringify({ 'src/a.mjs': -1 }),
    );
    assert.throws(
      () => runHygieneChecks({ rootDir: dir }),
      /Invalid compromise freeze count/,
    );
  });

  withTempDir((dir) => {
    writeFile(dir, '.hygiene-compromise-freeze.json', JSON.stringify(['bad']));
    assert.throws(
      () => runHygieneChecks({ rootDir: dir }),
      /Invalid compromise freeze file/,
    );
  });
});

test('grading-integrity: catches unconditional cancel-in-progress: true on push to main and passes guarded/PR-only concurrency', () => {
  // 1. Unconditional cancel-in-progress: true on push to main -> FAIL
  withTempDir((dir) => {
    writeFile(
      dir,
      '.github/workflows/main-cancel.yml',
      `name: Main Cancel Bad
on:
  push:
    branches:
      - main
  pull_request:
    branches:
      - main
concurrency:
  group: ci-\${{ github.ref }}
  cancel-in-progress: true
jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - run: npm test
`,
    );
    const violations = checkCiWorkflows(dir);
    assert.ok(
      violations.some((v) => v.check === 'grading-integrity'),
      `Expected grading-integrity violation, got: ${JSON.stringify(violations)}`,
    );
  });

  // 2. Guarded cancel-in-progress on github.ref != refs/heads/main -> PASS
  withTempDir((dir) => {
    writeFile(
      dir,
      '.github/workflows/main-guarded.yml',
      `name: Main Cancel Guarded
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]
concurrency:
  group: ci-\${{ github.ref }}
  cancel-in-progress: \${{ github.ref != 'refs/heads/main' }}
jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - run: npm test
`,
    );
    assert.deepEqual(checkCiWorkflows(dir), []);
  });

  // 3. PR-only workflow with cancel-in-progress: true -> PASS
  withTempDir((dir) => {
    writeFile(
      dir,
      '.github/workflows/pr-only.yml',
      `name: PR Only
on:
  pull_request:
    branches: [main]
concurrency:
  group: pr-\${{ github.ref }}
  cancel-in-progress: true
jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - run: npm test
`,
    );
    assert.deepEqual(checkCiWorkflows(dir), []);
  });
});

test('grading-integrity: catches || true and continue-on-error: true on required verification steps', () => {
  withTempDir((dir) => {
    writeFile(
      dir,
      '.github/workflows/masked.yml',
      `name: Masked Checks
on: [pull_request]
jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - name: Masked test
        run: npm test || true
      - name: Masked lint
        continue-on-error: true
        run: npm run lint
`,
    );
    const violations = checkCiWorkflows(dir);
    const gradingViolations = violations.filter(
      (v) => v.check === 'grading-integrity',
    );
    assert.equal(
      gradingViolations.length,
      2,
      `Expected 2 grading-integrity violations, got: ${JSON.stringify(violations)}`,
    );
  });

  withTempDir((dir) => {
    writeFile(
      dir,
      '.github/workflows/honest.yml',
      `name: Honest Checks
on: [pull_request]
jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - name: Strict test
        continue-on-error: false
        run: npm test
      - name: Strict self-test
        run: node gates/check-lines.mjs --self-test
`,
    );
    assert.deepEqual(checkCiWorkflows(dir), []);
  });
});

test('check-hygiene --self-test passes programmatically and via CLI', () => {
  const res = runSelfTest();
  assert.equal(res.ok, true, JSON.stringify(res.failures));
  assert.ok(res.passed >= 9);

  const cli = spawnSync(process.execPath, ['gates/check-hygiene.mjs', '--self-test'], {
    encoding: 'utf8',
  });
  assert.equal(cli.status, 0, cli.stderr || cli.stdout);
  assert.match(cli.stdout, /--self-test: PASS/);
});
