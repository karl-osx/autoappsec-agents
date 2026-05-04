# AutoSec Agents

[![CI](https://github.com/your-org/autosec-agents/actions/workflows/autosec.yml/badge.svg)](https://github.com/your-org/autosec-agents/actions/workflows/autosec.yml)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-blue?logo=typescript)](https://www.typescriptlang.org/)
[![Node](https://img.shields.io/badge/Node.js-20-green?logo=node.js)](https://nodejs.org/)
[![Claude Haiku](https://img.shields.io/badge/Claude-Haiku%204.5-orange?logo=anthropic)](https://anthropic.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

A multi-agent application security system that performs automated security review on every GitHub Pull Request using Claude AI.

## Architecture

Five specialized AI agents run in sequence (with parallelism where possible):

```
PR Opened / Updated
        │
        ▼
┌──────────────────────────────────────┐
│         Fetch PR diff & metadata     │
└──────────────────┬───────────────────┘
                   │
        ┌──────────┴──────────┐
        ▼                     ▼
┌──────────────┐    ┌──────────────────┐
│   Attacker   │    │    Reviewer      │
│   Agent      │    │    Agent         │
│  (red team)  │    │   (SAST)         │
└──────┬───────┘    └────────┬─────────┘
       └─────────┬───────────┘
                 ▼
        ┌──────────────┐
        │  Risk Agent  │
        │ (dedup +     │
        │  prioritize) │
        └──────┬───────┘
               ▼
        ┌──────────────┐
        │  Fixer Agent │
        │  (patches)   │
        └──────┬───────┘
               ▼
        ┌──────────────┐
        │  Reporter    │
        │  Agent       │
        │  (PR comment)│
        └──────────────┘
```

### Agents

| Agent | Role |
|-------|------|
| **Attacker** | Red-team AI that hunts for exploits and generates real payloads (XSS, SQLi, SSRF, IDOR) |
| **Reviewer** | Contextual SAST with human-like explanations and root-cause analysis |
| **Risk** | Deduplicates findings from both agents and prioritizes by real-world exploitability |
| **Fixer** | Generates secure drop-in code patches with explanations |
| **Reporter** | Posts a structured PR comment with findings, payloads, and fixes |

## Setup

### Prerequisites

- Node.js 20+
- An [Anthropic API key](https://console.anthropic.com/)
- A GitHub repository with Actions enabled

### Installation

```bash
git clone https://github.com/your-org/autosec-agents.git
cd autosec-agents
npm install
npm run build
```

### GitHub Actions Setup

Add these secrets to your repository (**Settings → Secrets → Actions**):

| Secret | Description |
|--------|-------------|
| `ANTHROPIC_API_KEY` | Your Anthropic API key |

`GITHUB_TOKEN` is automatically provided by Actions with PR write permissions.

Then copy `.github/workflows/autosec.yml` to your target repository. The workflow triggers automatically on every PR.

### Local Testing

```bash
export ANTHROPIC_API_KEY=sk-ant-...
export GITHUB_TOKEN=ghp_...
export GITHUB_REPOSITORY=owner/repo
export PR_NUMBER=42

npm run build && node dist/orchestrator.js
```

## Cost Optimization

AutoSec Agents uses **prompt caching** to minimize API costs:

- The large PR diff is cached as a shared prefix across both Attacker and Reviewer agents
- The system prompts (stable across all PRs) are also cached
- Cache hits cost ~10% of uncached token pricing

Typical cost per PR analysis: **~$0.01–0.05** using Claude Haiku 4.5.

## PR Comment Example

AutoSec Agents posts a structured comment like this:

```
🔒 AutoSec Agents — Security Analysis Report

PR #42: Add user upload endpoint
Author: @alice · Commit: abc12345

### Summary
| Severity | Count |
|----------|-------|
| 🔴 Critical | 1 |
| 🟠 High | 2 |

---

### 🔴 RISK-001 — Path Traversal in File Upload

![CRITICAL] Risk Score: 95/100 · Exploitability: trivial

File: src/upload.ts (line 34–38)
CWE: CWE-22 · OWASP: A01:2021

...payloads and fix...
```

## Configuration

All configuration is via environment variables:

| Variable | Required | Description |
|----------|----------|-------------|
| `ANTHROPIC_API_KEY` | ✅ | Anthropic API key |
| `GITHUB_TOKEN` | ✅ | GitHub token with PR write permission |
| `GITHUB_REPOSITORY` | ✅ | `owner/repo` format |
| `PR_NUMBER` | ✅ | Pull request number |

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feat/my-feature`)
3. Commit using Conventional Commits (`git commit -m "feat: add X"`)
4. Open a PR — AutoSec Agents will review it!

## License

MIT — see [LICENSE](LICENSE)
