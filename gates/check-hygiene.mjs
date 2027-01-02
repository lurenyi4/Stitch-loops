#!/usr/bin/env node
/**
 * Reusable static hygiene & policy gate implementing loop.md §4 & §6 and
 * diamond-delivery.md §4.
 *
 * Checks:
 *  1. Lint Message Contract: custom no-restricted-syntax messages include
 *     [banned], [replacement], and [example].
 *  2. No Sandbox / Internal Path Leaks in tracked code, scripts, and docs.
 *  3. 3-OS GitHub Actions CI Policy: fail-fast: false, shell: bash on multi-OS
 *     matrix jobs, runner.os == 'Linux' guard on Playwright --with-deps.
 *  4. AI-Ready Neutral Docs Hygiene: no self-congratulatory pass banners.
 *  5. Structured Compromise Check: bare temporary-compromise markers require
 *     `shortcut: ..., upgrade_when: ...` (with optional legacy freeze ratchet).
 *  6. Required Gate Scripts Check (--mode=app): package.json scripts + .githooks.
 *
 * Usage:
 *   node gates/check-hygiene.mjs [--root <dir>] [--mode=spec-repo|app]
 *                                [--compromise-freeze <file>]
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { validateMessageContract } from './eslint-stitch-rules.mjs';
import { checkCiWorkflows } from './check-ci-policy.mjs';

export { checkCiWorkflows };

export const DEFAULT_COMPROMISE_FREEZE_FILE = '.hygiene-compromise-freeze.json';

const IGNORE_DIRS = new Set([
  '.git', 'node_modules', 'dist', 'build', 'coverage', '.next', '.turbo', 'out',
]);

const TEXT_EXTENSIONS = new Set([
  '.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.mts', '.cts',
  '.json', '.md', '.yml', '.yaml', '.sh', '.py', '.go', '.rs', '.toml',
]);

// Constructed dynamically so this gate file passes its own hygiene scan cleanly.
const SANDBOX_PATH_PATTERNS = [
  ['', 'home', 'stitch', ''].join('/'),
  ['', 'tmp', 'repos', ''].join('/'),
  ['~', 'memory', ''].join('/'),
];

const PASS_BANNER_PHRASES = [
  ['ALL', 'GREEN'].join(' '),
  ['100%', 'PASS'].join(' '),
  ['ZERO', 'BUGS'].join(' '),
  ['CERTIFIED', 'COMPLETE'].join(' '),
];

const COMPROMISE_TOKEN_RE = new RegExp(
  `\\b(${['HA' + 'CK', 'XX' + 'X'].join('|')})\\b`,
);

const SPEC_DOC_EXCLUSIONS = new Set(['loop.md', 'diamond-delivery.md']);

function toPosixPath(relPath) {
  return relPath.replace(/\\/g, '/');
}

function walkFiles(rootDir, currentDir, out) {
  if (!fs.existsSync(currentDir)) return;
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (IGNORE_DIRS.has(entry.name)) continue;
      walkFiles(rootDir, path.join(currentDir, entry.name), out);
    } else if (entry.isFile()) {
      const absPath = path.join(currentDir, entry.name);
      const relPath = toPosixPath(path.relative(rootDir, absPath));
      out.push({ absPath, relPath });
    }
  }
}

function isTestPath(relPath) {
  return /(?:^|\/)(?:tests?|__tests__|fixtures?)\/|\.(?:test|spec)\.[cm]?[jt]sx?$/i.test(
    relPath,
  );
}

/**
 * 1. Lint Message Contract Check
 */
export function checkLintMessageContract(rootDir) {
  const violations = [];
  const candidateFiles = ['eslint.config.mjs', 'gates/eslint-stitch-rules.mjs'];

  for (const relPath of candidateFiles) {
    const absPath = path.join(rootDir, relPath);
    if (!fs.existsSync(absPath)) continue;
    const content = fs.readFileSync(absPath, 'utf8');

    // Only enforce when the file defines no-restricted-syntax or selector/message rules.
    const hasRestrictedRules =
      content.includes('no-restricted-syntax') ||
      (content.includes('selector:') && content.includes('message:'));
    if (!hasRestrictedRules) continue;

    // Extract string literals assigned to `message:` properties.
    const messageRe = /\bmessage\s*:\s*(['"`])((?:\\.|(?!\1)[\s\S])*?)\1/g;
    let match;
    while ((match = messageRe.exec(content)) !== null) {
      const msg = match[2];
      const { valid, missing } = validateMessageContract(msg);
      if (!valid) {
        const line = content.slice(0, match.index).split(/\r?\n/).length;
        violations.push({
          check: 'lint-message-contract',
          file: relPath,
          line,
          message: `[banned] Custom lint message at ${relPath}:${line} is missing required tags: ${missing.join(', ')}. [replacement] Format every L1/L2 custom lint message with [banned], [replacement], and [example]. [example] message: '[banned] ... [replacement] ... [example] ...'`,
        });
      }
    }
  }

  return violations;
}

/**
 * 2. No Sandbox / Internal Path Leaks
 */
export function checkSandboxPathLeaks(rootDir, files) {
  const violations = [];
  for (const { absPath, relPath } of files) {
    if (SPEC_DOC_EXCLUSIONS.has(relPath)) continue;
    if (isTestPath(relPath)) continue;
    const ext = path.extname(relPath).toLowerCase();
    if (!TEXT_EXTENSIONS.has(ext)) continue;

    const content = fs.readFileSync(absPath, 'utf8');
    const lines = content.split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
      for (const forbidden of SANDBOX_PATH_PATTERNS) {
        if (lines[i].includes(forbidden)) {
          violations.push({
            check: 'no-sandbox-path-leaks',
            file: relPath,
            line: i + 1,
            message: `[banned] Internal sandbox path "${forbidden}" leaked into ${relPath}:${i + 1}. [replacement] Use repo-relative paths, environment variables, or os.tmpdir(). [example] path.join(os.tmpdir(), 'app-smoke')`,
          });
        }
      }
    }
  }
  return violations;
}

/**
 * 3. 3-OS GitHub Actions CI Policy Check is implemented in ./check-ci-policy.mjs
 *    and re-exported as `checkCiWorkflows`.
 */

/**
 * 4. AI-Ready Neutral Docs Hygiene
 */
export function checkNeutralDocs(rootDir, files) {
  const violations = [];
  for (const { absPath, relPath } of files) {
    if (SPEC_DOC_EXCLUSIONS.has(relPath)) continue;
    const isTargetDoc =
      relPath === 'README.md' ||
      relPath === 'AGENTS.md' ||
      relPath.startsWith('docs/');
    if (!isTargetDoc) continue;
    if (!relPath.endsWith('.md')) continue;

    const lines = fs.readFileSync(absPath, 'utf8').split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
      const upper = lines[i].toUpperCase();
      for (const banner of PASS_BANNER_PHRASES) {
        if (upper.includes(banner)) {
          violations.push({
            check: 'ai-ready-neutral-docs',
            file: relPath,
            line: i + 1,
            message: `[banned] Self-congratulatory pass banner "${banner}" found in ${relPath}:${i + 1}. [replacement] Keep workspace docs objective and report verifiable commands and scope instead of pass banners. [example] Run \`npm test\` to verify local checks.`,
          });
        }
      }
    }
  }
  return violations;
}

/**
 * 5. Structured Compromise Check (temporary compromise markers require shortcut: and upgrade_when:)
 */
function loadCompromiseFreeze(rootDir, freezeFile) {
  if (!freezeFile) return {};
  const freezePath = path.isAbsolute(freezeFile)
    ? freezeFile
    : path.join(rootDir, freezeFile);
  if (!fs.existsSync(freezePath)) return {};
  const parsed = JSON.parse(fs.readFileSync(freezePath, 'utf8'));
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(
      `[banned] Invalid compromise freeze file at ${freezePath}: expected JSON object mapping relative path to non-negative integer count. [replacement] Use {"path/to/file.mjs": 1}. [example] { "src/legacy.mjs": 1 }`,
    );
  }
  const normalized = {};
  for (const [key, val] of Object.entries(parsed)) {
    if (typeof val !== 'number' || !Number.isInteger(val) || val < 0) {
      throw new Error(
        `[banned] Invalid compromise freeze count for ${key}: must be a non-negative integer. [replacement] Set a non-negative integer count in ${freezeFile}. [example] { "${key}": 1 }`,
      );
    }
    normalized[toPosixPath(key)] = val;
  }
  return normalized;
}

export function checkStructuredCompromises(rootDir, files, freezeFile) {
  const violations = [];
  const freezeMap = loadCompromiseFreeze(rootDir, freezeFile);

  for (const { absPath, relPath } of files) {
    if (SPEC_DOC_EXCLUSIONS.has(relPath) || isTestPath(relPath)) continue;
    const ext = path.extname(relPath).toLowerCase();
    if (!['.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.py', '.go', '.rs', '.sh'].includes(ext)) {
      continue;
    }

    const lines = fs.readFileSync(absPath, 'utf8').split(/\r?\n/);
    const bareLines = [];

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      if (!COMPROMISE_TOKEN_RE.test(line)) continue;
      // Only check comment lines (//, #, /*, *)
      if (!/(?:\/\/|#|\/\*|\*)/.test(line)) continue;

      const windowText = [lines[i], lines[i + 1] ?? ''].join(' ');
      const hasStructuredFields =
        /\bshortcut\s*:/.test(windowText) &&
        /\bupgrade_when\s*:/.test(windowText);
      if (!hasStructuredFields) {
        bareLines.push(i + 1);
      }
    }

    const allowedLegacyCount = freezeMap[relPath] ?? 0;
    if (bareLines.length > allowedLegacyCount) {
      violations.push({
        check: 'structured-compromise',
        file: relPath,
        line: bareLines[0],
        message: `[banned] Unstructured compromise comment(s) at ${relPath}:${bareLines.join(',')} (${bareLines.length} found, allowed legacy freeze: ${allowedLegacyCount}). [replacement] Document temporary compromises with both "shortcut: ..." and "upgrade_when: ...". [example] // shortcut: in-memory map for single-node dev, upgrade_when: multi-replica deployment is enabled`,
      });
    }
  }

  return violations;
}

/**
 * 6. Required Gate Scripts & Hooks Check (--mode=app)
 */
export const REQUIRED_APP_SCRIPTS = [
  'lint', 'typecheck', 'check:lines', 'verify:coldstart', 'verify:all',
];

export function checkRequiredAppGates(rootDir) {
  const violations = [];
  const pkgPath = path.join(rootDir, 'package.json');
  if (!fs.existsSync(pkgPath)) {
    violations.push({
      check: 'required-app-gates',
      file: 'package.json',
      line: 1,
      message:
        '[banned] Missing package.json in app mode. [replacement] Define package.json with required gate scripts (lint, typecheck, check:lines, verify:coldstart, verify:all, hooks:install/prepare). [example] { "scripts": { "lint": "...", "typecheck": "...", "check:lines": "...", "verify:coldstart": "...", "verify:all": "...", "hooks:install": "..." } }',
    });
    return violations;
  }

  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const scripts = pkg.scripts ?? {};

  for (const name of REQUIRED_APP_SCRIPTS) {
    if (!scripts[name]) {
      violations.push({
        check: 'required-app-gates',
        file: 'package.json',
        line: 1,
        message: `[banned] package.json is missing required gate script "${name}". [replacement] Add a "${name}" script to package.json. [example] "${name}": "node gates/check-lines.mjs"`,
      });
    }
  }

  if (!scripts['hooks:install'] && !scripts.prepare) {
    violations.push({
      check: 'required-app-gates',
      file: 'package.json',
      line: 1,
      message:
        '[banned] package.json defines neither "hooks:install" nor "prepare" to configure .githooks. [replacement] Add "hooks:install" and/or "prepare" configuring git core.hooksPath .githooks. [example] "hooks:install": "node scripts/setup-hooks.mjs"',
    });
  }

  for (const hookRel of ['.githooks/pre-commit', '.githooks/pre-push']) {
    if (!fs.existsSync(path.join(rootDir, hookRel))) {
      violations.push({
        check: 'required-app-gates',
        file: hookRel,
        line: 1,
        message: `[banned] Required git hook ${hookRel} is missing. [replacement] Commit ${hookRel} invoking the corresponding gates/ runner and configure core.hooksPath .githooks. [example] #!/usr/bin/env sh\\nexec node gates/pre-commit.mjs "$@"`,
      });
    }
  }

  return violations;
}

/**
 * Runs all configured static hygiene checks on rootDir.
 * @param {{
 *   rootDir?: string,
 *   mode?: 'spec-repo' | 'app',
 *   compromiseFreezeFile?: string | null,
 * }} [options]
 */
export function runHygieneChecks(options = {}) {
  const rootDir = path.resolve(options.rootDir ?? process.cwd());
  const mode = options.mode ?? 'spec-repo';
  const compromiseFreezeFile =
    options.compromiseFreezeFile === undefined
      ? DEFAULT_COMPROMISE_FREEZE_FILE
      : options.compromiseFreezeFile;

  const files = [];
  walkFiles(rootDir, rootDir, files);
  files.sort((a, b) => a.relPath.localeCompare(b.relPath));

  const violations = [
    ...checkLintMessageContract(rootDir),
    ...checkSandboxPathLeaks(rootDir, files),
    ...checkCiWorkflows(rootDir),
    ...checkNeutralDocs(rootDir, files),
    ...checkStructuredCompromises(rootDir, files, compromiseFreezeFile),
    ...(mode === 'app' ? checkRequiredAppGates(rootDir) : []),
  ];

  return {
    ok: violations.length === 0,
    mode,
    checkedFiles: files.length,
    violations,
  };
}

/**
 * Proves this gate rejects known-bad fixtures and accepts known-good fixtures
 * in an isolated temporary directory.
 */
export function runSelfTest() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stitch-hygiene-selftest-'));
  const failures = [];
  let passed = 0;
  const write = (root, rel, content) => {
    const full = path.join(root, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, 'utf8');
  };

  try {
    const badDir = path.join(tmpDir, 'bad');
    write(badDir, 'eslint.config.mjs', "export default [{ rules: { 'no-restricted-syntax': ['error', { selector: 'CallExpression', message: 'Bad msg' }] } }];\n");
    write(badDir, 'src/leak.mjs', `export const p = '${SANDBOX_PATH_PATTERNS[0]}bin';\n`);
    write(badDir, 'README.md', `# Repo\n${PASS_BANNER_PHRASES[0]}\n`);
    write(badDir, 'src/hack.mjs', `// ${'HA' + 'CK'}: bare shortcut\nexport const x = 1;\n`);
    write(badDir, '.github/workflows/ci.yml',
      "name: Bad\non:\n  push:\n    branches: [main]\nconcurrency:\n  group: ci-${{ github.ref }}\n  cancel-in-progress: true\njobs:\n  t:\n    runs-on: ${{ matrix.os }}\n    strategy:\n      matrix:\n        os: [ubuntu-latest, macos-latest]\n    steps:\n      - run: npm test || true\n");

    const foundChecks = new Set(runHygieneChecks({ rootDir: badDir }).violations.map((v) => v.check));
    for (const expected of ['lint-message-contract', 'no-sandbox-path-leaks', 'ci-matrix-fail-fast', 'grading-integrity', 'ai-ready-neutral-docs', 'structured-compromise']) {
      if (!foundChecks.has(expected)) failures.push(`Expected known-bad fixture to trigger "${expected}", but it was missed.`);
      else passed += 1;
    }

    const goodDir = path.join(tmpDir, 'good');
    write(goodDir, 'eslint.config.mjs', "export default [{ rules: { 'no-restricted-syntax': ['error', { selector: 'CallExpression', message: '[banned] X [replacement] Y [example] Z' }] } }];\n");
    write(goodDir, 'README.md', '# Repo\nRun `npm test` locally.\n');
    write(goodDir, 'src/ok.mjs', `// ${'HA' + 'CK'}: shortcut: local cache, upgrade_when: multi-node\nexport const ok = true;\n`);
    write(goodDir, '.github/workflows/ci.yml',
      "name: Good\non:\n  push:\n    branches: [main]\nconcurrency:\n  group: ci-${{ github.ref }}\n  cancel-in-progress: ${{ github.ref != 'refs/heads/main' }}\njobs:\n  t:\n    runs-on: ${{ matrix.os }}\n    strategy:\n      fail-fast: false\n      matrix:\n        os: [ubuntu-latest, macos-latest]\n    defaults:\n      run:\n        shell: bash\n    steps:\n      - run: npm test\n");
    const goodRes = runHygieneChecks({ rootDir: goodDir });
    if (!goodRes.ok) failures.push(`Expected known-good fixture to pass, got: ${JSON.stringify(goodRes.violations)}`);
    else passed += 1;

    const appBaseScripts = {
      lint: 'eslint .',
      typecheck: 'tsc --noEmit',
      'check:lines': 'node gates/check-lines.mjs',
      'verify:coldstart': 'node scripts/coldstart.mjs',
      'hooks:install': 'node scripts/setup-hooks.mjs',
      prepare: 'node scripts/setup-hooks.mjs --safe',
    };
    const badAppDir = path.join(tmpDir, 'bad-app');
    write(badAppDir, 'package.json', JSON.stringify({ scripts: appBaseScripts }));
    write(badAppDir, '.githooks/pre-commit', '#!/usr/bin/env sh\n');
    write(badAppDir, '.githooks/pre-push', '#!/usr/bin/env sh\n');
    const badAppRes = runHygieneChecks({ rootDir: badAppDir, mode: 'app' });
    if (!badAppRes.violations.some((v) => v.check === 'required-app-gates' && v.message.includes('verify:all'))) {
      failures.push('Expected --mode=app fixture missing verify:all to fail required-app-gates.');
    } else {
      passed += 1;
    }

    const goodAppDir = path.join(tmpDir, 'good-app');
    write(goodAppDir, 'package.json', JSON.stringify({ scripts: { ...appBaseScripts, 'verify:all': 'npm test' } }));
    write(goodAppDir, '.githooks/pre-commit', '#!/usr/bin/env sh\n');
    write(goodAppDir, '.githooks/pre-push', '#!/usr/bin/env sh\n');
    const goodAppRes = runHygieneChecks({ rootDir: goodAppDir, mode: 'app' });
    if (!goodAppRes.ok) failures.push(`Expected --mode=app fixture with verify:all to pass, got: ${JSON.stringify(goodAppRes.violations)}`);
    else passed += 1;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  return { ok: failures.length === 0, passed, failed: failures.length, failures };
}

function parseCliArgs(argv) {
  const opts = { selfTest: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--root' && argv[i + 1]) {
      opts.rootDir = argv[++i];
    } else if (arg.startsWith('--mode=')) {
      opts.mode = arg.slice('--mode='.length);
    } else if (arg === '--mode' && argv[i + 1]) {
      opts.mode = argv[++i];
    } else if (arg === '--compromise-freeze' && argv[i + 1]) {
      opts.compromiseFreezeFile = argv[++i];
    } else if (arg === '--self-test') {
      opts.selfTest = true;
    }
  }
  return opts;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  const opts = parseCliArgs(process.argv.slice(2));
  if (opts.selfTest) {
    const selfRes = runSelfTest();
    if (!selfRes.ok) {
      for (const f of selfRes.failures) console.error(`[self-test] ${f}`);
      process.exit(1);
    }
    console.log(
      `check-hygiene --self-test: PASS (${selfRes.passed} fixture checks verified)`,
    );
    process.exit(0);
  }

  const result = runHygieneChecks(opts);
  if (!result.ok) {
    for (const v of result.violations) {
      console.error(`[${v.check}] ${v.message}`);
    }
    process.exit(1);
  }
  console.log(
    `check-hygiene: PASS (mode=${result.mode}, ${result.checkedFiles} files scanned, 0 violations)`,
  );
}
