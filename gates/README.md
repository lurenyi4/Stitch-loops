# Executable Gates (`gates/`)

Zero-dependency Node.js (`>= 22`) ESM modules implementing the enforceable L1/L2 engineering, falsifiability, hygiene, and CI/PR rules from [`loop.md`](../loop.md) and [`diamond-delivery.md`](../diamond-delivery.md).

## Rule-to-Gate Mapping

| Source Specification | Enforceable Rule | Gate Level | Executable Artifact |
| --- | --- | --- | --- |
| `loop.md` Principle 1 | Ban `fetch(..., { redirect: "error" })` (literal and template literal) | L2 ESLint / Static | `gates/eslint-stitch-rules.mjs` (`STITCH_PRODUCTION_RESTRICTED_SYNTAX`) |
| `loop.md` Principle 1 | Ban unvalidated `*.json()` type assertions (`as T` / `<T>`, except `as unknown`) | L2 ESLint / Static | `gates/eslint-stitch-rules.mjs` (`STITCH_PRODUCTION_RESTRICTED_SYNTAX`) |
| `loop.md` Principle 1 | Ban unvalidated `JSON.parse(...) as T` in production code (except `as unknown`) | L2 ESLint / Static | `gates/eslint-stitch-rules.mjs` (`STITCH_PRODUCTION_RESTRICTED_SYNTAX`) |
| `loop.md` Principle 1 | Ban raw `ctx.payload` pass-through to execution/merge drivers | L2 ESLint / Static | `gates/eslint-stitch-rules.mjs` (`STITCH_PRODUCTION_RESTRICTED_SYNTAX`) |
| `loop.md` Principle 2 | Ban `.only`, `.fixme`, and bare `.skip` without explicit reason in tests/E2E | L2 ESLint / Static | `gates/eslint-stitch-rules.mjs` (`STITCH_TEST_RESTRICTED_SYNTAX`) |
| `loop.md` §6 | Ban `@ts-ignore` / `@ts-nocheck`; require description on `@ts-expect-error` | L1/L2 ESLint / Static | `gates/eslint-stitch-rules.mjs` (`STITCH_TYPESCRIPT_RULES`) |
| `loop.md` §4 & §6 | Every L1/L2 custom lint message includes `[banned]`, `[replacement]`, `[example]` | L2 Static Gate | `gates/check-hygiene.mjs` (`checkLintMessageContract`) |
| `diamond-delivery.md` §4 | No leaked internal sandbox paths in tracked source, scripts, or docs | L2 Static Gate | `gates/check-hygiene.mjs` (`checkSandboxPathLeaks`) |
| `loop.md` §4 | 3-OS CI matrix: `fail-fast: false`, `shell: bash`, Linux-only `--with-deps` | L2 Static Gate | `gates/check-hygiene.mjs` (`checkCiWorkflows`) |
| `loop.md` §4 & §6 | Grading integrity: no unconditional `cancel-in-progress: true` on `push` to `main`; no `\|\| true` / `continue-on-error: true` masking required checks | L2 Static Gate | `gates/check-ci-policy.mjs` (`grading-integrity`, invoked via `gates/check-hygiene.mjs`) |
| `loop.md` §4 & §6 | Failure-not-verdict: ban `catch` / `.catch(...)` handlers from rendering failures as `"healthy"`/`"clean"`/`"ok"`/`true` verdicts | L2 Static Gate | `gates/check-failure-not-verdict.mjs` |
| `loop.md` §4 & §6 | Gate self-test integrity: every static gate proves known-bad rejection and known-good acceptance via `--self-test` | L2 Static Gate | `gates/check-lines.mjs --self-test`, `gates/check-hygiene.mjs --self-test`, `gates/check-failure-not-verdict.mjs --self-test` |
| `diamond-delivery.md` §4, `loop.md` §6 | Objective, neutral docs free of self-congratulatory pass banners | L2 Static Gate | `gates/check-hygiene.mjs` (`checkNeutralDocs`) |
| `loop.md` §6 | Temporary compromises require `shortcut: ..., upgrade_when: ...` (ratchet freeze supported) | L2 Static Gate | `gates/check-hygiene.mjs` (`checkStructuredCompromises`) |
| `loop.md` §4 & §6 | Required app gate scripts (`lint`, `typecheck`, `check:lines`, `verify:coldstart`, `verify:all`, hooks) | L2 Static Gate | `gates/check-hygiene.mjs` (`--mode=app`) |
| `loop.md` §1, §2.5, §4 | Mandatory unified `verify:all` & zero-skip full E2E (all static gates + `--self-test` + all unit/integration/DB suites + all committed Playwright/CLI E2E suites + `verify:coldstart`; no skipping existing E2E on multi-wave handoff/Ready/merge) | L2 Static Gate + Protocol | `gates/check-hygiene.mjs` (`--mode=app`) & `loop.md` |
| `loop.md` §1, §2.5, §4 | Mandatory `stitch-delivery-gate record` (all 5 checks: `tests`, `e2e`, `coldstart`, `seat_evidence`, `seat_ontology`) + `verify` (`GATE_PASS`) on exact `<owner/repo>@<head_sha>` before every wave handoff and PR Ready/merge | Delivery Gate | `stitch-delivery-gate` & `loop.md` |
| `loop.md` §1, §2.3, §4 | Zero-Anchor Security-Hardening Compatibility Check: Ontology Seat must verify existing real UI panels, API callers, and committed E2E journeys remain compatible (or updated in same PR) whenever security/auth/digest/provenance rules tighten | Zero-Anchor CR Gate | `full-audit-and-e2e` (`ONTOLOGY_AUDIT`) & `loop.md` |
| `loop.md` §4 (AI-Native) | AI-Native Software & Hybrid Control Plane: deterministic kernel guardrails (never prompt-enforced permissions/schemas/writes) & Eval-Driven Evolution Flywheel (`>= 2x` recurring defect -> static gate/test/default) | L1/L2 Static Gate + Architecture | `gates/` & `loop.md` |
| `loop.md` §4 & §6 | `<= 500` lines per source file with legacy freeze ratchet | L2 Static Gate | `gates/check-lines.mjs` |
| `loop.md` Rule 7 | Block direct pushes to `main` (opt-out: `STITCH_ALLOW_MAIN_PUSH=1`) | L2 Git Hook | `gates/pre-push.mjs` via `.githooks/pre-push` |
| `loop.md` §4 & §6 | Run fast static gates & self-tests on every commit; run self-tests, hygiene & tests before push | L2 Git Hook | `gates/pre-commit.mjs` & `gates/pre-push.mjs` |

## Adopting in a Workspace Repository

1. **Copy or mirror `gates/`** into your repository (no external runtime dependencies required).
2. **Wire ESLint flat config** (`eslint.config.mjs`):
   ```js
   import { createStitchEslintConfigs } from './gates/eslint-stitch-rules.mjs';

   export default [
     // ...your base JS/TS configs
     ...createStitchEslintConfigs(),
   ];
   ```
3. **Add npm scripts** to `package.json`:
   ```json
   {
     "scripts": {
       "hooks:install": "node scripts/setup-hooks.mjs",
       "prepare": "node scripts/setup-hooks.mjs --safe",
       "check:self-test": "node gates/check-lines.mjs --self-test && node gates/check-hygiene.mjs --self-test && node gates/check-failure-not-verdict.mjs --self-test",
       "check:lines": "node gates/check-lines.mjs",
       "check:failure-not-verdict": "node gates/check-failure-not-verdict.mjs",
       "check:hygiene": "node gates/check-hygiene.mjs --mode=app",
       "verify:all": "npm run check:self-test && npm run check:lines && npm run check:hygiene && npm run lint && npm run format:check && npm run typecheck && npm run build && npm test && npm run test:e2e && npm run verify:coldstart"
     }
   }
   ```
4. **Install Git hooks** (`.githooks/pre-commit` and `.githooks/pre-push`):
   ```bash
   npm run hooks:install
   ```
5. **Optional legacy freeze ratchets**:
   - `.line-limits-freeze.json`: `{ "src/legacy/file.ts": 640 }` — allows existing oversized files to stay at or below their frozen ceiling and ratchet downward.
   - `.hygiene-compromise-freeze.json`: `{ "src/legacy/file.ts": 2 }` — freezes legacy unstructured compromise comment counts so new ones are blocked.

## Local Verification Commands

```bash
npm run check:self-test
npm run check:lines
npm run check:failure-not-verdict
npm run check:hygiene
npm run lint
npm test
```
