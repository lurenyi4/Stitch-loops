#!/usr/bin/env node
/**
 * Reusable static gate banning `catch` blocks and `.catch(...)` promise handlers
 * from converting failures into healthy/clean/pass/ok verdicts.
 *
 * Usage:
 *   node gates/check-failure-not-verdict.mjs [--root <dir>] [--self-test]
 *
 * Explicit opt-out (never silent — requires a non-empty reason):
 *   // failure-not-verdict-allow: <reason>
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const OPT_OUT_DIRECTIVE = 'failure-not-verdict-allow';

export const DEFAULT_SOURCE_EXTENSIONS = new Set([
  '.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.mts', '.cts',
]);

export const DEFAULT_IGNORE_DIRS = new Set([
  '.git', 'node_modules', 'dist', 'build', 'coverage', '.next', '.turbo', 'out', 'vendor',
]);

const HEALTH_FUNC_NAME_RE =
  /(?:health|check|verify|probe|ping|ready|alive|valid|audit|lint|gate|doctor)/i;

const OPT_OUT_LINE_RE = new RegExp(`\\/\\/\\s*${OPT_OUT_DIRECTIVE}\\s*:\\s*\\S+`);

const BANNED_VERDICT_RULES = [
  {
    id: 'catch-status-healthy',
    regex:
      /\b(?:status|state|health|result)\s*[:=]\s*(['"`])(?:healthy|clean|ok|pass|passed|verified|up|ready|nominal)\1/gi,
    description: 'assigns or returns a healthy/clean/ok/pass status inside a catch handler',
  },
  {
    id: 'catch-verdict-clean',
    regex:
      /\bverdict\s*[:=]\s*(['"`])(?:clean|pass|passed|healthy|approved|ok|verified)\1/gi,
    description: 'assigns or returns a CLEAN/PASS/HEALTHY/APPROVED verdict inside a catch handler',
  },
  {
    id: 'catch-boolean-healthy',
    regex:
      /\b(?:healthy|isHealthy|ok|isOk|clean|isClean|passed|verified)\s*[:=]\s*true\b/g,
    description: 'sets a healthy/ok/clean/passed/verified boolean to true inside a catch handler',
  },
];

function toPosixPath(relPath) {
  return relPath.replace(/\\/g, '/');
}

function isTestPath(relPath) {
  return /(?:^|\/)(?:tests?|__tests__|fixtures?)\/|\.(?:test|spec)\.[cm]?[jt]sx?$/i.test(relPath);
}

function isIdentChar(ch) {
  return ch !== undefined && /[A-Za-z0-9_$]/.test(ch);
}

function lineNumberAt(content, index) {
  let line = 1;
  for (let i = 0; i < index && i < content.length; i += 1) {
    if (content[i] === '\n') line += 1;
  }
  return line;
}

function skipStringOrComment(src, i) {
  const n = src.length;
  const ch = src[i];
  const next = src[i + 1];
  if (ch === '/' && next === '/') {
    i += 2;
    while (i < n && src[i] !== '\n') i += 1;
    return i;
  }
  if (ch === '/' && next === '*') {
    i += 2;
    while (i < n && !(src[i] === '*' && src[i + 1] === '/')) i += 1;
    return Math.min(n, i + 2);
  }
  if (ch === "'" || ch === '"' || ch === '`') {
    const quote = ch;
    i += 1;
    while (i < n) {
      if (src[i] === '\\') { i += 2; continue; }
      if (src[i] === quote) return i + 1;
      i += 1;
    }
    return n;
  }
  return -1;
}

/**
 * Masks comments with spaces (preserving newlines and character offsets) while
 * leaving string literals intact so verdict strings inside catch handlers remain matchable.
 */
function stripCommentsPreserveOffsets(content) {
  const out = content.split('');
  let i = 0;
  const n = content.length;
  while (i < n) {
    const ch = content[i];
    const next = content[i + 1];
    if (ch === '/' && (next === '/' || next === '*')) {
      const end = skipStringOrComment(content, i);
      for (let j = i; j < end; j += 1) {
        if (out[j] !== '\n') out[j] = ' ';
      }
      i = end;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      i = skipStringOrComment(content, i);
      continue;
    }
    i += 1;
  }
  return out.join('');
}

function skipWsAndComments(src, i) {
  const n = src.length;
  while (i < n) {
    if (/\s/.test(src[i])) { i += 1; continue; }
    if (src[i] === '/' && (src[i + 1] === '/' || src[i + 1] === '*')) {
      i = skipStringOrComment(src, i);
      continue;
    }
    break;
  }
  return i;
}

function findMatchingDelim(src, openIdx, openCh, closeCh) {
  let depth = 0;
  let i = openIdx;
  const n = src.length;
  while (i < n) {
    const skipped = skipStringOrComment(src, i);
    if (skipped !== -1) { i = skipped; continue; }
    if (src[i] === openCh) depth += 1;
    else if (src[i] === closeCh) {
      depth -= 1;
      if (depth === 0) return i;
    }
    i += 1;
  }
  return -1;
}

function findEnclosingFunctionName(codeNoComments, catchStartIdx) {
  const prefix = codeNoComments.slice(Math.max(0, catchStartIdx - 800), catchStartIdx);
  const declRe =
    /(?:\bfunction\s+([A-Za-z_$][\w$]*)\s*\(|\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>|\b(?:async\s+)?([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*\{)/g;
  let lastName = '';
  let match;
  while ((match = declRe.exec(prefix)) !== null) {
    const name = match[1] || match[2] || match[3] || '';
    if (name && !['if', 'for', 'while', 'switch', 'catch', 'try', 'return'].includes(name)) {
      lastName = name;
    }
  }
  return lastName;
}

function extractCatchRegions(codeNoComments) {
  const regions = [];
  const n = codeNoComments.length;
  let i = 0;
  while (i < n) {
    const skipped = skipStringOrComment(codeNoComments, i);
    if (skipped !== -1) { i = skipped; continue; }
    if (
      codeNoComments.startsWith('catch', i) &&
      !isIdentChar(codeNoComments[i - 1]) &&
      !isIdentChar(codeNoComments[i + 5])
    ) {
      let prevIdx = i - 1;
      while (prevIdx >= 0 && /\s/.test(codeNoComments[prevIdx])) prevIdx -= 1;
      const isMethodCall = prevIdx >= 0 && codeNoComments[prevIdx] === '.';
      const afterCatch = skipWsAndComments(codeNoComments, i + 5);

      if (isMethodCall && codeNoComments[afterCatch] === '(') {
        const closeParen = findMatchingDelim(codeNoComments, afterCatch, '(', ')');
        if (closeParen !== -1) {
          regions.push({ kind: 'promise-catch', headerIdx: i, bodyStart: afterCatch + 1, bodyEnd: closeParen });
          i = afterCatch + 1;
          continue;
        }
      } else if (!isMethodCall) {
        let cursor = afterCatch;
        if (codeNoComments[cursor] === '(') {
          const closeParam = findMatchingDelim(codeNoComments, cursor, '(', ')');
          if (closeParam !== -1) cursor = skipWsAndComments(codeNoComments, closeParam + 1);
        }
        if (codeNoComments[cursor] === '{') {
          const closeBrace = findMatchingDelim(codeNoComments, cursor, '{', '}');
          if (closeBrace !== -1) {
            regions.push({ kind: 'catch-block', headerIdx: i, bodyStart: cursor + 1, bodyEnd: closeBrace });
            i = cursor + 1;
            continue;
          }
        }
      }
    }
    i += 1;
  }
  return regions;
}

function hasDocumentedOptOut(rawLines, headerLine, matchLine) {
  return [rawLines[headerLine - 1] ?? '', rawLines[matchLine - 1] ?? '', rawLines[matchLine - 2] ?? '']
    .some((line) => OPT_OUT_LINE_RE.test(line));
}

/**
 * Scans a single source string for catch handlers rendering failure as a healthy/clean verdict.
 * @param {string} content
 * @param {string} [filePath]
 */
export function scanSourceForFailureVerdicts(content, filePath = '<memory>') {
  const violations = [];
  const rawLines = content.split(/\r?\n/);
  const codeNoComments = stripCommentsPreserveOffsets(content);
  const regions = extractCatchRegions(codeNoComments);
  const seenKeys = new Set();

  for (const region of regions) {
    const body = codeNoComments.slice(region.bodyStart, region.bodyEnd);
    const headerLine = lineNumberAt(content, region.headerIdx);

    for (const rule of BANNED_VERDICT_RULES) {
      rule.regex.lastIndex = 0;
      let match;
      while ((match = rule.regex.exec(body)) !== null) {
        const line = lineNumberAt(content, region.bodyStart + match.index);
        if (hasDocumentedOptOut(rawLines, headerLine, line)) continue;
        const key = `${rule.id}:${line}:${match[0]}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        violations.push({
          check: 'failure-not-verdict',
          ruleId: rule.id,
          file: filePath,
          line,
          matched: match[0],
          message: `[banned] Failure-not-verdict violation at ${filePath}:${line} (${region.kind} ${rule.description}: "${match[0]}"). [replacement] Return an explicit error/degraded/unverified status (or rethrow) instead of rendering failure as healthy/clean. [example] catch (err) { return { status: 'error', ok: false, error: err.message }; }`,
        });
      }
    }

    const fnName = findEnclosingFunctionName(codeNoComments, region.headerIdx);
    if (HEALTH_FUNC_NAME_RE.test(fnName)) {
      const returnTrueRe =
        region.kind === 'promise-catch'
          ? /(?:\breturn\s+true\b|=>\s*\(?\s*true\s*\)?(?=\s*(?:[,;)\n]|$)))/g
          : /\breturn\s+true\b/g;
      let match;
      while ((match = returnTrueRe.exec(body)) !== null) {
        const line = lineNumberAt(content, region.bodyStart + match.index);
        if (hasDocumentedOptOut(rawLines, headerLine, line)) continue;
        const key = `catch-health-return-true:${line}:${match[0]}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        violations.push({
          check: 'failure-not-verdict',
          ruleId: 'catch-health-return-true',
          file: filePath,
          line,
          matched: match[0].trim(),
          message: `[banned] Failure-not-verdict violation at ${filePath}:${line} (health/check function "${fnName}" returns true inside ${region.kind}: "${match[0].trim()}"). [replacement] Return false or a structured error verdict from health/check catch handlers. [example] catch (err) { return { ok: false, error: err.message }; }`,
        });
      }
    }
  }
  return violations;
}

function collectSourceFiles(rootDir, currentDir, extensions, ignoreDirs, out) {
  if (!fs.existsSync(currentDir)) return;
  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!ignoreDirs.has(entry.name)) {
        collectSourceFiles(rootDir, path.join(currentDir, entry.name), extensions, ignoreDirs, out);
      }
    } else if (entry.isFile()) {
      if (!extensions.has(path.extname(entry.name).toLowerCase())) continue;
      const absPath = path.join(currentDir, entry.name);
      const relPath = toPosixPath(path.relative(rootDir, absPath));
      if (!isTestPath(relPath)) out.push({ absPath, relPath });
    }
  }
}

/**
 * Checks all non-test source files under `rootDir` for failure-as-verdict catch handlers.
 * @param {{ rootDir?: string, extensions?: Set<string>, ignoreDirs?: Set<string> }} [options]
 */
export function checkFailureNotVerdict(options = {}) {
  const rootDir = path.resolve(options.rootDir ?? process.cwd());
  const extensions = options.extensions ?? DEFAULT_SOURCE_EXTENSIONS;
  const ignoreDirs = options.ignoreDirs ?? DEFAULT_IGNORE_DIRS;
  const files = [];
  collectSourceFiles(rootDir, rootDir, extensions, ignoreDirs, files);
  files.sort((a, b) => a.relPath.localeCompare(b.relPath));

  const violations = [];
  for (const { absPath, relPath } of files) {
    violations.push(...scanSourceForFailureVerdicts(fs.readFileSync(absPath, 'utf8'), relPath));
  }
  return { ok: violations.length === 0, checkedCount: files.length, violations };
}

/**
 * Proves this gate rejects known-bad fixtures and accepts known-good fixtures
 * in an isolated temporary directory.
 */
export function runSelfTest() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stitch-fnv-selftest-'));
  const failures = [];
  let passed = 0;

  // Build fixture tokens dynamically so this gate file passes its own scan cleanly.
  const kwCatch = ['cat', 'ch'].join('');
  const wHealthy = ['hea', 'lthy'].join('');
  const wClean = ['CL', 'EAN'].join('');
  const wOk = ['o', 'k'].join('');
  const wTrue = ['tr', 'ue'].join('');

  const badFixtures = [
    ['bad-status-healthy.mjs', `export function probe() { try { return run(); } ${kwCatch} (err) { return { status: '${wHealthy}' }; } }\n`],
    ['bad-promise-ok.mjs', `export function fetchState() { return work().${kwCatch}(() => ({ ${wOk}: ${wTrue} })); }\n`],
    ['bad-verdict-clean.mjs', `export function audit() { let verdict = 'PENDING'; try { run(); } ${kwCatch} { verdict = '${wClean}'; } return verdict; }\n`],
    ['bad-health-return-true.mjs', `export function checkHealth() { try { return ping(); } ${kwCatch} { return ${wTrue}; } }\n`],
  ];

  const goodFixtures = [
    ['good-error-status.mjs', `export function probe() { try { return { status: '${wHealthy}' }; } ${kwCatch} (err) { return { status: 'error', error: err.message }; } }\n`],
    ['good-promise-false.mjs', `export function fetchState() { return work().${kwCatch}((err) => ({ ${wOk}: false, error: err.message })); }\n`],
    ['good-documented-opt-out.mjs', `export function fallback() { try { return run(); } ${kwCatch} (err) { // ${OPT_OUT_DIRECTIVE}: idempotent cache warm\n return { ${wOk}: ${wTrue} }; } }\n`],
  ];

  try {
    for (const [name, content] of badFixtures) {
      const subDir = path.join(tmpDir, name.replace(/\.mjs$/, ''));
      fs.mkdirSync(subDir, { recursive: true });
      fs.writeFileSync(path.join(subDir, name), content, 'utf8');
      const res = checkFailureNotVerdict({ rootDir: subDir });
      if (res.ok || res.violations.length === 0) {
        failures.push(`Expected known-bad fixture "${name}" to fail, but it passed.`);
      } else {
        passed += 1;
      }
    }
    const goodDir = path.join(tmpDir, 'known-good');
    fs.mkdirSync(goodDir, { recursive: true });
    for (const [name, content] of goodFixtures) {
      fs.writeFileSync(path.join(goodDir, name), content, 'utf8');
    }
    const goodRes = checkFailureNotVerdict({ rootDir: goodDir });
    if (!goodRes.ok) {
      failures.push(`Expected known-good fixtures to pass, got: ${JSON.stringify(goodRes.violations)}`);
    } else {
      passed += goodFixtures.length;
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  return { ok: failures.length === 0, passed, failed: failures.length, failures };
}

function parseCliArgs(argv) {
  const opts = { selfTest: false };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--root' && argv[i + 1]) opts.rootDir = argv[++i];
    else if (argv[i] === '--self-test') opts.selfTest = true;
  }
  return opts;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const opts = parseCliArgs(process.argv.slice(2));
  if (opts.selfTest) {
    const selfRes = runSelfTest();
    if (!selfRes.ok) {
      for (const f of selfRes.failures) console.error(`[self-test] ${f}`);
      process.exit(1);
    }
    console.log(`check-failure-not-verdict --self-test: PASS (${selfRes.passed} fixture checks verified)`);
    process.exit(0);
  }
  const result = checkFailureNotVerdict(opts);
  if (!result.ok) {
    for (const v of result.violations) console.error(`[${v.check}] ${v.message}`);
    process.exit(1);
  }
  console.log(`check-failure-not-verdict: PASS (${result.checkedCount} source files checked, 0 violations)`);
}
