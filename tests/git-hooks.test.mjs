import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runPreCommit } from '../gates/pre-commit.mjs';
import { runPrePush, isPushingToMain } from '../gates/pre-push.mjs';

function withTempRepo(scripts, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stitch-hooks-'));
  try {
    fs.writeFileSync(
      path.join(dir, 'package.json'),
      JSON.stringify({ name: 'fixture', scripts }),
    );
    return fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('pre-commit executes configured fast gates in order and aborts on failure', () => {
  withTempRepo(
    {
      'check:lines': 'echo ok',
      lint: 'echo ok',
      'check:hygiene': 'echo ok',
    },
    (dir) => {
      const seen = [];
      const passRes = runPreCommit({
        rootDir: dir,
        runScript: (name) => {
          seen.push(name);
          return 0;
        },
      });
      assert.equal(passRes.ok, true);
      assert.deepEqual(seen, ['check:lines', 'lint', 'check:hygiene']);

      const failSeen = [];
      const failRes = runPreCommit({
        rootDir: dir,
        runScript: (name) => {
          failSeen.push(name);
          return name === 'lint' ? 1 : 0;
        },
      });
      assert.equal(failRes.ok, false);
      assert.equal(failRes.failedScript, 'lint');
      assert.deepEqual(failSeen, ['check:lines', 'lint']);
      assert.ok(failRes.message.includes('[banned]'));
    },
  );
});

test('pre-push blocks direct push to main unless STITCH_ALLOW_MAIN_PUSH=1', () => {
  assert.equal(
    isPushingToMain(
      'refs/heads/feat abc123 refs/heads/main def456\n',
      'feat',
    ),
    true,
  );
  assert.equal(
    isPushingToMain(
      'refs/heads/feat abc123 refs/heads/feat def456\n',
      'feat',
    ),
    false,
  );
  assert.equal(isPushingToMain('', 'main'), true);

  withTempRepo({ 'check:hygiene': 'echo ok', test: 'echo ok' }, (dir) => {
    const blocked = runPrePush({
      rootDir: dir,
      env: {},
      stdinText: 'refs/heads/main 111 refs/heads/main 222\n',
      currentBranch: 'main',
      runScript: () => 0,
    });
    assert.equal(blocked.ok, false);
    assert.equal(blocked.blockedMainPush, true);
    assert.ok(blocked.message.includes('[banned]'));
    assert.ok(blocked.message.includes('[replacement]'));
    assert.ok(blocked.message.includes('[example]'));

    const allowedOverride = runPrePush({
      rootDir: dir,
      env: { STITCH_ALLOW_MAIN_PUSH: '1' },
      stdinText: 'refs/heads/main 111 refs/heads/main 222\n',
      currentBranch: 'main',
      runScript: () => 0,
    });
    assert.equal(allowedOverride.ok, true);
  });
});

test('pre-push runs check:hygiene and test, and respects STITCH_SKIP_PREPUSH_TESTS=1', () => {
  withTempRepo({ 'check:hygiene': 'echo ok', test: 'echo ok' }, (dir) => {
    const ran = [];
    const res = runPrePush({
      rootDir: dir,
      env: {},
      currentBranch: 'feat/gates',
      runScript: (name) => {
        ran.push(name);
        return 0;
      },
    });
    assert.equal(res.ok, true);
    assert.deepEqual(ran, ['check:hygiene', 'test']);

    const ranSkipped = [];
    const skippedRes = runPrePush({
      rootDir: dir,
      env: { STITCH_SKIP_PREPUSH_TESTS: '1' },
      currentBranch: 'feat/gates',
      runScript: (name) => {
        ranSkipped.push(name);
        return 0;
      },
    });
    assert.equal(skippedRes.ok, true);
    assert.deepEqual(ranSkipped, ['check:hygiene']);
  });
});
