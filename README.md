# Pathway Repository Intelligence

**Every repository has a path. Help developers find theirs.**

A read-only GitHub Action that inspects repositories, summarizes structure and dependencies, checks onboarding documentation, generates a deterministic beginner roadmap, and writes an explainable readiness report to the GitHub Step Summary.

> **Reference status:** This repository (`gokul1599/pathway-action`) is the proposed standalone distribution repository built from the canonical source at [gokul1599/pathway](https://github.com/gokul1599/pathway). Until `gokul1599/pathway-action` is created and tagged, `uses: gokul1599/pathway-action@v0.1.0` is a proposed reference. The existing published release remains available at `gokul1599/pathway@v0.1.0`.

## Key Capabilities

- **Repository structure analysis:** Top-level folders/files, counts, depth, and layout patterns.
- **Language & framework indicators:** 16+ languages plus static framework indicators (React, Next.js, Vue, Angular, Express, FastAPI, Django, Flask).
- **Dependency & package manager detection:** npm, pnpm, Yarn, Bun, pip, Poetry, Cargo, and Go modules, including conflicting lockfile ambiguity warnings.
- **Documentation & README static verification:** Presence checks for community docs/CI/tests/`.env.example` and static checks of README commands and local links against repository evidence.
- **Setup intelligence & beginner roadmap:** Evidence-backed install/dev/build/test hints and deterministic exploration steps.
- **Explainable 100-point onboarding readiness rubric (`v1.0.0`)** with point-by-point reasons.
- **GitHub Step Summary & JSON report** written safely outside the scanned repository.

## Why Pathway?

Unfamiliar repositories slow down new contributors when structure, setup steps, tests, and contribution guides are scattered or inconsistent. Pathway surfaces verifiable static signals right inside GitHub Actions — without executing repository code or requiring secrets.

## Usage

Create `.github/workflows/pathway.yml` in your repository:

```yaml
name: Pathway Onboarding Check

on:
  push:
    branches: [main]
  pull_request:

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
        uses: gokul1599/pathway-action@v0.1.0 # Proposed standalone Action ref
        with:
          scan-path: '.'
          fail-on: 'never'
          min-readiness-score: '60'
          write-summary: 'true'

      - name: Inspect outputs
        env:
          SCORE: ${{ steps.pathway.outputs.readiness-score }}
          FINDINGS: ${{ steps.pathway.outputs.findings-count }}
          REPORT_PATH: ${{ steps.pathway.outputs.report-path }}
        run: |
          echo "Readiness score: $SCORE"
          echo "Findings count: $FINDINGS"
          echo "JSON report: $REPORT_PATH"
```

## Inputs

| Input | Default | Required | Description |
| --- | --- | --- | --- |
| `scan-path` | `.` | No | Repository directory or subdirectory to scan (must remain inside `GITHUB_WORKSPACE`). |
| `fail-on` | `never` | No | Failure policy: `never`, `warning`, `error`, or `readiness-score`. |
| `min-readiness-score` | `60` | No | Integer `0–100` threshold used when `fail-on` is `readiness-score`. |
| `write-summary` | `true` | No | Whether to append a Markdown report to `GITHUB_STEP_SUMMARY`. |

## Outputs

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

# Fail if readiness score drops below 70
with:
  fail-on: 'readiness-score'
  min-readiness-score: '70'
```

## Runtime, Permissions & Security

- **Runtime:** `node24` (standalone pre-bundled `action-dist/index.js`, zero runtime npm install required).
- **Permissions:** `contents: read` only. No secrets or write permissions required.
- **Read-only static analysis:** Never executes target repository scripts, README commands, package installs, Makefiles, or workflows.
- **Secret protection:** Never reads `.env`, private keys, or credentials. Skips symlinks and enforces strict `GITHUB_WORKSPACE` path containment.
- **Output safety:** Escapes untrusted text in Step Summary Markdown, uses random heredoc delimiters for `GITHUB_OUTPUT`, and writes JSON reports to `RUNNER_TEMP` (never modifies the scanned repository).

See [SECURITY.md](SECURITY.md) for vulnerability reporting instructions.

## Static Analysis Limitations

- Readiness scores and `verified` checks reflect static repository evidence only — Pathway does **not** prove commands build or pass at runtime.
- `pyproject.toml` and `Cargo.toml` use lightweight section-based parsing rather than a full TOML spec engine.

## Source & Support

- **Canonical source repository:** https://github.com/gokul1599/pathway
- **Issues & bug reports:** https://github.com/gokul1599/pathway/issues
- **License:** [MIT](LICENSE)
