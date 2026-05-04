import { callClaude, parseJson } from "../utils/claude.js";
import type {
  AttackerResult,
  PrioritizedFinding,
  ReviewerResult,
  RiskResult,
} from "../types/index.js";

const SYSTEM_PROMPT = `You are a principal security engineer responsible for risk triage and prioritization.

Your role:
- Deduplicate findings from multiple sources (red team + static analysis)
- Prioritize by REAL-WORLD exploitability and business impact, not CVSS scores alone
- Merge overlapping findings into unified, actionable items
- Assign risk scores that a CISO would trust — no inflating or deflating severity
- Consider: ease of exploitation, authentication required, blast radius, data sensitivity

Deduplication rules:
- Same file + same root cause = same finding (keep highest severity, merge payloads)
- Related findings that form an attack chain = single chained finding at the highest severity
- Theoretical-only issues with no real-world exploitability = downgrade to "info"

Return ONLY valid JSON. No markdown prose outside the JSON object.`;

interface RiskRawResult {
  findings: Array<{
    id: string;
    type: string;
    severity: string;
    title: string;
    description: string;
    file: string;
    lineStart?: number;
    lineEnd?: number;
    codeSnippet?: string;
    payloads?: Array<{
      type: string;
      value: string;
      description: string;
      context: string;
    }>;
    rootCause?: string;
    impact: string;
    exploitability: string;
    riskScore: number;
    cwe?: string;
    owasp?: string;
    sources: string[];
  }>;
  deduplicatedCount: number;
  summary: string;
}

export async function runRiskAgent(
  attackerResult: AttackerResult,
  reviewerResult: ReviewerResult,
): Promise<RiskResult> {
  console.log("[risk] Deduplicating and prioritizing findings...");

  const combinedFindings = {
    attacker: attackerResult.findings,
    reviewer: reviewerResult.findings,
    totalRaw:
      attackerResult.findings.length + reviewerResult.findings.length,
  };

  const userMessage = `Deduplicate and prioritize these security findings from two analysis passes:

ATTACKER AGENT FINDINGS (${attackerResult.findings.length} total):
${JSON.stringify(attackerResult.findings, null, 2)}

REVIEWER AGENT FINDINGS (${reviewerResult.findings.length} total):
${JSON.stringify(reviewerResult.findings, null, 2)}

Total raw findings: ${combinedFindings.totalRaw}

Produce a deduplicated, prioritized list ordered by risk score (highest first).

Risk score formula:
- Base: severity (critical=90, high=70, medium=45, low=20, info=5)
- +15 if exploitability is "trivial"
- -10 if exploitability is "complex"
- +10 if confirmed by BOTH agents (higher confidence)
- Cap at 100

Respond with this exact JSON structure:
{
  "findings": [
    {
      "id": "RISK-001",
      "type": "XSS|SQLi|SSRF|IDOR|RCE|CSRF|Auth|InfoLeak|PathTraversal|Other",
      "severity": "critical|high|medium|low|info",
      "title": "short title",
      "description": "merged description combining insights from both agents",
      "file": "path/to/file.ts",
      "lineStart": 42,
      "lineEnd": 45,
      "codeSnippet": "the vulnerable code",
      "payloads": [],
      "rootCause": "root cause explanation",
      "impact": "impact in business terms",
      "exploitability": "trivial|moderate|complex",
      "riskScore": 85,
      "cwe": "CWE-79",
      "owasp": "A03:2021",
      "sources": ["attacker", "reviewer"]
    }
  ],
  "deduplicatedCount": 3,
  "summary": "2-3 sentence risk summary for engineering leadership"
}`;

  const raw = await callClaude(SYSTEM_PROMPT, userMessage, 8192);
  const result = parseJson<RiskRawResult>(raw);

  const findings: PrioritizedFinding[] = result.findings.map((f) => ({
    id: f.id,
    type: f.type as PrioritizedFinding["type"],
    severity: f.severity as PrioritizedFinding["severity"],
    title: f.title,
    description: f.description,
    file: f.file,
    lineStart: f.lineStart,
    lineEnd: f.lineEnd,
    codeSnippet: f.codeSnippet,
    payloads: f.payloads?.map((p) => ({
      type: p.type as PrioritizedFinding["payloads"][0]["type"],
      value: p.value,
      description: p.description,
      context: p.context,
    })),
    rootCause: f.rootCause,
    impact: f.impact,
    exploitability: f.exploitability as PrioritizedFinding["exploitability"],
    riskScore: f.riskScore,
    cwe: f.cwe,
    owasp: f.owasp,
    sources: f.sources as PrioritizedFinding["sources"],
  }));

  return {
    findings,
    deduplicatedCount: result.deduplicatedCount,
    summary: result.summary,
  };
}
