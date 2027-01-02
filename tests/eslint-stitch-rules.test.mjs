import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STITCH_PRODUCTION_RESTRICTED_SYNTAX,
  STITCH_TEST_RESTRICTED_SYNTAX,
  STITCH_TS_COMMENT_MESSAGE,
  STITCH_TYPESCRIPT_RULES,
  createStitchEslintConfigs,
  validateMessageContract,
  scanSourceWithStitchRules,
} from '../gates/eslint-stitch-rules.mjs';
import { shouldSelfScanFile } from '../scripts/lint-gates.mjs';

test('all exported ESLint rule messages satisfy [banned] + [replacement] + [example]', () => {
  const all = [
    ...STITCH_PRODUCTION_RESTRICTED_SYNTAX,
    ...STITCH_TEST_RESTRICTED_SYNTAX,
    { id: 'ts-comment', message: STITCH_TS_COMMENT_MESSAGE },
  ];
  assert.ok(all.length >= 10);
  for (const rule of all) {
    const res = validateMessageContract(rule.message);
    assert.equal(
      res.valid,
      true,
      `Rule ${rule.id} missing tags: ${res.missing.join(', ')}`,
    );
  }
});

test('createStitchEslintConfigs produces valid flat config blocks with TS ban-ts-comment', () => {
  const configs = createStitchEslintConfigs();
  assert.equal(configs.length, 2);
  assert.equal(configs[0].name, 'stitch/production-rules');
  assert.equal(configs[1].name, 'stitch/test-falsifiability-rules');
  assert.deepEqual(
    configs[0].rules['@typescript-eslint/ban-ts-comment'],
    STITCH_TYPESCRIPT_RULES['@typescript-eslint/ban-ts-comment'],
  );
  assert.equal(configs[0].rules['no-restricted-syntax'][0], 'error');
  assert.equal(configs[1].rules['no-restricted-syntax'][0], 'error');
});

test('negative: catches fetch(..., { redirect: "error" }) literal and template literal', () => {
  const badLiteral = `await fetch(url, { method: 'GET', redirect: "error" });`;
  const badTemplate = 'await fetch(url, { redirect: `error` });';
  const goodManual = `await fetch(url, { redirect: 'manual' });`;

  assert.ok(
    scanSourceWithStitchRules(badLiteral, { filePath: 'src/http.ts' }).some(
      (v) => v.ruleId === 'no-fetch-redirect-error',
    ),
  );
  assert.ok(
    scanSourceWithStitchRules(badTemplate, { filePath: 'src/http.ts' }).some(
      (v) => v.ruleId === 'no-fetch-redirect-error',
    ),
  );
  assert.equal(
    scanSourceWithStitchRules(goodManual, { filePath: 'src/http.ts' }).length,
    0,
  );
});

test('negative: catches unvalidated *.json() type assertions while allowing as unknown', () => {
  const badAs = `const user = (await res.json()) as UserDto;`;
  const badAngle = `const user = <UserDto>(await res.json());`;
  const goodUnknown = `const raw = (await res.json()) as unknown;`;

  assert.ok(
    scanSourceWithStitchRules(badAs, { filePath: 'src/client.ts' }).some(
      (v) => v.ruleId === 'no-unvalidated-response-json-as',
    ),
  );
  assert.ok(
    scanSourceWithStitchRules(badAngle, { filePath: 'src/client.ts' }).some(
      (v) => v.ruleId === 'no-unvalidated-response-json-angle-cast',
    ),
  );
  assert.equal(
    scanSourceWithStitchRules(goodUnknown, { filePath: 'src/client.ts' }).length,
    0,
  );
});

test('negative: catches unvalidated JSON.parse(...) as T in prod while allowing as unknown', () => {
  const badParse = `const cfg = JSON.parse(rawText) as AppConfig;`;
  const badAngle = `const cfg = <AppConfig>JSON.parse(rawText);`;
  const goodParse = `const cfg = JSON.parse(rawText) as unknown;`;

  assert.ok(
    scanSourceWithStitchRules(badParse, { filePath: 'src/config.ts' }).some(
      (v) => v.ruleId === 'no-unvalidated-json-parse-as',
    ),
  );
  assert.ok(
    scanSourceWithStitchRules(badAngle, { filePath: 'src/config.ts' }).some(
      (v) => v.ruleId === 'no-unvalidated-json-parse-angle-cast',
    ),
  );
  assert.equal(
    scanSourceWithStitchRules(goodParse, { filePath: 'src/config.ts' }).length,
    0,
  );
});

test('negative: catches raw ctx.payload pass-through to execution/merge drivers', () => {
  const badDirect = `await mergeDriver.execute(ctx.payload);`;
  const badObj = `await applyDriver({ payload: ctx.payload });`;
  const goodParsed = `const cmd = parseCommand(ctx.payload); await mergeDriver.execute(cmd);`;

  assert.ok(
    scanSourceWithStitchRules(badDirect, { filePath: 'src/runner.ts' }).some(
      (v) => v.ruleId === 'no-raw-ctx-payload-driver-passthrough',
    ),
  );
  assert.ok(
    scanSourceWithStitchRules(badObj, { filePath: 'src/runner.ts' }).some(
      (v) => v.ruleId === 'no-raw-ctx-payload-driver-passthrough',
    ),
  );
  assert.equal(
    scanSourceWithStitchRules(goodParsed, { filePath: 'src/runner.ts' }).length,
    0,
  );
});

test('negative: catches focused/skipped test weakening in test files and allows explicit skip reason', () => {
  const badCases = [
    `test.only('focused', () => {});`,
    `it.only('focused', () => {});`,
    `describe.only('suite', () => {});`,
    `test.fixme('broken', () => {});`,
    `test.skip();`,
    `it.skip('unconditional skip', () => {});`,
    `test.skip(isWin);`,
    `test.skip(isWin, '');`,
  ];

  for (const snippet of badCases) {
    const violations = scanSourceWithStitchRules(snippet, {
      filePath: 'tests/sample.test.ts',
    });
    assert.ok(
      violations.length > 0,
      `Expected violation for test snippet: ${snippet}`,
    );
  }

  const goodCases = [
    `test('normal test', () => {});`,
    `test.skip(!process.env.DATABASE_URL, 'Requires live PostgreSQL instance');`,
  ];
  for (const snippet of goodCases) {
    const violations = scanSourceWithStitchRules(snippet, {
      filePath: 'tests/sample.test.ts',
    });
    assert.equal(
      violations.length,
      0,
      `Expected no violation for valid snippet: ${snippet}`,
    );
  }
});

test('negative: catches @ts-ignore, @ts-nocheck, and bare @ts-expect-error while allowing described @ts-expect-error', () => {
  const badIgnore = `// @ts-ignore\nconst x = 1;`;
  const badNocheck = `// @ts-nocheck\nconst x = 1;`;
  const badBareExpect = `// @ts-expect-error\nconst x = 1;`;
  const goodExpect = `// @ts-expect-error -- Third-party type omits optional signal field\nconst x = 1;`;

  assert.ok(
    scanSourceWithStitchRules(badIgnore, { filePath: 'src/a.ts' }).length > 0,
  );
  assert.ok(
    scanSourceWithStitchRules(badNocheck, { filePath: 'src/a.ts' }).length > 0,
  );
  assert.ok(
    scanSourceWithStitchRules(badBareExpect, { filePath: 'src/a.ts' }).length > 0,
  );
  assert.equal(
    scanSourceWithStitchRules(goodExpect, { filePath: 'src/a.ts' }).length,
    0,
  );
});

test('lint-gates self-scan excludes tests/ and gates/eslint-stitch-rules.mjs on both POSIX and Windows paths', () => {
  assert.equal(shouldSelfScanFile('tests/eslint-stitch-rules.test.mjs'), false);
  assert.equal(shouldSelfScanFile('tests\\eslint-stitch-rules.test.mjs'), false);
  assert.equal(shouldSelfScanFile('gates/eslint-stitch-rules.mjs'), false);
  assert.equal(shouldSelfScanFile('gates\\eslint-stitch-rules.mjs'), false);
  assert.equal(shouldSelfScanFile('gates/check-lines.mjs'), true);
  assert.equal(shouldSelfScanFile('gates\\check-lines.mjs'), true);
  assert.equal(shouldSelfScanFile('scripts/lint-gates.mjs'), true);
  assert.equal(shouldSelfScanFile('scripts\\lint-gates.mjs'), true);
});
