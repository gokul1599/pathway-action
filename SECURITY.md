# Security Policy

## Supported Versions

The following releases of Pathway Repository Intelligence are supported:

| Version | Supported |
| --- | --- |
| `0.1.x` | Yes |
| `< 0.1.0` | No |

## Reporting a Vulnerability

**Please do not report security vulnerabilities in public GitHub issues, pull requests, or discussions.**

### Preferred Reporting Route

If **GitHub Private Vulnerability Reporting** is enabled on [github.com/gokul1599/pathway/security](https://github.com/gokul1599/pathway/security), please click **Report a vulnerability** to submit your report privately.

*(Maintainer note: Enable Private Vulnerability Reporting under Repository Settings → Security → Code security and analysis if not already enabled.)*

If private vulnerability reporting is not yet enabled, please open a minimal issue at [github.com/gokul1599/pathway/issues](https://github.com/gokul1599/pathway/issues) stating only that you need a private channel to report a security issue — **do not include exploit details, payloads, tokens, or sensitive information publicly**.

## What to Include in a Report

To help maintainers reproduce and address the issue efficiently, please include:

- A clear description of the vulnerability and potential impact
- Affected component (local scanner, CLI, remote GitHub scanner, GitHub Action, or web dashboard)
- Steps to reproduce or a minimal proof of concept
- Relevant version/commit SHA and Node.js version
- Suggested fix or mitigation, if you have one

## Responsible Disclosure

- Give maintainers reasonable time to investigate and prepare a fix before publicly disclosing details.
- Avoid testing against repositories, systems, or tokens that you do not own or have permission to test.
- Do not access, exfiltrate, or modify private user data.

## Security Update Process

Because Pathway is a small open-source project, response times are best-effort rather than bound by a formal SLA. Verified security issues will be fixed in a new patch release, documented in release notes, and verified with automated tests and `npm audit`.

## Core Security Principles

Pathway is designed for read-only static analysis:

- Never executes target repository scripts, commands, or workflows.
- Never reads `.env`, private keys, or credential files.
- Enforces path containment, symlink skipping/rejection, strict URL/host validation, bounded reads, and request/rate limits.
- Never accepts GitHub tokens as CLI flags or exposes server-side `GITHUB_TOKEN` to browser code.
