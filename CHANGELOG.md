# Changelog

All notable changes to AutoSec Agents are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-05-04

### Added

- **Attacker Agent**: Red-team AI that finds exploitable vulnerabilities and generates real payloads (XSS, SQLi, SSRF, IDOR, RCE, Path Traversal)
- **Reviewer Agent**: Contextual SAST with human-like explanations, root-cause analysis, and CWE/OWASP mapping
- **Risk Agent**: Deduplicates findings from Attacker and Reviewer, prioritizes by real-world exploitability, and computes risk scores
- **Fixer Agent**: Generates secure drop-in code patches for critical/high/medium findings with test suggestions
- **Reporter Agent**: Posts a structured PR comment with severity badges, attack payloads (collapsible), and inline fixes
- **Orchestrator**: Runs Attacker and Reviewer in parallel, then chains Risk → Fixer → Reporter
- **Prompt caching**: The PR diff is cached as a shared prefix across agents to minimize API costs
- **GitHub Actions workflow**: Triggers on `pull_request` events (`opened`, `synchronize`, `reopened`)
- **TypeScript strict mode**: Full strict TypeScript with `noUnusedLocals`, `noImplicitReturns`
