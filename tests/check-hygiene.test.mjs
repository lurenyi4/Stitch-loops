import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runHygieneChecks, checkCiWorkflows } from '../gates/check-hygiene.mjs';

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
    writeFile(
      dir,
      'package.json',
      JSON.stringify({
        scripts: {
          lint: 'eslint .',
          typecheck: 'tsc --noEmit',
          'check:lines': 'node gates/check-lines.mjs',
          'verify:coldstart': 'node scripts/coldstart.mjs',
          'hooks:install': 'node scripts/setup-hooks.mjs',
        },
      }),
    );
    writeFile(dir, '.githooks/pre-commit', '#!/usr/bin/env sh\n');
    writeFile(dir, '.githooks/pre-push', '#!/usr/bin/env sh\n');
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
