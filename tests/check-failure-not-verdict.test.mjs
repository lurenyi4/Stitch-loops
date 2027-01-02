import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  scanSourceForFailureVerdicts,
  checkFailureNotVerdict,
  runSelfTest,
  OPT_OUT_DIRECTIVE,
} from '../gates/check-failure-not-verdict.mjs';

function withTempDir(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stitch-fnv-test-'));
  try {
    return fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('catches catch blocks and .catch() handlers returning healthy/clean/ok/pass verdicts', () => {
  const cases = [
    {
      name: 'catch returning status: healthy',
      code: `export function checkDb() {\n  try {\n    return query();\n  } catch (err) {\n    return { status: 'healthy' };\n  }\n}\n`,
      ruleId: 'catch-status-healthy',
    },
    {
      name: 'promise .catch returning ok: true',
      code: `export function ping() {\n  return fetch('/health').catch(() => ({ ok: true }));\n}\n`,
      ruleId: 'catch-boolean-healthy',
    },
    {
      name: 'catch assigning verdict = CLEAN',
      code: `export function audit() {\n  let verdict = 'PENDING';\n  try { run(); } catch { verdict = 'CLEAN'; }\n  return verdict;\n}\n`,
      ruleId: 'catch-verdict-clean',
    },
    {
      name: 'catch returning healthy: true with nested braces',
      code: `export function probe() {\n  try { work(); } catch (err) {\n    if (err) { console.error(err); }\n    return { healthy: true };\n  }\n}\n`,
      ruleId: 'catch-boolean-healthy',
    },
    {
      name: 'health function returning bare true in catch',
      code: `export function checkHealth() {\n  try { return ping(); } catch {\n    return true;\n  }\n}\n`,
      ruleId: 'catch-health-return-true',
    },
    {
      name: 'health function .catch(() => true)',
      code: `export const verifyReady = () => probe().catch(() => true);\n`,
      ruleId: 'catch-health-return-true',
    },
  ];

  for (const tc of cases) {
    const violations = scanSourceForFailureVerdicts(tc.code, 'src/probe.mjs');
    assert.ok(
      violations.length >= 1,
      `Expected violation for "${tc.name}", got none`,
    );
    assert.ok(
      violations.some((v) => v.ruleId === tc.ruleId),
      `Expected ruleId "${tc.ruleId}" for "${tc.name}", got ${JSON.stringify(violations)}`,
    );
    const v = violations[0];
    assert.equal(v.file, 'src/probe.mjs');
    assert.ok(v.line >= 1);
    assert.ok(v.matched.length > 0);
    assert.ok(v.message.includes('[banned]'));
    assert.ok(v.message.includes('[replacement]'));
    assert.ok(v.message.includes('[example]'));
  }
});

test('passes legitimate error-handling catch blocks and healthy verdicts outside catch', () => {
  const cleanCode = `
export function checkDb() {
  try {
    const rows = query();
    return { status: 'healthy', ok: true, count: rows.length };
  } catch (err) {
    // status: 'healthy' inside a comment must never trigger
    return { status: 'error', ok: false, error: err.message };
  }
}

export function fetchStatus() {
  return probe().catch((err) => ({
    status: 'unhealthy',
    ok: false,
    verdict: 'FAILED',
    error: String(err),
  }));
}

export function checkHealth() {
  try {
    return true;
  } catch {
    return false;
  }
}
`;
  const violations = scanSourceForFailureVerdicts(cleanCode, 'src/health.mjs');
  assert.deepEqual(violations, []);
});

test('explicit documented opt-out requires a non-empty reason', () => {
  const withReason = `
export function warmCache() {
  try {
    return prime();
  } catch (err) {
    // ${OPT_OUT_DIRECTIVE}: idempotent cache warm fallback
    return { ok: true };
  }
}
`;
  assert.deepEqual(scanSourceForFailureVerdicts(withReason, 'src/cache.mjs'), []);

  const withoutReason = `
export function warmCache() {
  try {
    return prime();
  } catch (err) {
    // ${OPT_OUT_DIRECTIVE}:
    return { ok: true };
  }
}
`;
  assert.ok(
    scanSourceForFailureVerdicts(withoutReason, 'src/cache.mjs').length >= 1,
  );
});

test('checkFailureNotVerdict scans directory tree and ignores test files', () => {
  withTempDir((dir) => {
    fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'tests'), { recursive: true });
    fs.writeFileSync(
      path.join(dir, 'src/bad.ts'),
      `export const check = () => run().catch(() => ({ status: 'verified' }));\n`,
    );
    fs.writeFileSync(
      path.join(dir, 'tests/fixture.test.ts'),
      `export const mock = () => run().catch(() => ({ status: 'healthy' }));\n`,
    );
    const res = checkFailureNotVerdict({ rootDir: dir });
    assert.equal(res.ok, false);
    assert.equal(res.checkedCount, 1);
    assert.equal(res.violations.length, 1);
    assert.equal(res.violations[0].file, 'src/bad.ts');
  });
});

test('check-failure-not-verdict --self-test passes programmatically and via CLI', () => {
  const res = runSelfTest();
  assert.equal(res.ok, true, JSON.stringify(res.failures));
  assert.ok(res.passed >= 7);

  const cli = spawnSync(
    process.execPath,
    ['gates/check-failure-not-verdict.mjs', '--self-test'],
    { encoding: 'utf8' },
  );
  assert.equal(cli.status, 0, cli.stderr || cli.stdout);
  assert.match(cli.stdout, /--self-test: PASS/);
});
