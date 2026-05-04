import { postPRComment } from "../utils/github.js";
import type {
  FixerResult,
  PrioritizedFinding,
  PRInfo,
  ReportResult,
  RiskResult,
} from "../types/index.js";

const SEVERITY_EMOJI: Record<string, string> = {
  critical: "🔴",
  high: "🟠",
  medium: "🟡",
  low: "🔵",
  info: "⚪",
};

const SEVERITY_BADGE: Record<string, string> = {
  critical: "![CRITICAL](https://img.shields.io/badge/CRITICAL-FF0000?style=flat-square)",
  high: "![HIGH](https://img.shields.io/badge/HIGH-FF8C00?style=flat-square)",
  medium: "![MEDIUM](https://img.shields.io/badge/MEDIUM-FFD700?style=flat-square&logoColor=black)",
  low: "![LOW](https://img.shields.io/badge/LOW-1E90FF?style=flat-square)",
  info: "![INFO](https://img.shields.io/badge/INFO-808080?style=flat-square)",
};

function severityBadge(severity: string): string {
  return SEVERITY_BADGE[severity] ?? severity.toUpperCase();
}

function severityEmoji(severity: string): string {
  return SEVERITY_EMOJI[severity] ?? "⚪";
}

function findingSection(f: PrioritizedFinding, fix?: string): string {
  const lines: string[] = [];

  lines.push(
    `### ${severityEmoji(f.severity)} \`${f.id}\` — ${f.title}`,
  );
  lines.push("");
  lines.push(
    `${severityBadge(f.severity)} **Risk Score:** ${f.riskScore}/100 · **Exploitability:** ${f.exploitability} · **Sources:** ${f.sources.join(", ")}`,
  );
  lines.push("");
  lines.push(`**File:** \`${f.file}\`${f.lineStart ? ` (line ${f.lineStart}${f.lineEnd && f.lineEnd !== f.lineStart ? `–${f.lineEnd}` : ""})` : ""}`);

  if (f.cwe || f.owasp) {
    const refs: string[] = [];
    if (f.cwe) refs.push(`**CWE:** ${f.cwe}`);
    if (f.owasp) refs.push(`**OWASP:** ${f.owasp}`);
    lines.push(refs.join(" · "));
  }

  lines.push("");
  lines.push(`**Description:** ${f.description}`);

  if (f.rootCause) {
    lines.push("");
    lines.push(`**Root Cause:** ${f.rootCause}`);
  }

  lines.push("");
  lines.push(`**Impact:** ${f.impact}`);

  if (f.codeSnippet) {
    lines.push("");
    lines.push("<details><summary><b>Vulnerable Code</b></summary>");
    lines.push("");
    lines.push("```");
    lines.push(f.codeSnippet);
    lines.push("```");
    lines.push("</details>");
  }

  if (f.payloads && f.payloads.length > 0) {
    lines.push("");
    lines.push("<details><summary><b>Attack Payloads</b></summary>");
    lines.push("");
    for (const p of f.payloads) {
      lines.push(`**${p.type}** — ${p.description}`);
      lines.push(`*Context:* ${p.context}`);
      lines.push("```");
      lines.push(p.value);
      lines.push("```");
      lines.push("");
    }
    lines.push("</details>");
  }

  if (fix) {
    lines.push("");
    lines.push("<details><summary><b>Suggested Fix</b></summary>");
    lines.push("");
    lines.push(fix);
    lines.push("</details>");
  }

  return lines.join("\n");
}

function buildReport(
  prInfo: PRInfo,
  riskResult: RiskResult,
  fixerResult: FixerResult,
): string {
  const { findings, summary, deduplicatedCount } = riskResult;

  const critCount = findings.filter((f) => f.severity === "critical").length;
  const highCount = findings.filter((f) => f.severity === "high").length;
  const medCount = findings.filter((f) => f.severity === "medium").length;
  const lowCount = findings.filter((f) => f.severity === "low").length;

  const fixMap = new Map(fixerResult.fixes.map((fix) => [fix.findingId, fix]));

  const lines: string[] = [];

  lines.push("## 🔒 AutoSec Agents — Security Analysis Report");
  lines.push("");
  lines.push(`> **PR #${prInfo.number}:** ${prInfo.title}`);
  lines.push(`> **Author:** @${prInfo.author} · **Commit:** \`${prInfo.headSha.slice(0, 8)}\``);
  lines.push("");

  // Summary table
  lines.push("### Summary");
  lines.push("");
  lines.push("| Severity | Count |");
  lines.push("|----------|-------|");
  if (critCount > 0) lines.push(`| 🔴 Critical | ${critCount} |`);
  if (highCount > 0) lines.push(`| 🟠 High | ${highCount} |`);
  if (medCount > 0) lines.push(`| 🟡 Medium | ${medCount} |`);
  if (lowCount > 0) lines.push(`| 🔵 Low | ${lowCount} |`);
  if (findings.length === 0) lines.push("| ✅ Clean | 0 |");
  lines.push("");
  lines.push(`**Total unique findings:** ${findings.length} (deduplicated from ${deduplicatedCount + findings.length} raw)`);
  lines.push("");
  lines.push(`**Risk assessment:** ${summary}`);
  lines.push("");

  if (findings.length === 0) {
    lines.push("---");
    lines.push("");
    lines.push("✅ **No security issues found in this PR.** Good job!");
    lines.push("");
    lines.push("*Analyzed by AutoSec Agents — Attacker, Reviewer, Risk, and Fixer agents*");
    return lines.join("\n");
  }

  lines.push("---");
  lines.push("");
  lines.push("### Findings");
  lines.push("");

  for (const finding of findings) {
    const fix = fixMap.get(finding.id);
    let fixContent: string | undefined;
    if (fix) {
      const fixLines: string[] = [];
      fixLines.push(`**Explanation:** ${fix.explanation}`);
      fixLines.push("");
      fixLines.push(`**File:** \`${fix.file}\``);
      fixLines.push("");
      fixLines.push("**Replace:**");
      fixLines.push("```");
      fixLines.push(fix.originalCode);
      fixLines.push("```");
      fixLines.push("**With:**");
      fixLines.push("```");
      fixLines.push(fix.fixedCode);
      fixLines.push("```");
      if (fix.testSuggestion) {
        fixLines.push("");
        fixLines.push(`**Test suggestion:** ${fix.testSuggestion}`);
      }
      fixContent = fixLines.join("\n");
    }

    lines.push(findingSection(finding, fixContent));
    lines.push("");
    lines.push("---");
    lines.push("");
  }

  if (fixerResult.fixes.length > 0) {
    lines.push("### Fix Summary");
    lines.push("");
    lines.push(fixerResult.summary);
    lines.push("");
  }

  lines.push(
    "<sub>🤖 Generated by **AutoSec Agents** — Attacker · Reviewer · Risk · Fixer · Reporter</sub>",
  );

  return lines.join("\n");
}

export async function runReporterAgent(
  prInfo: PRInfo,
  riskResult: RiskResult,
  fixerResult: FixerResult,
): Promise<ReportResult> {
  console.log("[reporter] Building PR comment...");

  const body = buildReport(prInfo, riskResult, fixerResult);

  const commentUrl = await postPRComment(
    prInfo.owner,
    prInfo.repo,
    prInfo.number,
    body,
  );

  console.log(`[reporter] Comment posted: ${commentUrl}`);
  return { commentUrl, body };
}
