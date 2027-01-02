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

test('negative: catches unvalidated *.json() single and double-cast assertions while allowing single unknown', () => {
  const badAs = [
    `const user = (await res.json()) as UserDto;`,
    `const user = (await res.json()) as unknown as UserDto;`,
    `const user = res.json() as unknown as UserDto;`,
    `const user = (<unknown>(await res.json())) as UserDto;`,
  ];
  const badAngle = [
    `const user = <UserDto>(await res.json());`,
    `const user = <UserDto>(<unknown>(await res.json()));`,
  ];
  const goodUnknown = [
    `const raw = (await res.json()) as unknown;`,
    `const raw = <unknown>(await res.json());`,
  ];

  for (const snippet of badAs) {
    assert.ok(
      scanSourceWithStitchRules(snippet, { filePath: 'src/client.ts' }).some(
        (v) => v.ruleId === 'no-unvalidated-response-json-as',
      ),
      `Expected no-unvalidated-response-json-as for: ${snippet}`,
    );
  }
  for (const snippet of badAngle) {
    assert.ok(
      scanSourceWithStitchRules(snippet, { filePath: 'src/client.ts' }).some(
        (v) => v.ruleId === 'no-unvalidated-response-json-angle-cast',
      ),
      `Expected no-unvalidated-response-json-angle-cast for: ${snippet}`,
    );
  }
  for (const snippet of goodUnknown) {
    assert.equal(
      scanSourceWithStitchRules(snippet, { filePath: 'src/client.ts' }).length,
      0,
      `Expected no violation for: ${snippet}`,
    );
  }
});

test('negative: catches unvalidated JSON.parse(...) single and double-cast assertions while allowing single unknown', () => {
  const badParse = [
    `const cfg = JSON.parse(rawText) as AppConfig;`,
    `const cfg = JSON.parse(raw) as unknown as AppConfig;`,
    `const cfg = (<unknown>JSON.parse(raw)) as AppConfig;`,
  ];
  const badAngle = [
    `const cfg = <AppConfig>JSON.parse(rawText);`,
    `const cfg = <AppConfig>(<unknown>JSON.parse(raw));`,
  ];
  const goodParse = [
    `const cfg = JSON.parse(rawText) as unknown;`,
    `const cfg = <unknown>JSON.parse(rawText);`,
  ];

  for (const snippet of badParse) {
    assert.ok(
      scanSourceWithStitchRules(snippet, { filePath: 'src/config.ts' }).some(
        (v) => v.ruleId === 'no-unvalidated-json-parse-as',
      ),
      `Expected no-unvalidated-json-parse-as for: ${snippet}`,
    );
  }
  for (const snippet of badAngle) {
    assert.ok(
      scanSourceWithStitchRules(snippet, { filePath: 'src/config.ts' }).some(
        (v) => v.ruleId === 'no-unvalidated-json-parse-angle-cast',
      ),
      `Expected no-unvalidated-json-parse-angle-cast for: ${snippet}`,
    );
  }
  for (const snippet of goodParse) {
    assert.equal(
      scanSourceWithStitchRules(snippet, { filePath: 'src/config.ts' }).length,
      0,
      `Expected no violation for: ${snippet}`,
    );
  }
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

test('negative: catches focused/skipped test weakening (incl. Playwright describe chains, whitespace skip, 3-arg skip) and allows explicit skip reason', () => {
  const badCases = [
    `test.only('focused', () => {});`,
    `it.only('focused', () => {});`,
    `describe.only('suite', () => {});`,
    `test.describe.only('suite', () => {});`,
    `test.describe.serial.only('suite', () => {});`,
    `test.describe.parallel.only('suite', () => {});`,
    `test.fixme('broken', () => {});`,
    `test.describe.fixme('broken suite', () => {});`,
    `test.describe.serial.fixme('broken suite', () => {});`,
    `test.describe.parallel.fixme('broken suite', () => {});`,
    `test.skip();`,
    `test.describe.skip();`,
    `it.skip('unconditional skip', () => {});`,
    `test.describe.skip('unconditional suite', () => {});`,
    `test.describe.serial.skip('unconditional suite', () => {});`,
    `test.describe.parallel.skip('unconditional suite', () => {});`,
    `test.skip('title', { tag: '@e2e' }, async () => {});`,
    `test.skip('title', { tag: '@e2e', annotation: { type: 'issue' } }, async () => {});`,
    `test.describe.skip('suite', { tag: '@e2e' }, () => {});`,
    `test.skip(isWin);`,
    `test.skip(true);`,
    `test.describe.skip(isWin);`,
    `test.skip(isWin, '');`,
    `test.skip(isWin, '   ');`,
    `test.skip('   ');`,
    `test.describe.skip(isWin, '   ');`,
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
    `test.describe('normal suite', () => {});`,
    `test.describe.serial('serial suite', () => {});`,
    `test.describe.parallel('parallel suite', () => {});`,
    `test.skip(!process.env.DATABASE_URL, 'Requires live PostgreSQL instance');`,
    `test.describe.skip(isWin, 'POSIX chmod semantics not applicable on Windows');`,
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

test('exported ESLint AST selectors avoid unsatisfiable > :matches(... > ...) and cover both direct and awaited *.json()', () => {
  const allRules = [
    ...STITCH_PRODUCTION_RESTRICTED_SYNTAX,
    ...STITCH_TEST_RESTRICTED_SYNTAX,
  ];
  assert.ok(allRules.length >= 13);

  const hasBalancedDelimiters = (selector) => {
    const stack = [];
    const pairs = { ')': '(', ']': '[' };
    let inSingle = false;
    let inDouble = false;
    let inRegex = false;
    for (let i = 0; i < selector.length; i += 1) {
      const ch = selector[i];
      const prev = selector[i - 1];
      if (ch === "'" && !inDouble && !inRegex && prev !== '\\') {
        inSingle = !inSingle;
      } else if (ch === '"' && !inSingle && !inRegex && prev !== '\\') {
        inDouble = !inDouble;
      } else if (ch === '/' && !inSingle && !inDouble && prev !== '\\') {
        inRegex = !inRegex;
      } else if (!inSingle && !inDouble && !inRegex) {
        if (ch === '(' || ch === '[') stack.push(ch);
        else if (ch === ')' || ch === ']') {
          if (stack.pop() !== pairs[ch]) return false;
        }
      }
    }
    return !inSingle && !inDouble && !inRegex && stack.length === 0;
  };

  for (const rule of allRules) {
    assert.ok(
      typeof rule.selector === 'string' && rule.selector.trim().length > 0,
      `Rule ${rule.id} must define a non-empty selector`,
    );
    assert.equal(
      hasBalancedDelimiters(rule.selector),
      true,
      `Rule ${rule.id} has unbalanced selector delimiters: ${rule.selector}`,
    );
    assert.equal(
      />\s*:matches\([^)]*>/.test(rule.selector),
      false,
      `Rule ${rule.id} contains unsatisfiable "> :matches(... > ...)" selector: ${rule.selector}`,
    );
  }

  const directJsonRule = STITCH_PRODUCTION_RESTRICTED_SYNTAX.find(
    (r) => r.id === 'no-unvalidated-response-json-as',
  );
  const awaitedJsonRule = STITCH_PRODUCTION_RESTRICTED_SYNTAX.find(
    (r) => r.id === 'no-unvalidated-await-response-json-as',
  );
  assert.ok(directJsonRule, 'Missing direct res.json() assertion rule');
  assert.ok(awaitedJsonRule, 'Missing awaited (await res.json()) assertion rule');
  assert.ok(
    directJsonRule.selector.endsWith(
      "> CallExpression[callee.property.name='json']",
    ),
    `Unexpected direct selector: ${directJsonRule.selector}`,
  );
  assert.ok(
    awaitedJsonRule.selector.endsWith(
      "> AwaitExpression > CallExpression[callee.property.name='json']",
    ),
    `Unexpected awaited selector: ${awaitedJsonRule.selector}`,
  );

  const skipNoReasonRule = STITCH_TEST_RESTRICTED_SYNTAX.find(
    (r) => r.id === 'no-bare-test-skip-no-reason',
  );
  assert.ok(skipNoReasonRule);
  assert.ok(
    skipNoReasonRule.selector.includes("[arguments.0.raw=/^['\"]/]"),
    'no-bare-test-skip-no-reason should require string literal quotes so test.skip(true) is caught',
  );

  for (const doubleCastId of [
    'no-unvalidated-response-json-double-cast',
    'no-unvalidated-await-response-json-double-cast',
    'no-unvalidated-json-parse-double-cast',
  ]) {
    const rule = STITCH_PRODUCTION_RESTRICTED_SYNTAX.find(
      (r) => r.id === doubleCastId,
    );
    assert.ok(rule, `Missing double-cast AST rule: ${doubleCastId}`);
    assert.ok(
      rule.selector.includes('> :matches(TSAsExpression, TSTypeAssertion) >'),
      `Double-cast rule ${doubleCastId} must match intermediate TSAsExpression/TSTypeAssertion`,
    );
  }

  for (const rule of STITCH_TEST_RESTRICTED_SYNTAX) {
    assert.ok(
      rule.selector.includes("[callee.object.property.name='describe']"),
      `Test rule ${rule.id} must cover test.describe.* chains`,
    );
    assert.ok(
      rule.selector.includes('[callee.property.name=') &&
        rule.selector.includes('serial|parallel'),
      `Test rule ${rule.id} must cover test.describe.serial.* and test.describe.parallel.* chains`,
    );
  }

  const skipEmptyReasonRule = STITCH_TEST_RESTRICTED_SYNTAX.find(
    (r) => r.id === 'no-bare-test-skip-empty-reason',
  );
  assert.ok(skipEmptyReasonRule);
  assert.ok(
    skipEmptyReasonRule.selector.includes('/^\\s*$/'),
    'no-bare-test-skip-empty-reason must catch whitespace-only skip reasons',
  );

  const skipCallbackRule = STITCH_TEST_RESTRICTED_SYNTAX.find(
    (r) => r.id === 'no-bare-test-skip-callback',
  );
  assert.ok(skipCallbackRule);
  assert.ok(
    skipCallbackRule.selector.includes(
      '[arguments.2.type=/^(ArrowFunctionExpression|FunctionExpression)$/]',
    ),
    'no-bare-test-skip-callback must cover 3-arg test.skip(title, details, fn)',
  );
});
