/**
 * Reusable ESLint rule blocks and zero-dependency static scanners enforcing
 * Stitch-loops First-Principle 1 (Contract Single-Source & Anti-Circular-Proof)
 * and First-Principle 2 (Falsifiability Principle).
 *
 * Every custom error message strictly follows:
 *   [banned] ... [replacement] ... [example] ...
 */

export const REQUIRED_MESSAGE_TAGS = Object.freeze([
  '[banned]',
  '[replacement]',
  '[example]',
]);

/**
 * Validates that a custom lint message conforms to the Stitch L1/L2 message contract.
 * @param {string} message
 * @returns {{ valid: boolean, missing: string[] }}
 */
export function validateMessageContract(message) {
  const text = String(message ?? '');
  const missing = REQUIRED_MESSAGE_TAGS.filter((tag) => !text.includes(tag));
  return { valid: missing.length === 0, missing };
}

export const STITCH_PRODUCTION_RESTRICTED_SYNTAX = Object.freeze([
  {
    id: 'no-fetch-redirect-error',
    selector:
      "CallExpression[callee.name='fetch'] ObjectExpression > Property:matches([key.name='redirect'],[key.value='redirect'])[value.value='error']",
    message:
      '[banned] fetch(..., { redirect: "error" }) hides 3xx redirect diagnostics and breaks controlled redirect handling. [replacement] Use redirect: "manual" and explicitly validate 3xx status codes and Location headers. [example] fetch(url, { redirect: "manual" }) // then inspect res.status >= 300 && res.status < 400',
  },
  {
    id: 'no-fetch-redirect-error-template',
    selector:
      "CallExpression[callee.name='fetch'] ObjectExpression > Property:matches([key.name='redirect'],[key.value='redirect'])[value.type='TemplateLiteral'][value.expressions.length=0][value.quasis.0.value.cooked='error']",
    message:
      '[banned] fetch(..., { redirect: `error` }) hides 3xx redirect diagnostics and breaks controlled redirect handling. [replacement] Use redirect: "manual" and explicitly validate 3xx status codes and Location headers. [example] fetch(url, { redirect: "manual" }) // then inspect res.status >= 300 && res.status < 400',
  },
  {
    id: 'no-unvalidated-response-json-as',
    selector:
      ":matches(TSAsExpression, TSTypeAssertion)[typeAnnotation.type!='TSUnknownKeyword'] > CallExpression[callee.property.name='json']",
    message:
      '[banned] Unvalidated *.json() type assertion bypasses runtime contract validation (Principle 1). [replacement] Parse as unknown and validate through a runtime schema parser (e.g. Zod/Valibot/type guard) at the boundary. [example] const raw: unknown = await res.json(); const data = ResponseSchema.parse(raw);',
  },
  {
    id: 'no-unvalidated-response-json-double-cast',
    selector:
      ":matches(TSAsExpression, TSTypeAssertion)[typeAnnotation.type!='TSUnknownKeyword'] > :matches(TSAsExpression, TSTypeAssertion) > CallExpression[callee.property.name='json']",
    message:
      '[banned] Double-casting *.json() through unknown/any (e.g. as unknown as T) bypasses runtime contract validation (Principle 1). [replacement] Parse as unknown and validate through a runtime schema parser (e.g. Zod/Valibot/type guard) at the boundary. [example] const raw: unknown = await res.json(); const data = ResponseSchema.parse(raw);',
  },
  {
    id: 'no-unvalidated-await-response-json-as',
    selector:
      ":matches(TSAsExpression, TSTypeAssertion)[typeAnnotation.type!='TSUnknownKeyword'] > AwaitExpression > CallExpression[callee.property.name='json']",
    message:
      '[banned] Unvalidated (await *.json()) type assertion bypasses runtime contract validation (Principle 1). [replacement] Parse as unknown and validate through a runtime schema parser (e.g. Zod/Valibot/type guard) at the boundary. [example] const raw: unknown = await res.json(); const data = ResponseSchema.parse(raw);',
  },
  {
    id: 'no-unvalidated-await-response-json-double-cast',
    selector:
      ":matches(TSAsExpression, TSTypeAssertion)[typeAnnotation.type!='TSUnknownKeyword'] > :matches(TSAsExpression, TSTypeAssertion) > AwaitExpression > CallExpression[callee.property.name='json']",
    message:
      '[banned] Double-casting (await *.json()) through unknown/any (e.g. (await res.json()) as unknown as T) bypasses runtime contract validation (Principle 1). [replacement] Parse as unknown and validate through a runtime schema parser (e.g. Zod/Valibot/type guard) at the boundary. [example] const raw: unknown = await res.json(); const data = ResponseSchema.parse(raw);',
  },
  {
    id: 'no-unvalidated-json-parse-as',
    selector:
      ":matches(TSAsExpression, TSTypeAssertion)[typeAnnotation.type!='TSUnknownKeyword'] > CallExpression[callee.object.name='JSON'][callee.property.name='parse']",
    message:
      '[banned] Unvalidated JSON.parse(...) type assertion bypasses runtime contract validation in production code (Principle 1). [replacement] Assign JSON.parse(...) to unknown and validate with a runtime schema or type guard before narrowing. [example] const raw: unknown = JSON.parse(input); const parsed = PayloadSchema.parse(raw);',
  },
  {
    id: 'no-unvalidated-json-parse-double-cast',
    selector:
      ":matches(TSAsExpression, TSTypeAssertion)[typeAnnotation.type!='TSUnknownKeyword'] > :matches(TSAsExpression, TSTypeAssertion) > CallExpression[callee.object.name='JSON'][callee.property.name='parse']",
    message:
      '[banned] Double-casting JSON.parse(...) through unknown/any (e.g. JSON.parse(raw) as unknown as T) bypasses runtime contract validation in production code (Principle 1). [replacement] Assign JSON.parse(...) to unknown and validate with a runtime schema or type guard before narrowing. [example] const raw: unknown = JSON.parse(input); const parsed = PayloadSchema.parse(raw);',
  },
  {
    id: 'no-raw-ctx-payload-driver-passthrough',
    selector:
      "CallExpression:matches([callee.name=/(exec|execute|run|dispatch|merge|apply|drive|driver|invoke)/i],[callee.property.name=/(exec|execute|run|dispatch|merge|apply|drive|driver|invoke)/i]) > MemberExpression[object.name='ctx'][property.name='payload']",
    message:
      '[banned] Passing raw ctx.payload directly into an execution/merge driver bypasses boundary validation and domain mapping (Principle 1). [replacement] Parse and normalize ctx.payload into a typed domain command before invoking the driver. [example] const cmd = parseExecutionCommand(ctx.payload); await driver.execute(cmd);',
  },
  {
    id: 'no-raw-ctx-payload-driver-object-passthrough',
    selector:
      "CallExpression:matches([callee.name=/(exec|execute|run|dispatch|merge|apply|drive|driver|invoke)/i],[callee.property.name=/(exec|execute|run|dispatch|merge|apply|drive|driver|invoke)/i]) ObjectExpression > Property > MemberExpression[object.name='ctx'][property.name='payload']",
    message:
      '[banned] Passing raw ctx.payload inside an options object to an execution/merge driver bypasses boundary validation (Principle 1). [replacement] Parse and normalize ctx.payload into a typed domain command before invoking the driver. [example] const cmd = parseExecutionCommand(ctx.payload); await driver.execute({ command: cmd });',
  },
]);

const TEST_CALLEE_PREFIX =
  ":matches([callee.object.name=/^(test|it|describe)$/],[callee.object.object.name='test'][callee.object.property.name='describe'],[callee.object.object.object.name='test'][callee.object.object.property.name='describe'][callee.object.property.name=/^(serial|parallel)$/])";

export const STITCH_TEST_RESTRICTED_SYNTAX = Object.freeze([
  {
    id: 'no-focused-test-only',
    selector: `CallExpression${TEST_CALLEE_PREFIX}[callee.property.name='only']`,
    message:
      '[banned] Focused tests (.only, including test.describe.only / serial.only / parallel.only) silently skip the rest of the suite and violate Falsifiability (Principle 2). [replacement] Remove .only and run targeted test files via CLI filters during local debugging. [example] test("handles boundary input", async () => { ... })',
  },
  {
    id: 'no-test-fixme',
    selector: `CallExpression${TEST_CALLEE_PREFIX}[callee.property.name='fixme']`,
    message:
      '[banned] test.fixme() / test.describe.fixme() weakens acceptance coverage and hides failing paths as green (Principle 2). [replacement] Fix the underlying defect or keep the failing test unskipped until resolved. [example] test("recovers after crash", async () => { ... })',
  },
  {
    id: 'no-bare-test-skip-empty',
    selector: `CallExpression${TEST_CALLEE_PREFIX}[callee.property.name='skip'][arguments.length=0]`,
    message:
      '[banned] Bare test.skip() / test.describe.skip() without an explicit condition and reason weakens test falsifiability (Principle 2). [replacement] Provide a conditional guard and explicit non-empty reason, or remove the skip. [example] test.skip(!process.env.DATABASE_URL, "Requires live PostgreSQL instance")',
  },
  {
    id: 'no-bare-test-skip-callback',
    selector: `CallExpression${TEST_CALLEE_PREFIX}[callee.property.name='skip']:matches([arguments.1.type=/^(ArrowFunctionExpression|FunctionExpression)$/],[arguments.2.type=/^(ArrowFunctionExpression|FunctionExpression)$/])`,
    message:
      '[banned] Unconditional test.skip(name, fn) / test.skip(name, details, fn) / test.describe.skip(name, fn) silently disables tests without an explicit runtime reason (Principle 2). [replacement] Re-enable the test or gate it with an explicit condition and non-empty reason string. [example] test.skip(!hasDocker, "Requires Docker daemon for container isolation test")',
  },
  {
    id: 'no-bare-test-skip-no-reason',
    selector: `CallExpression${TEST_CALLEE_PREFIX}[callee.property.name='skip'][arguments.length=1]:not([arguments.0.type='Literal'][arguments.0.raw=/^['"]/])`,
    message:
      '[banned] test.skip(condition) / test.describe.skip(condition) without an explicit reason string hides why coverage was bypassed (Principle 2). [replacement] Pass a non-empty reason string as the second argument. [example] test.skip(isWindows, "POSIX chmod semantics not applicable on Windows")',
  },
  {
    id: 'no-bare-test-skip-empty-reason',
    selector: `CallExpression${TEST_CALLEE_PREFIX}[callee.property.name='skip']:matches([arguments.0.type='Literal'][arguments.0.value=/^\\s*$/],[arguments.1.type='Literal'][arguments.1.value=/^\\s*$/],[arguments.0.type='TemplateLiteral'][arguments.0.expressions.length=0][arguments.0.quasis.0.value.cooked=/^\\s*$/],[arguments.1.type='TemplateLiteral'][arguments.1.expressions.length=0][arguments.1.quasis.0.value.cooked=/^\\s*$/])`,
    message:
      '[banned] test.skip(..., "") with an empty or whitespace-only reason string weakens test falsifiability (Principle 2). [replacement] Provide a concrete, non-empty reason explaining the environment constraint. [example] test.skip(!hasGpu, "Requires CUDA-capable GPU runner")',
  },
]);

export const STITCH_TS_COMMENT_MESSAGE =
  '[banned] @ts-ignore and @ts-nocheck suppress type errors unconditionally without proving they remain necessary. [replacement] Fix the underlying type mismatch, or use @ts-expect-error with an explicit description (>= 10 chars). [example] // @ts-expect-error -- Legacy third-party type omits optional signal field';

export const STITCH_TYPESCRIPT_RULES = Object.freeze({
  '@typescript-eslint/ban-ts-comment': [
    'error',
    {
      'ts-ignore': true,
      'ts-nocheck': true,
      'ts-check': false,
      'ts-expect-error': 'allow-with-description',
      minimumDescriptionLength: 10,
    },
  ],
});

/**
 * Strips internal metadata (`id`) to produce standard ESLint `no-restricted-syntax` entries.
 * @param {readonly { selector: string, message: string }[]} entries
 */
export function toEslintRestrictedSyntaxRule(entries) {
  return [
    'error',
    ...entries.map(({ selector, message }) => ({ selector, message })),
  ];
}

/**
 * Builds reusable ESLint 9+ flat config blocks for adopting repositories.
 * @param {{
 *   prodFiles?: string[],
 *   testFiles?: string[],
 *   includeTypeScriptRules?: boolean,
 * }} [options]
 */
export function createStitchEslintConfigs(options = {}) {
  const {
    prodFiles = ['**/*.{js,mjs,cjs,ts,tsx,jsx}'],
    testFiles = [
      '**/*.{test,spec}.{js,mjs,cjs,ts,tsx,jsx}',
      '**/tests/**/*.{js,mjs,cjs,ts,tsx,jsx}',
      '**/__tests__/**/*.{js,mjs,cjs,ts,tsx,jsx}',
      '**/e2e/**/*.{js,mjs,cjs,ts,tsx,jsx}',
    ],
    includeTypeScriptRules = true,
  } = options;

  return [
    {
      name: 'stitch/production-rules',
      files: prodFiles,
      ignores: testFiles,
      rules: {
        'no-restricted-syntax': toEslintRestrictedSyntaxRule(
          STITCH_PRODUCTION_RESTRICTED_SYNTAX,
        ),
        ...(includeTypeScriptRules ? STITCH_TYPESCRIPT_RULES : {}),
      },
    },
    {
      name: 'stitch/test-falsifiability-rules',
      files: testFiles,
      rules: {
        'no-restricted-syntax': toEslintRestrictedSyntaxRule(
          STITCH_TEST_RESTRICTED_SYNTAX,
        ),
        ...(includeTypeScriptRules ? STITCH_TYPESCRIPT_RULES : {}),
      },
    },
  ];
}

export const STITCH_ESLINT_FLAT_CONFIGS = Object.freeze(
  createStitchEslintConfigs(),
);

/**
 * Computes 1-based line number for a character index in source text.
 * @param {string} source
 * @param {number} index
 */
function lineAtIndex(source, index) {
  let line = 1;
  for (let i = 0; i < index; i += 1) {
    if (source.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

function ruleMessageById(entries, id) {
  const entry = entries.find((item) => item.id === id);
  if (!entry) {
    throw new Error(`Unknown Stitch rule id: ${id}`);
  }
  return entry.message;
}

const STATIC_PROD_PATTERNS = [
  {
    id: 'no-fetch-redirect-error',
    regex:
      /\bfetch\s*\([\s\S]{0,240}?['"]?redirect['"]?\s*:\s*(?:['"]error['"]|`error`)/g,
    message: ruleMessageById(
      STITCH_PRODUCTION_RESTRICTED_SYNTAX,
      'no-fetch-redirect-error',
    ),
  },
  {
    id: 'no-unvalidated-response-json-as',
    regex:
      /(?:\(?\s*<unknown>\s*)?(?:\(\s*(?:await\s+)?[\w$.()[\]]+\.json\s*\(\s*\)\s*\)|(?:await\s+)?[\w$.()[\]]+\.json\s*\(\s*\))\s*\)?(?:\s+as\s+unknown\b\s*\)?)*\s+as\s+(?!unknown\b|const\b)[A-Za-z_$][\w$.<>,\s|&[\]]*/g,
    message: ruleMessageById(
      STITCH_PRODUCTION_RESTRICTED_SYNTAX,
      'no-unvalidated-response-json-as',
    ),
  },
  {
    id: 'no-unvalidated-response-json-angle-cast',
    regex:
      /<(?!unknown\s*>)([A-Za-z_$][\w$.<>,\s|&[\]]*?)>\s*\(*\s*(?:<unknown>\s*\(*\s*)?(?:await\s+)?[\w$.()[\]]+\.json\s*\(\s*\)/g,
    message: ruleMessageById(
      STITCH_PRODUCTION_RESTRICTED_SYNTAX,
      'no-unvalidated-response-json-as',
    ),
  },
  {
    id: 'no-unvalidated-json-parse-as',
    regex:
      /(?:\(?\s*<unknown>\s*)?(?:\(\s*)?JSON\.parse\s*\([^)]*\)\s*\)?(?:\s+as\s+unknown\b\s*\)?)*\s+as\s+(?!unknown\b|const\b)[A-Za-z_$][\w$.<>,\s|&[\]]*/g,
    message: ruleMessageById(
      STITCH_PRODUCTION_RESTRICTED_SYNTAX,
      'no-unvalidated-json-parse-as',
    ),
  },
  {
    id: 'no-unvalidated-json-parse-angle-cast',
    regex:
      /<(?!unknown\s*>)([A-Za-z_$][\w$.<>,\s|&[\]]*?)>\s*\(*\s*(?:<unknown>\s*\(*\s*)?JSON\.parse\s*\([^)]*\)/g,
    message: ruleMessageById(
      STITCH_PRODUCTION_RESTRICTED_SYNTAX,
      'no-unvalidated-json-parse-as',
    ),
  },
  {
    id: 'no-raw-ctx-payload-driver-passthrough',
    regex:
      /\b(?:[\w$]+\.)?(?:\w*(?:exec|execute|run|dispatch|merge|apply|drive|driver|invoke)\w*)\s*\([^)]*\bctx\.payload\b/gi,
    message: ruleMessageById(
      STITCH_PRODUCTION_RESTRICTED_SYNTAX,
      'no-raw-ctx-payload-driver-passthrough',
    ),
  },
];

const TEST_TARGET_RE = String.raw`\b(?:test(?:\.describe(?:\.(?:serial|parallel))?)?|it|describe)`;

const STATIC_TEST_PATTERNS = [
  {
    id: 'no-focused-test-only',
    regex: new RegExp(`${TEST_TARGET_RE}\\.only\\s*\\(`, 'g'),
    message: ruleMessageById(
      STITCH_TEST_RESTRICTED_SYNTAX,
      'no-focused-test-only',
    ),
  },
  {
    id: 'no-test-fixme',
    regex: new RegExp(`${TEST_TARGET_RE}\\.fixme\\s*\\(`, 'g'),
    message: ruleMessageById(STITCH_TEST_RESTRICTED_SYNTAX, 'no-test-fixme'),
  },
  {
    id: 'no-bare-test-skip-empty',
    regex: new RegExp(`${TEST_TARGET_RE}\\.skip\\s*\\(\\s*\\)`, 'g'),
    message: ruleMessageById(
      STITCH_TEST_RESTRICTED_SYNTAX,
      'no-bare-test-skip-empty',
    ),
  },
  {
    id: 'no-bare-test-skip-callback',
    regex: new RegExp(
      `${TEST_TARGET_RE}\\.skip\\s*\\(\\s*['"\`][^'"\`]*['"\`]\\s*,(?:\\s*(?:\\{(?:[^{}]|\\{[^}]*\\})*\\}|[^,)]+)\\s*,)?\\s*(?:async\\s*)?(?:\\(|function\\b)`,
      'g',
    ),
    message: ruleMessageById(
      STITCH_TEST_RESTRICTED_SYNTAX,
      'no-bare-test-skip-callback',
    ),
  },
  {
    id: 'no-bare-test-skip-no-reason',
    regex: new RegExp(
      `${TEST_TARGET_RE}\\.skip\\s*\\(\\s*(?!['"\`][^'"\`]+['"\`]\\s*\\))[^,)]+\\s*\\)`,
      'g',
    ),
    message: ruleMessageById(
      STITCH_TEST_RESTRICTED_SYNTAX,
      'no-bare-test-skip-no-reason',
    ),
  },
  {
    id: 'no-bare-test-skip-empty-reason',
    regex: new RegExp(
      `${TEST_TARGET_RE}\\.skip\\s*\\(\\s*(?:['"\`]\\s*['"\`]|[^,)]+,\\s*['"\`]\\s*['"\`])\\s*\\)`,
      'g',
    ),
    message: ruleMessageById(
      STITCH_TEST_RESTRICTED_SYNTAX,
      'no-bare-test-skip-empty-reason',
    ),
  },
];

const STATIC_TS_COMMENT_PATTERNS = [
  {
    id: 'no-ts-ignore-or-nocheck',
    regex: /\/\/\s*@ts-(?:ignore|nocheck)\b|\/\*\s*@ts-(?:ignore|nocheck)\b/g,
    message: STITCH_TS_COMMENT_MESSAGE,
  },
  {
    id: 'no-bare-ts-expect-error',
    regex: /\/\/\s*@ts-expect-error[ \t]*(?:\r?\n|$)/g,
    message: STITCH_TS_COMMENT_MESSAGE,
  },
];

/**
 * Zero-dependency static scanner that enforces the same Stitch rules on source text.
 * Useful for repos without ESLint installed and for falsifiable unit testing.
 *
 * @param {string} source
 * @param {{ filePath?: string, isTest?: boolean }} [options]
 * @returns {Array<{ ruleId: string, filePath: string, line: number, message: string }>}
 */
export function scanSourceWithStitchRules(source, options = {}) {
  const filePath = options.filePath ?? '<memory>';
  const isTest =
    options.isTest ??
    /(?:^|\/)(?:tests?|__tests__|e2e)\/|\.(?:test|spec)\.[cm]?[jt]sx?$/i.test(
      filePath.replace(/\\/g, '/'),
    );

  const patterns = [
    ...(isTest ? STATIC_TEST_PATTERNS : STATIC_PROD_PATTERNS),
    ...STATIC_TS_COMMENT_PATTERNS,
  ];

  const violations = [];
  for (const { id, regex, message } of patterns) {
    const re = new RegExp(regex.source, regex.flags);
    let match;
    while ((match = re.exec(source)) !== null) {
      violations.push({
        ruleId: id,
        filePath,
        line: lineAtIndex(source, match.index),
        message,
      });
    }
  }
  return violations;
}
