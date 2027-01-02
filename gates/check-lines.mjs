#!/usr/bin/env node
/**
 * Reusable <= 500 lines per source file gate with optional legacy freeze ratchet.
 *
 * Usage:
 *   node gates/check-lines.mjs [--root <dir>] [--max-lines <n>] [--freeze <file>]
 *
 * Freeze JSON format (.line-limits-freeze.json):
 *   { "src/legacy/large-file.ts": 640 }
 * Legacy files listed in the freeze file may not exceed their frozen ceiling and
 * can only ratchet down. Unlisted/new files may not exceed --max-lines (default 500).
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const DEFAULT_MAX_LINES = 500;
export const DEFAULT_FREEZE_FILE = '.line-limits-freeze.json';

export const DEFAULT_SOURCE_EXTENSIONS = new Set([
  '.js',
  '.mjs',
  '.cjs',
  '.ts',
  '.tsx',
  '.jsx',
  '.mts',
  '.cts',
  '.py',
  '.go',
  '.rs',
  '.sh',
  '.bash',
  '.css',
  '.scss',
]);

export const DEFAULT_IGNORE_DIRS = new Set([
  '.git',
  'node_modules',
  'dist',
  'build',
  'coverage',
  '.next',
  '.turbo',
  'out',
  'vendor',
]);

function toPosixPath(relPath) {
  return relPath.replace(/\\/g, '/');
}

export function countLines(content) {
  if (!content) return 0;
  return content.replace(/\r?\n$/, '').split(/\r?\n/).length;
}

function collectSourceFiles(rootDir, currentDir, extensions, ignoreDirs, results) {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (ignoreDirs.has(entry.name)) continue;
      collectSourceFiles(
        rootDir,
        path.join(currentDir, entry.name),
        extensions,
        ignoreDirs,
        results,
      );
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (!extensions.has(ext)) continue;
      const absPath = path.join(currentDir, entry.name);
      const relPath = toPosixPath(path.relative(rootDir, absPath));
      results.push({ absPath, relPath });
    }
  }
}

function loadFreezeMap(rootDir, freezeFile) {
  if (!freezeFile) return {};
  const freezePath = path.isAbsolute(freezeFile)
    ? freezeFile
    : path.join(rootDir, freezeFile);
  if (!fs.existsSync(freezePath)) return {};

  const raw = fs.readFileSync(freezePath, 'utf8');
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(
      `[banned] Invalid freeze ratchet file at ${freezePath}: expected JSON object mapping relative path to max line count. [replacement] Use {"path/to/file.ts": 620}. [example] { "src/legacy.ts": 620 }`,
    );
  }
  const normalized = {};
  for (const [key, value] of Object.entries(parsed)) {
    if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
      throw new Error(
        `[banned] Invalid freeze ceiling for ${key}: must be a positive integer. [replacement] Set an integer line ceiling in ${freezeFile}. [example] { "${key}": 600 }`,
      );
    }
    normalized[toPosixPath(key)] = value;
  }
  return normalized;
}

/**
 * Checks source file line limits across a repository directory.
 * @param {{
 *   rootDir?: string,
 *   maxLines?: number,
 *   freezeFile?: string | null,
 *   extensions?: Set<string>,
 *   ignoreDirs?: Set<string>,
 * }} [options]
 */
export function checkLineLimits(options = {}) {
  const rootDir = path.resolve(options.rootDir ?? process.cwd());
  const maxLines = options.maxLines ?? DEFAULT_MAX_LINES;
  if (
    typeof maxLines !== 'number' ||
    !Number.isInteger(maxLines) ||
    maxLines <= 0
  ) {
    throw new Error(
      `[banned] Invalid maxLines ceiling "${maxLines}": must be a positive integer. [replacement] Pass a positive integer via --max-lines. [example] node gates/check-lines.mjs --max-lines 500`,
    );
  }
  const freezeFile =
    options.freezeFile === undefined ? DEFAULT_FREEZE_FILE : options.freezeFile;
  const extensions = options.extensions ?? DEFAULT_SOURCE_EXTENSIONS;
  const ignoreDirs = options.ignoreDirs ?? DEFAULT_IGNORE_DIRS;

  const freezeMap = loadFreezeMap(rootDir, freezeFile);
  const files = [];
  collectSourceFiles(rootDir, rootDir, extensions, ignoreDirs, files);
  files.sort((a, b) => a.relPath.localeCompare(b.relPath));

  const violations = [];
  const ratchetHints = [];

  for (const { absPath, relPath } of files) {
    const content = fs.readFileSync(absPath, 'utf8');
    const lines = countLines(content);
    const hasFreeze = Object.prototype.hasOwnProperty.call(freezeMap, relPath);
    const ceiling = hasFreeze ? freezeMap[relPath] : maxLines;

    if (lines > ceiling) {
      violations.push({
        file: relPath,
        lines,
        ceiling,
        frozen: hasFreeze,
        message: hasFreeze
          ? `[banned] Frozen file ${relPath} grew to ${lines} lines (frozen ceiling: ${ceiling}). [replacement] Split responsibilities into smaller modules so the file only ratchets down toward <= ${maxLines} lines. [example] Extract cohesive helpers into a sibling module and update ${freezeFile} downward.`
          : `[banned] Source file ${relPath} has ${lines} lines, exceeding the ${maxLines}-line ceiling. [replacement] Decompose the file into focused modules each <= ${maxLines} lines. [example] Split domain logic and I/O adapters into separate <= ${maxLines}-line files.`,
      });
    } else if (hasFreeze && lines < ceiling) {
      ratchetHints.push({
        file: relPath,
        lines,
        ceiling,
        nextCeiling: lines <= maxLines ? null : lines,
      });
    }
  }

  return {
    ok: violations.length === 0,
    checkedCount: files.length,
    maxLines,
    violations,
    ratchetHints,
  };
}

function parseCliArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--root' && argv[i + 1]) {
      opts.rootDir = argv[++i];
    } else if (arg === '--max-lines' && argv[i + 1]) {
      opts.maxLines = Number.parseInt(argv[++i], 10);
    } else if (arg === '--freeze' && argv[i + 1]) {
      opts.freezeFile = argv[++i];
    } else if (arg === '--no-freeze') {
      opts.freezeFile = null;
    }
  }
  return opts;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  const result = checkLineLimits(parseCliArgs(process.argv.slice(2)));
  for (const hint of result.ratchetHints) {
    const action =
      hint.nextCeiling === null
        ? 'remove from freeze file'
        : `lower freeze ceiling from ${hint.ceiling} to ${hint.nextCeiling}`;
    console.log(`[ratchet] ${hint.file} shrunk to ${hint.lines} lines (${action})`);
  }
  if (!result.ok) {
    for (const v of result.violations) {
      console.error(v.message);
    }
    process.exit(1);
  }
  console.log(
    `check-lines: PASS (${result.checkedCount} source files checked, ceiling <= ${result.maxLines} lines)`,
  );
}
