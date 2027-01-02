/**
 * 3-OS GitHub Actions CI Policy & Grading-Integrity Checker (loop.md §4).
 *
 * Enforces on `.github/workflows/*.yml` and `*.yaml`:
 *  1. Matrix jobs must declare `fail-fast: false`.
 *  2. Multi-OS matrix jobs must declare `shell: bash` (workflow/job defaults or step-level).
 *  3. Any Playwright `--with-deps` invocation must be gated on `runner.os == 'Linux'`.
 *  4. Grading integrity:
 *     - Workflows triggering on `push` to `main` must not set unconditional
 *       `cancel-in-progress: true` under `concurrency:`.
 *     - Required verification/gate/test steps must not silently mask failures
 *       with `continue-on-error: true` or `|| true` / `|| :` / `; true`.
 */

import fs from 'node:fs';
import path from 'node:path';

function leadingSpaces(line) {
  const match = line.match(/^ */);
  return match ? match[0].length : 0;
}

function stripYamlComment(line) {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle) inDouble = !inDouble;
    else if (ch === '#' && !inSingle && !inDouble) {
      return line.slice(0, i);
    }
  }
  return line;
}

function hasBashShellDefault(blockLines) {
  for (let i = 0; i < blockLines.length; i += 1) {
    const trimmed = stripYamlComment(blockLines[i]).trim();
    if (trimmed === 'defaults:') {
      const defIndent = leadingSpaces(blockLines[i]);
      for (let j = i + 1; j < blockLines.length; j += 1) {
        const l = blockLines[j];
        if (l.trim() === '' || l.trim().startsWith('#')) continue;
        if (leadingSpaces(l) <= defIndent) break;
        if (/^shell\s*:\s*['"]?bash['"]?\s*$/.test(stripYamlComment(l).trim())) {
          return true;
        }
      }
    }
  }
  return false;
}

function parseWorkflowJobs(lines) {
  const jobs = [];
  let jobsIndent = -1;
  let currentJob = null;

  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i];
    const clean = stripYamlComment(raw);
    const trimmed = clean.trim();
    if (!trimmed) continue;
    const indent = leadingSpaces(raw);

    if (jobsIndent === -1) {
      if (trimmed === 'jobs:') {
        jobsIndent = indent;
      }
      continue;
    }

    if (indent <= jobsIndent) {
      break;
    }

    if (!currentJob || indent === currentJob.indent) {
      const jobMatch = trimmed.match(/^([A-Za-z0-9_-]+)\s*:\s*$/);
      if (jobMatch) {
        currentJob = {
          name: jobMatch[1],
          indent,
          startLine: i + 1,
          lines: [raw],
        };
        jobs.push(currentJob);
        continue;
      }
    }

    if (currentJob) {
      currentJob.lines.push(raw);
    }
  }

  return jobs;
}

function parseJobSteps(jobLines, jobStartLine) {
  const steps = [];
  let stepsIndent = -1;
  let currentStep = null;

  for (let i = 0; i < jobLines.length; i += 1) {
    const raw = jobLines[i];
    const clean = stripYamlComment(raw);
    const trimmed = clean.trim();
    if (!trimmed) continue;
    const indent = leadingSpaces(raw);

    if (stepsIndent === -1) {
      if (trimmed === 'steps:') {
        stepsIndent = indent;
      }
      continue;
    }

    if (indent <= stepsIndent && !trimmed.startsWith('-')) {
      break;
    }

    if (trimmed.startsWith('- ') || trimmed === '-') {
      if (!currentStep || indent <= currentStep.indent) {
        currentStep = {
          indent,
          startLine: jobStartLine + i,
          lines: [raw],
        };
        steps.push(currentStep);
        continue;
      }
    }

    if (currentStep) {
      currentStep.lines.push(raw);
    }
  }

  return steps;
}

const VERIFICATION_CMD_RE =
  /\b(?:npm\s+(?:run\s+)?(?:test|lint|typecheck|check:[\w:-]+|verify:[\w:-]+)|node\s+(?:--test|gates\/|scripts\/lint-gates)|vitest|jest|playwright|pytest|cargo\s+test|go\s+test|eslint|tsc)\b|--self-test\b/i;

function triggersPushToMain(headerLines) {
  let onIndent = -1;
  let inPush = false;
  let pushIndent = -1;
  let sawBranches = false;
  let branchesIncludesMain = false;
  let branchesIgnoresMain = false;
  let activeListKind = null; // 'branches' | 'branches-ignore'
  let activeListIndent = -1;

  for (let i = 0; i < headerLines.length; i += 1) {
    const raw = headerLines[i];
    const trimmed = stripYamlComment(raw).trim();
    if (!trimmed) continue;
    const indent = leadingSpaces(raw);

    if (onIndent === -1) {
      const inlineMatch = trimmed.match(/^on\s*:\s*(.+)$/);
      if (inlineMatch) {
        const val = inlineMatch[1].trim();
        if (/^['"]?push['"]?$/i.test(val)) return true;
        if (val.startsWith('[') && /\bpush\b/i.test(val)) return true;
        return false;
      }
      if (/^on\s*:\s*$/.test(trimmed)) {
        onIndent = indent;
      }
      continue;
    }

    if (indent <= onIndent) break;

    if (!inPush) {
      const pushInline = trimmed.match(/^push\s*:\s*(.*)$/);
      if (pushInline) {
        inPush = true;
        pushIndent = indent;
        const rest = pushInline[1].trim();
        if (rest && rest !== '{}' && rest !== 'null') {
          // Inline mapping like `push: { branches: [main] }`
          if (/\bbranches-ignore\s*:\s*\[[^\]]*['"]?main['"]?/i.test(rest)) {
            return false;
          }
          if (/\bbranches\s*:/.test(rest)) {
            return /\bbranches\s*:\s*\[[^\]]*(?:['"]?main['"]?|\*)/i.test(rest);
          }
        }
      }
      continue;
    }

    if (indent <= pushIndent) break;

    if (activeListKind && indent <= activeListIndent && !trimmed.startsWith('-')) {
      activeListKind = null;
    }

    const branchesMatch = trimmed.match(/^branches\s*:\s*(.*)$/);
    if (branchesMatch) {
      sawBranches = true;
      const rest = branchesMatch[1].trim();
      if (rest.startsWith('[')) {
        if (/(?:^|[\s,['"])(?:main|\*{1,2})(?:$|[\s,\]'"])/i.test(rest)) {
          branchesIncludesMain = true;
        }
        activeListKind = null;
      } else {
        activeListKind = 'branches';
        activeListIndent = indent;
      }
      continue;
    }

    const ignoreMatch = trimmed.match(/^branches-ignore\s*:\s*(.*)$/);
    if (ignoreMatch) {
      const rest = ignoreMatch[1].trim();
      if (rest.startsWith('[')) {
        if (/(?:^|[\s,['"])main(?:$|[\s,\]'"])/i.test(rest)) {
          branchesIgnoresMain = true;
        }
        activeListKind = null;
      } else {
        activeListKind = 'branches-ignore';
        activeListIndent = indent;
      }
      continue;
    }

    if (activeListKind && trimmed.startsWith('-')) {
      const item = trimmed.slice(1).trim().replace(/^['"]|['"]$/g, '');
      if (activeListKind === 'branches' && (item === 'main' || item === '*' || item === '**')) {
        branchesIncludesMain = true;
      } else if (activeListKind === 'branches-ignore' && item === 'main') {
        branchesIgnoresMain = true;
      }
    }
  }

  if (!inPush) return false;
  if (branchesIgnoresMain) return false;
  return !sawBranches || branchesIncludesMain;
}

function findUnconditionalCancelInProgress(blockLines, startLine) {
  for (let i = 0; i < blockLines.length; i += 1) {
    const trimmed = stripYamlComment(blockLines[i]).trim();
    if (/^concurrency\s*:\s*$/.test(trimmed)) {
      const concIndent = leadingSpaces(blockLines[i]);
      for (let j = i + 1; j < blockLines.length; j += 1) {
        const raw = blockLines[j];
        const clean = stripYamlComment(raw).trim();
        if (!clean) continue;
        if (leadingSpaces(raw) <= concIndent) break;
        if (/^cancel-in-progress\s*:\s*['"]?true['"]?\s*$/i.test(clean)) {
          return startLine + j;
        }
      }
    }
  }
  return null;
}

function jobGuardsAgainstMainPush(jobHeaderLines) {
  const headerText = jobHeaderLines.map(stripYamlComment).join('\n');
  return /\bif\s*:[^\n]*(?:github\.ref\s*!=\s*['"]refs\/heads\/main['"]|github\.event_name\s*!=\s*['"]push['"]|github\.event_name\s*==\s*['"]pull_request['"])/.test(
    headerText,
  );
}

function checkStepGradingIntegrity(step, relPath, violations) {
  const stepText = step.lines.map(stripYamlComment).join('\n');
  const hasRun = /(?:^|\n)\s*(?:-\s+)?run\s*:/.test(stepText);
  if (!hasRun || !VERIFICATION_CMD_RE.test(stepText)) return;

  for (let i = 0; i < step.lines.length; i += 1) {
    const clean = stripYamlComment(step.lines[i]).trim();
    const lineNo = step.startLine + i;

    if (/^(?:-\s+)?continue-on-error\s*:\s*['"]?true['"]?\s*$/i.test(clean)) {
      violations.push({
        check: 'grading-integrity',
        file: relPath,
        line: lineNo,
        message: `[banned] Required verification step in ${relPath}:${lineNo} sets continue-on-error: true, silently masking failures. [replacement] Remove continue-on-error: true (or set continue-on-error: false) so failing checks fail the workflow. [example] continue-on-error: false`,
      });
    }

    if (/(?:\|\|\s*(?:true|:)|;\s*true)\s*$/.test(clean) && VERIFICATION_CMD_RE.test(clean)) {
      violations.push({
        check: 'grading-integrity',
        file: relPath,
        line: lineNo,
        message: `[banned] Required verification command in ${relPath}:${lineNo} masks exit status with "${clean.match(/(?:\|\|\s*(?:true|:)|;\s*true)\s*$/)?.[0]?.trim()}". [replacement] Run verification commands without swallowing non-zero exit codes. [example] run: npm test`,
      });
    }
  }
}

/**
 * Checks `.github/workflows/*.yml` and `*.yaml` against Stitch 3-OS CI policy
 * and grading-integrity rules.
 * @param {string} rootDir
 */
export function checkCiWorkflows(rootDir) {
  const violations = [];
  const workflowDir = path.join(rootDir, '.github', 'workflows');
  if (!fs.existsSync(workflowDir)) return violations;

  const entries = fs
    .readdirSync(workflowDir)
    .filter((name) => /\.(?:yml|yaml)$/i.test(name))
    .sort();

  for (const name of entries) {
    const relPath = `.github/workflows/${name}`;
    const content = fs.readFileSync(path.join(workflowDir, name), 'utf8');
    const lines = content.split(/\r?\n/);

    const jobsLineIdx = lines.findIndex(
      (l) => stripYamlComment(l).trim() === 'jobs:',
    );
    const headerLines = jobsLineIdx === -1 ? lines : lines.slice(0, jobsLineIdx);
    const workflowHasBashDefault = hasBashShellDefault(headerLines);
    const pushesToMain = triggersPushToMain(headerLines);

    if (pushesToMain) {
      const badCancelLine = findUnconditionalCancelInProgress(headerLines, 1);
      if (badCancelLine !== null) {
        violations.push({
          check: 'grading-integrity',
          file: relPath,
          line: badCancelLine,
          message: `[banned] Workflow ${relPath}:${badCancelLine} triggers on push to main with unconditional cancel-in-progress: true. [replacement] Guard concurrency cancellation so main push runs are never cancelled in progress. [example] cancel-in-progress: \${{ github.ref != 'refs/heads/main' }}`,
        });
      }
    }

    const jobs = parseWorkflowJobs(lines);
    for (const job of jobs) {
      const stepsIdx = job.lines.findIndex(
        (l) => stripYamlComment(l).trim() === 'steps:',
      );
      const jobHeaderLines =
        stepsIdx === -1 ? job.lines : job.lines.slice(0, stepsIdx);
      const jobText = job.lines.map(stripYamlComment).join('\n');
      const hasMatrix = /\bmatrix\s*:/.test(jobText);

      if (pushesToMain && !jobGuardsAgainstMainPush(jobHeaderLines)) {
        const badJobCancelLine = findUnconditionalCancelInProgress(
          jobHeaderLines,
          job.startLine,
        );
        if (badJobCancelLine !== null) {
          violations.push({
            check: 'grading-integrity',
            file: relPath,
            line: badJobCancelLine,
            message: `[banned] Job "${job.name}" in ${relPath}:${badJobCancelLine} runs on push to main with unconditional cancel-in-progress: true. [replacement] Guard cancel-in-progress on github.ref != 'refs/heads/main' or github.event_name != 'push'. [example] cancel-in-progress: \${{ github.ref != 'refs/heads/main' }}`,
          });
        }
      }

      if (hasMatrix) {
        const hasFailFastFalse = /\bfail-fast\s*:\s*false\b/.test(jobText);
        if (!hasFailFastFalse) {
          violations.push({
            check: 'ci-matrix-fail-fast',
            file: relPath,
            line: job.startLine,
            message: `[banned] Matrix job "${job.name}" in ${relPath} omits fail-fast: false. [replacement] Set fail-fast: false under strategy so all OS matrix legs report complete results. [example] strategy:\\n  fail-fast: false\\n  matrix:\\n    os: [ubuntu-latest, macos-latest, windows-latest]`,
          });
        }

        const osMatches = new Set(
          (jobText.match(/\b(?:ubuntu|macos|windows)(?:-[\w.]+)?\b/gi) ?? []).map(
            (s) => s.toLowerCase().split('-')[0],
          ),
        );
        if (osMatches.size >= 2) {
          const jobHasBashDefault =
            workflowHasBashDefault || hasBashShellDefault(jobHeaderLines);
          if (!jobHasBashDefault) {
            const steps = parseJobSteps(job.lines, job.startLine);
            const runStepsMissingBash = steps.filter((step) => {
              const stepText = step.lines.map(stripYamlComment).join('\n');
              const hasRun = /(?:^|\n)\s*(?:-\s+)?run\s*:/.test(stepText);
              const hasShellBash =
                /(?:^|\n)\s*(?:-\s+)?shell\s*:\s*['"]?bash['"]?\b/.test(stepText);
              return hasRun && !hasShellBash;
            });

            if (runStepsMissingBash.length > 0) {
              violations.push({
                check: 'ci-multi-os-shell-bash',
                file: relPath,
                line: runStepsMissingBash[0].startLine,
                message: `[banned] Multi-OS matrix job "${job.name}" in ${relPath} runs shell steps without declaring shell: bash. [replacement] Add job-level defaults.run.shell: bash (or step-level shell: bash on every run step). [example] defaults:\\n  run:\\n    shell: bash`,
              });
            }
          }
        }
      }

      const jobHasLinuxIf =
        /\bif\s*:[^\n]*runner\.os\s*==\s*['"]Linux['"]/.test(
          jobHeaderLines.map(stripYamlComment).join('\n'),
        );
      const steps = parseJobSteps(job.lines, job.startLine);
      for (const step of steps) {
        checkStepGradingIntegrity(step, relPath, violations);
        const stepText = step.lines.map(stripYamlComment).join('\n');
        if (!stepText.includes('--with-deps')) continue;
        const stepHasLinuxIf =
          /\bif\s*:[^\n]*runner\.os\s*==\s*['"]Linux['"]/.test(stepText);
        if (!stepHasLinuxIf && !jobHasLinuxIf) {
          violations.push({
            check: 'ci-playwright-with-deps-linux-only',
            file: relPath,
            line: step.startLine,
            message: `[banned] Playwright --with-deps in ${relPath}:${step.startLine} is not gated on runner.os == 'Linux'. [replacement] Guard --with-deps with if: runner.os == 'Linux' so macOS/Windows runners do not fail. [example] if: runner.os == 'Linux'\\nrun: npx playwright install --with-deps chromium`,
          });
        }
      }
    }
  }

  return violations;
}
