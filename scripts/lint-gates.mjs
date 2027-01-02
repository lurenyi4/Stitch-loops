#!/usr/bin/env node
/**
 * Zero-dependency linter for Stitch-loops itself:
 *  1. Validates syntax of all .mjs files under gates/, scripts/, and tests/ via `node --check`.
 *  2. Verifies every custom rule message in `gates/eslint-stitch-rules.mjs` satisfies
 *     the `[banned] ... [replacement] ... [example] ...` contract.
 *  3. Runs `scanSourceWithStitchRules` across `gates/` and `scripts/` to self-enforce
 *     Principle 1 & Principle 2 rules.
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import {
  STITCH_PRODUCTION_RESTRICTED_SYNTAX,
  STITCH_TEST_RESTRICTED_SYNTAX,
  STITCH_TS_COMMENT_MESSAGE,
  validateMessageContract,
  scanSourceWithStitchRules,
} from '../gates/eslint-stitch-rules.mjs';

export function toPosixRelPath(relPath) {
  return String(relPath).replace(/\\/g, '/');
}

export function shouldSelfScanFile(relPath) {
  const normalized = toPosixRelPath(relPath);
  if (normalized.startsWith('tests/')) return false;
  if (normalized === 'gates/eslint-stitch-rules.mjs') return false;
  return true;
}

export function runLintGates(rootDir = process.cwd()) {
  const targetDirs = ['gates', 'scripts', 'tests'];
  const mjsFiles = [];

  for (const dir of targetDirs) {
    const absDir = path.join(rootDir, dir);
    if (!fs.existsSync(absDir)) continue;
    for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith('.mjs')) {
        mjsFiles.push(toPosixRelPath(path.join(dir, entry.name)));
      }
    }
  }
  mjsFiles.sort();

  let failureCount = 0;

  // 1. Node syntax check on all .mjs files
  for (const relPath of mjsFiles) {
    const absPath = path.join(rootDir, relPath);
    const res = spawnSync(process.execPath, ['--check', absPath], {
      encoding: 'utf8',
    });
    if (res.status !== 0) {
      console.error(`[syntax] ${relPath}: ${(res.stderr ?? '').trim()}`);
      failureCount += 1;
    }
  }

  // 2. Validate every exported rule message contract
  const allRuleEntries = [
    ...STITCH_PRODUCTION_RESTRICTED_SYNTAX,
    ...STITCH_TEST_RESTRICTED_SYNTAX,
    { id: 'ts-comment-policy', message: STITCH_TS_COMMENT_MESSAGE },
  ];

  for (const rule of allRuleEntries) {
    const { valid, missing } = validateMessageContract(rule.message);
    if (!valid) {
      console.error(
        `[message-contract] Rule "${rule.id}" is missing required tags: ${missing.join(', ')}`,
      );
      failureCount += 1;
    }
  }

  // 3. Self-scan gates/ and scripts/ (excluding eslint-stitch-rules.mjs which holds rule regex/message definitions)
  for (const relPath of mjsFiles) {
    if (!shouldSelfScanFile(relPath)) continue;
    const content = fs.readFileSync(path.join(rootDir, relPath), 'utf8');
    const violations = scanSourceWithStitchRules(content, {
      filePath: relPath,
      isTest: false,
    });
    for (const v of violations) {
      console.error(`[${v.ruleId}] ${v.filePath}:${v.line} ${v.message}`);
      failureCount += 1;
    }
  }

  return {
    ok: failureCount === 0,
    failureCount,
    fileCount: mjsFiles.length,
    ruleCount: allRuleEntries.length,
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  const result = runLintGates();
  if (!result.ok) {
    console.error(`lint: FAIL (${result.failureCount} error(s))`);
    process.exit(1);
  }
  console.log(
    `lint: PASS (${result.fileCount} .mjs files syntax-checked, ${result.ruleCount} rule messages verified)`,
  );
}
