# Pathway Repository Intelligence

**Every repository has a path. Help developers find theirs.**

[![GitHub Marketplace](https://img.shields.io/badge/GitHub%20Marketplace-Pathway%20Repository%20Intelligence-blue?logo=github)](https://github.com/marketplace/actions/pathway-repository-intelligence)
[![Latest Action Release](https://img.shields.io/github/v/release/gokul1599/pathway-action?label=action%20release)](https://github.com/gokul1599/pathway-action/releases/latest)
[![GitHub Stars](https://img.shields.io/github/stars/gokul1599/pathway-action?style=flat)](https://github.com/gokul1599/pathway-action/stargazers)
[![Source CI](https://github.com/gokul1599/pathway/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/gokul1599/pathway/actions/workflows/ci.yml?query=branch%3Amain)

**Pathway Repository Intelligence** is a read-only GitHub Action that analyzes repository structure, languages, dependencies, documentation health, and setup expectations to produce a structured **GitHub Step Summary**, a deterministic beginner onboarding roadmap, and an explainable 100-point readiness score — without executing any code from your repository.

> **Repository distinction:** This repository (`gokul1599/pathway-action`) is the **official standalone GitHub Action distribution** (latest release: **`v0.1.4`**). The canonical source project (scanner core, CLI, and Next.js web dashboard) lives at [gokul1599/pathway](https://github.com/gokul1599/pathway) (source release: `v0.1.0`).

[Quick Start](#installation--quick-start) · [Inputs & Outputs](#inputs--outputs) · [Failure Policies](#failure-policy-examples) · [Security](#security--permissions) · [Supported Technologies](#supported-technology-detection) · [Support](#issue-reporting--support)

---

## Why Pathway Exists

Developers entering unfamiliar open-source repositories often struggle with unclear directory layouts, missing or outdated setup steps, ambiguous package managers, and hard-to-find tests or contribution guides. Pathway surfaces verifiable static signals directly inside GitHub Actions so maintainers and newcomers immediately see what is documented, what matches repository evidence, and where to start.

## Key Capabilities

- **Repository structure analysis:** Top-level folders and files, entry counts, max depth, and layout patterns (`src-layout`, `app-directory`, `tests-directory`, `github-actions-ci`, etc.).
- **Language & framework indicators:** 16+ file extensions plus static framework indicators (React, Next.js, Vue, Angular, Express, FastAPI, Django, Flask). `Makefile` is tracked separately as a build-system indicator.
- **Dependency & package manager detection:** npm, pnpm, Yarn, Bun, pip, Poetry, uv (`uv.lock` / `[tool.uv]`), Cargo, and Go modules, plus independent `PEP 621` metadata-standard recognition and conflicting lockfile/tool ambiguity warnings.
- **Documentation & README static verification:** Checks presence of `README`, `LICENSE`, `CONTRIBUTING`, `CODE_OF_CONDUCT`, `SECURITY`, CI workflows, tests, and `.env.example`, and statically verifies README commands and local links against repository evidence.
- **Setup intelligence & beginner roadmap:** Evidence-backed install/dev/build/test hints and deterministic exploration steps.
- **Explainable 100-point readiness rubric (`v1.0.0`):** Point-by-point awards and deductions across six transparent dimensions.
- **GitHub Step Summary & JSON report:** Sanitized Markdown summary and structured JSON report saved to `RUNNER_TEMP`.

## Product Preview

> These genuine screenshots were captured via Playwright from Pathway's companion web dashboard rendering the same underlying `ScanReport` data structure (using a non-sensitive sample report).

![Pathway repository onboarding report view](docs/assets/dashboard-report.png)

![Pathway expanded onboarding readiness dimensions](docs/assets/dashboard-readiness-expanded.png)

## Installation & Quick Start

Create `.github/workflows/pathway.yml` in your repository using the latest published Action release **`gokul1599/pathway-action@v0.1.4`**:

```yaml
name: Pathway Onboarding Check

on:
  push:
    branches: [main]
  pull_request:
  workflow_dispatch:

permissions:
  contents: read

jobs:
  onboarding:
    runs-on: ubuntu-latest

    steps:
      - name: Check out repository
        uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1

      - name: Run Pathway Repository Intelligence
        id: pathway
        uses: gokul1599/pathway-action@v0.1.4
        with:
          scan-path: '.'
          fail-on: 'never'
          write-summary: 'true'

      - name: Display results
        env:
          READINESS_SCORE: ${{ steps.pathway.outputs.readiness-score }}
          FINDINGS_COUNT: ${{ steps.pathway.outputs.findings-count }}
        run: |
          echo "Readiness Score: $READINESS_SCORE"
          echo "Findings: $FINDINGS_COUNT"
```

After pushing, open your repository's **Actions** tab → select the **Pathway Onboarding Check** run → click **Summary** to inspect the rendered onboarding report.

### Reading the JSON Report Output

Downstream steps can read the JSON `ScanReport` path from `steps.pathway.outputs.report-path` (stored inside `RUNNER_TEMP`, never inside your repository):

```yaml
      - name: Inspect JSON report
        env:
          REPORT_PATH: ${{ steps.pathway.outputs.report-path }}
        run: |
          node -e "const r = JSON.parse(require('node:fs').readFileSync(process.env.REPORT_PATH, 'utf8')); console.log(r.metadata.onboarding.readiness);"
```

## Inputs & Outputs

### Inputs

| Input | Default | Required | Description |
| --- | --- | --- | --- |
| `scan-path` | `.` | No | Repository directory or subdirectory to scan (must remain inside `GITHUB_WORKSPACE`). |
| `fail-on` | `never` | No | Failure policy: `never`, `warning`, `error`, or `readiness-score`. |
| `min-readiness-score` | `60` | No | Integer `0–100` threshold used when `fail-on` is `readiness-score`. |
| `write-summary` | `true` | No | Whether to append a Markdown report to `GITHUB_STEP_SUMMARY`. |

### Outputs

| Output | Description |
| --- | --- |
| `readiness-score` | Onboarding readiness score (`0–100`). |
| `findings-count` | Total number of findings emitted by Pathway analyzers. |
| `report-path` | Path to the generated JSON `ScanReport` stored in `RUNNER_TEMP`. |

## Failure Policy Examples

```yaml
# Non-blocking (default)
with:
  fail-on: 'never'

# Fail if any warning finding is emitted
with:
  fail-on: 'warning'

# Fail if any error finding is emitted
with:
  fail-on: 'error'

# Fail if readiness score drops below 70
with:
  fail-on: 'readiness-score'
  min-readiness-score: '70'
```

Even when a failure policy triggers, Pathway still writes the JSON report, Step Summary (when enabled), and all three outputs.

## Security & Permissions

- **Runtime:** `node24` with standalone pre-bundled `action-dist/index.js` and explicit ESM `package.json` (zero runtime npm install required).
- **Minimal permissions:** `contents: read` only. No secrets, write permissions, or `pull_request_target` required.
- **Read-only static analysis:** Never executes target repository scripts, README commands, package installs, Makefiles, or workflows.
- **Secret protection:** Never reads `.env`, private keys, or credential files. Skips symlinks and enforces strict `GITHUB_WORKSPACE` path containment.
- **Output safety:** Escapes untrusted repository text in Step Summary Markdown, uses random heredoc delimiters for `GITHUB_OUTPUT`, and writes JSON reports to `RUNNER_TEMP`.

See [SECURITY.md](SECURITY.md) for responsible disclosure instructions.

## Static-Analysis Limitations

- Readiness scores and `verified` checks reflect static repository evidence only — Pathway does **not** prove commands build or pass at runtime.
- `pyproject.toml` and `Cargo.toml` are parsed with **`smol-toml@1.9.1`** (TOML 1.0 compliant); malformed TOML emits a controlled warning without leaking raw source lines, private index/VCS URLs, or credentials. `PEP 621` (`[project]`) is recognized as a metadata standard independently of the package manager (`uv`, `Poetry`, or `pip`). Cargo target-specific dependencies (`[target.'cfg(...)'.dependencies]`) are included in runtime dependencies; `dev-dependencies` and `build-dependencies` are grouped in dev dependencies.
- Framework detections are derived from metadata dependencies, not AST or runtime execution.

## Supported Technology Detection

- **Tested end-to-end (extensions + manifests/lockfiles + setup hints):** JavaScript, TypeScript, React, Next.js, Express, Vue, Angular, Python (`pip`, `Poetry`, `uv`/`uv.lock`, `PEP 621` via `smol-toml@1.9.1`; verified live on FastAPI, Flask, Poetry, and Requests; Django & Flask fixture-tested), Rust (`Cargo`), Go (`go.mod`).
- **Extension / existence detection only (no manifest parser):** Java, C, C++, C#, PHP, Ruby, Swift, Kotlin, HTML, CSS, Shell.

## Contributing

Contributions happen in the canonical source repository: [gokul1599/pathway](https://github.com/gokul1599/pathway). Please review [CONTRIBUTING.md](https://github.com/gokul1599/pathway/blob/main/CONTRIBUTING.md) and the [Early-Access Testing Guide](https://github.com/gokul1599/pathway/blob/main/docs/early-access-testing.md).

## Issue Reporting & Support

- **GitHub Marketplace:** [Pathway Repository Intelligence](https://github.com/marketplace/actions/pathway-repository-intelligence)
- **Standalone Action Repository:** [gokul1599/pathway-action](https://github.com/gokul1599/pathway-action)
- **Canonical Source Repository:** [gokul1599/pathway](https://github.com/gokul1599/pathway)
- **Report Bugs / Request Features:** [github.com/gokul1599/pathway/issues](https://github.com/gokul1599/pathway/issues/new/choose)
- **Security Policy:** [SECURITY.md](SECURITY.md)
- **License:** [MIT](LICENSE)
