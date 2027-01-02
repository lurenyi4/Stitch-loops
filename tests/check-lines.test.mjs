import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { checkLineLimits, runSelfTest } from '../gates/check-lines.mjs';

function withTempDir(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stitch-lines-'));
  try {
    return fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function makeLines(count) {
  return Array.from({ length: count }, (_, i) => `export const v${i} = ${i};`).join('\n') + '\n';
}

test('passes when all source files are <= 500 lines', () => {
  withTempDir((dir) => {
    fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'src/ok.mjs'), makeLines(500));
    const res = checkLineLimits({ rootDir: dir });
    assert.equal(res.ok, true);
    assert.equal(res.checkedCount, 1);
    assert.equal(res.violations.length, 0);
  });
});

test('fails when an unfrozen source file exceeds 500 lines', () => {
  withTempDir((dir) => {
    fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'src/too-big.mjs'), makeLines(501));
    const res = checkLineLimits({ rootDir: dir });
    assert.equal(res.ok, false);
    assert.equal(res.violations.length, 1);
    assert.equal(res.violations[0].file, 'src/too-big.mjs');
    assert.equal(res.violations[0].lines, 501);
    assert.ok(res.violations[0].message.includes('[banned]'));
    assert.ok(res.violations[0].message.includes('[replacement]'));
    assert.ok(res.violations[0].message.includes('[example]'));
  });
});

test('freeze ratchet allows frozen file <= ceiling, hints when shrunk, and fails when grown', () => {
  withTempDir((dir) => {
    fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
    fs.writeFileSync(
      path.join(dir, '.line-limits-freeze.json'),
      JSON.stringify({ 'src/legacy.mjs': 620 }),
    );

    // At ceiling -> pass
    fs.writeFileSync(path.join(dir, 'src/legacy.mjs'), makeLines(620));
    let res = checkLineLimits({ rootDir: dir });
    assert.equal(res.ok, true);
    assert.equal(res.ratchetHints.length, 0);

    // Shrunk -> pass + ratchet hint
    fs.writeFileSync(path.join(dir, 'src/legacy.mjs'), makeLines(580));
    res = checkLineLimits({ rootDir: dir });
    assert.equal(res.ok, true);
    assert.equal(res.ratchetHints.length, 1);
    assert.equal(res.ratchetHints[0].nextCeiling, 580);

    // Grown beyond frozen ceiling -> fail
    fs.writeFileSync(path.join(dir, 'src/legacy.mjs'), makeLines(621));
    res = checkLineLimits({ rootDir: dir });
    assert.equal(res.ok, false);
    assert.equal(res.violations[0].frozen, true);
    assert.equal(res.violations[0].ceiling, 620);
  });
});

test('fails closed on invalid maxLines values (NaN, 0, negative)', () => {
  withTempDir((dir) => {
    assert.throws(
      () => checkLineLimits({ rootDir: dir, maxLines: Number.NaN }),
      /Invalid maxLines ceiling/,
    );
    assert.throws(
      () => checkLineLimits({ rootDir: dir, maxLines: 0 }),
      /Invalid maxLines ceiling/,
    );
    assert.throws(
      () => checkLineLimits({ rootDir: dir, maxLines: -10 }),
      /Invalid maxLines ceiling/,
    );
  });
});

test('check-lines --self-test passes programmatically and via CLI', () => {
  const res = runSelfTest();
  assert.equal(res.ok, true, JSON.stringify(res.failures));
  assert.ok(res.passed >= 3);

  const cli = spawnSync(process.execPath, ['gates/check-lines.mjs', '--self-test'], {
    encoding: 'utf8',
  });
  assert.equal(cli.status, 0, cli.stderr || cli.stdout);
  assert.match(cli.stdout, /--self-test: PASS/);
});
