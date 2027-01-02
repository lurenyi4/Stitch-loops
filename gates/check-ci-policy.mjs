/**
 * 3-OS GitHub Actions CI Policy Checker (loop.md §4).
 *
 * Enforces on `.github/workflows/*.yml` and `*.yaml`:
 *  1. Matrix jobs must declare `fail-fast: false`.
 *  2. Multi-OS matrix jobs must declare `shell: bash` (workflow/job defaults or step-level).
 *  3. Any Playwright `--with-deps` invocation must be gated on `runner.os == 'Linux'`.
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

/**
 * Checks `.github/workflows/*.yml` and `*.yaml` against Stitch 3-OS CI policy.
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

    const jobs = parseWorkflowJobs(lines);
    for (const job of jobs) {
      const stepsIdx = job.lines.findIndex(
        (l) => stripYamlComment(l).trim() === 'steps:',
      );
      const jobHeaderLines =
        stepsIdx === -1 ? job.lines : job.lines.slice(0, stepsIdx);
      const jobText = job.lines.map(stripYamlComment).join('\n');
      const hasMatrix = /\bmatrix\s*:/.test(jobText);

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
